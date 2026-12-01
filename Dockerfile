# syntax=docker/dockerfile:1
# MF ServiceDesk image. Targets: `migrate` (Prisma CLI tooling) and `runtime`
# (default, last stage). Build: docker build --target runtime|migrate .
ARG NODE_IMAGE=node:22.23.4-bookworm-slim
ARG RDS_CA_URL=https://truststore.pki.rds.amazonaws.com/us-east-1/us-east-1-bundle.pem

FROM ${NODE_IMAGE} AS base
ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false \
    CHECKPOINT_DISABLE=1 \
    PRISMA_HIDE_UPDATE_MESSAGE=1
# Prisma engines need OpenSSL 3 (not present in the slim image).
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# AWS RDS CA bundle, fetched over verified HTTPS; the build fails if it is not valid PEM.
FROM base AS rds-ca
ARG RDS_CA_URL
COPY infra/docker/fetch-rds-ca.mjs /tmp/fetch-rds-ca.mjs
RUN node /tmp/fetch-rds-ca.mjs "$RDS_CA_URL" /out/rds-us-east-1-bundle.pem

# Full install + Prisma client + web/api build.
FROM base AS build
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY apps/api apps/api
COPY apps/web apps/web
RUN node node_modules/prisma/build/index.js generate --schema apps/api/prisma/schema.prisma \
 && npm run build

# Production dependencies of the API only. npm still installs the root devDependency
# `prisma` (optional peer of @prisma/client, flagged devOptional) unless optional
# packages are omitted too; the CLI has unfixed audit findings, so keep it out and
# fail the build if it shows up.
FROM base AS prod-deps
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev --omit=optional --omit=peer --ignore-scripts --workspace @mf/api \
 && rm -rf node_modules/@mf \
 && if [ -e node_modules/prisma ] || [ -e node_modules/.bin/prisma ] || [ -e node_modules/@prisma/engines ]; then echo "prisma CLI leaked into production dependencies" >&2; exit 1; fi \
 && npm cache clean --force

# Migration tooling: Prisma CLI, schema, migrations, seed, tsx. Never run as the app.
FROM base AS migrate
ENV NODE_ENV=development
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev --omit=optional --omit=peer --ignore-scripts --workspace @mf/api \
 && rm -rf node_modules/@mf
# Exact versions pinned in package.json/package-lock.json; the lockfile resolves the rest.
RUN PRISMA_VERSION="$(node -p "require('./package.json').devDependencies.prisma")" \
 && TSX_VERSION="$(node -p "require('./apps/api/package.json').devDependencies.tsx")" \
 && npm install --no-save --omit=dev --workspaces=false "prisma@${PRISMA_VERSION}" "tsx@${TSX_VERSION}" \
 && npm cache clean --force
COPY apps/api/prisma apps/api/prisma
RUN node node_modules/prisma/build/index.js generate --schema apps/api/prisma/schema.prisma
COPY --from=rds-ca /out/rds-us-east-1-bundle.pem /etc/ssl/rds/rds-us-east-1-bundle.pem
USER node
ENTRYPOINT []
CMD ["node", "node_modules/prisma/build/index.js", "migrate", "deploy", "--schema", "apps/api/prisma/schema.prisma"]

# Runtime image (default target, keep last).
FROM base AS runtime
ENV NODE_ENV=production \
    PORT=3000
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY --from=rds-ca /out/rds-us-east-1-bundle.pem /etc/ssl/rds/rds-us-east-1-bundle.pem
RUN if [ -e node_modules/prisma ] || [ -e node_modules/.bin/prisma ]; then echo "prisma CLI present in runtime" >&2; exit 1; fi \
 && test -f apps/web/dist/index.html
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health',{signal:AbortSignal.timeout(3000)}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "apps/api/dist/server.js"]


