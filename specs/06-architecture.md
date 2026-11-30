# SPEC-06 — Arquitetura
P0. Monolito modular, React estático servido por Express, uma imagem Docker, MySQL externo. Camadas routes/controller → service → repository/Prisma; Zod nos limites; erros e logs compartilhados. Sem DDD tático completo, microserviços, CQRS, Redis, filas. npm workspaces, TS strict, lockfile. Fixar versões compatíveis de Node/Prisma antes de implementar.

Estrutura planejada (não criada como código executável neste snapshot):
```
apps/api/src/{modules/{auth,clients,tickets,dashboard,health},shared/{errors,middlewares,logger},config,app.ts,server.ts}
apps/api/prisma/{schema.prisma,migrations,seed.ts}
apps/api/tests/{unit,integration}
apps/web/src/{components,features/{auth,clients,tickets,dashboard},layouts,pages,services,lib}
packages/shared/contracts
infra/{nginx.conf,provision.sh,deploy.sh}
.github/workflows/{ci.yml,deploy.yml}
Dockerfile
docker-compose.yml
```
Cada módulo: routes/controller/service/repository/schema/types quando necessário. API deve separar app factory de listen para Supertest. SPA fallback não intercepta /api. Configuração falha cedo se variável crítica ausente. Um build reproduzível com lockfile; container non-root e shutdown gracioso. Decisões em docs/adr. Aceite: workspace compila, app local conecta ao banco, build único serve frontend/API. MF-001/002/023.
