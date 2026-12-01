# MF ServiceDesk

> Plataforma web de gestão de chamados técnicos para pequenas empresas de tecnologia, com computação em nuvem, DevOps e qualidade de software.

![Status](https://img.shields.io/badge/status-em%20desenvolvimento-blue) ![Architecture](https://img.shields.io/badge/architecture-modular%20monolith-blue) ![Cloud](https://img.shields.io/badge/cloud-AWS%20planejada-orange) ![TypeScript](https://img.shields.io/badge/language-TypeScript-3178C6)

## Índice
- [Contexto](#contexto)
- [Produto](#produto)
- [Estado atual](#estado-atual)
- [Arquitetura](#arquitetura)
- [Stack](#stack)
- [Dados e API](#dados-e-api)
- [Segurança](#segurança)
- [Pré-requisitos](#pré-requisitos)
- [Desenvolvimento local](#desenvolvimento-local)
- [Scripts](#scripts)
- [Perfis de acesso](#perfis-de-acesso)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Qualidade e CI/CD](#qualidade-e-cicd)
- [Infraestrutura](#infraestrutura)
- [Documentação](#documentação)
- [Roadmap](#roadmap)
- [Projeto integrado](#projeto-integrado)

## Contexto
Projeto Integrado de Análise e Desenvolvimento de Sistemas da UNIFEOB, 4º trimestre de 2026, módulo de Computação em Nuvem. Beneficiária: MF Tecnologia e Sistemas (Matheus Francisco Desenvolvimento de Software LTDA). A utilização da própria empresa foi confirmada pelo estudante; termo assinado e comprovante cadastral ainda devem compor a entrega acadêmica. O CNPJ e documentos administrativos ficam fora do repositório público por padrão.

Hipótese: solicitações de suporte dispersas dificultam a priorização e o acompanhamento das demandas. O objetivo é validar essa necessidade e oferecer uma aplicação centralizada, que demonstre provisionamento, implantação, segurança, monitoramento, escalabilidade e qualidade de software. Alinhado ao ODS 9 (Indústria, Inovação e Infraestrutura).

## Produto
| Módulo | Escopo |
|---|---|
| Autenticação | Login, logout, sessão JWT em cookie HttpOnly, papéis ADMIN e SUPPORT |
| Clientes | Cadastro, consulta, edição, inativação e busca |
| Chamados | Registro, prioridade, consulta, filtros, transições de status e reabertura |
| Dashboard | Totais, distribuição por status e prioridade, taxa de resolução e tempo médio de resolução |
| Operação | Liveness, readiness e logs estruturados (implementados); CI/CD e monitoramento na nuvem (planejados) |

Fora do escopo: IA, WhatsApp, pagamentos, chat, anexos, multi-tenancy, microsserviços e Kubernetes. Clientes não têm login. O produto é single-tenant. Os dados de demonstração são fictícios.

## Estado atual
Este README descreve o repositório como ele está. A criação da stack de fundação na AWS foi iniciada em 30/11/2026, mas a aplicação ainda não foi implantada e as evidências estão pendentes. Nenhuma imagem foi publicada no GHCR, e o resultado do CI deve ser conferido no GitHub Actions.

| Área | Situação |
|---|---|
| Código das funcionalidades (autenticação, clientes, chamados, dashboard, health e readiness) | Implementado no repositório. A execução local está descrita abaixo. |
| Banco de dados (schema Prisma, migração inicial e seed) | Implementado no repositório. |
| Testes unitários e de integração | Scripts disponíveis. Resultados não são registrados neste README. |
| Imagem Docker da aplicação e publicação no GHCR | Pendente. O Dockerfile está no repositório. |
| CI/CD no GitHub Actions | Parcial. O CI foi executado com sucesso no PR #34. A publicação das imagens e o deploy ainda não foram executados; o deploy automático continua desativado e a role OIDC não foi criada. |
| Infraestrutura na AWS (EC2, RDS, rede, DNS e HTTPS) | Em andamento. A criação da stack foi iniciada; conectividade com o banco, HTTPS e evidências estão pendentes. |
| Monitoramento no CloudWatch e alarmes | Em andamento. O alarme de CPU faz parte da stack; a validação e as evidências estão pendentes. |
| Teste de carga com k6 | Planejado. Não há script no repositório. |
| Evidências de nuvem, testes, CI/CD e vídeo e pôster da entrega acadêmica | Pendentes. |

## Arquitetura
Monolito modular em camadas: rotas HTTP → serviços → repositórios → Prisma. Express atende a API em `/api` e serve o SPA React compilado na mesma origem. Um único artefato de aplicação é gerado pelo build.

Arquitetura planejada para a AWS (não implantada): Nginx com HTTPS na frente de um contêiner Express, em uma EC2, com RDS MySQL privado, CloudWatch e imagens publicadas no GHCR. O diagrama completo está em [docs/diagrams/README.md](docs/diagrams/README.md). Decisões em [docs/adr/README.md](docs/adr/README.md).

## Stack
Versões conforme os `package.json` do repositório.

| Camada | Tecnologias e versões |
|---|---|
| Front-end | React 19.3.1, React DOM 19.3.1, Vite 7.3.8, TypeScript 5.9.3, Tailwind CSS 4.3.5, React Router 7.18.7, componentes no estilo shadcn/ui com Radix UI (alert-dialog 1.2.1, label 2.1.17, slot 1.5.0) |
| API | Express 5.3.0, Zod 4.6.7, Helmet 8.3.0, express-rate-limit 8.7.5, cookie-parser 1.4.7, jsonwebtoken 9.0.3, bcryptjs 3.0.3, mysql2 3.26.0 |
| Dados | MySQL 8.4 (Docker local e RDS na nuvem), Prisma 6.19.3 (`@prisma/client` e CLI) |
| Testes e qualidade | Vitest 5.1.2, @vitest/coverage-v8 5.1.2, Supertest 7.3.2, ESLint 10.16.0, typescript-eslint 8.74.0 |
| Ferramentas | Node.js 22.23.4 (`.nvmrc`), tsx 4.23.15, concurrently 9.2.5 |
| Operação (planejada) | Docker, Nginx, GitHub Actions, GHCR, EC2, RDS, CloudWatch |

Versões de Node suportadas pelo `package.json`: `>=22.13 <23`. Versão recomendada: 22.23.4.

## Dados e API
Três entidades: `User` (1:N `Ticket`), `Client` (1:N `Ticket`) e `Ticket`. Cliente ativo é obrigatório para criar chamado. Inativar um cliente preserva os registros, e não há exclusão física. Modelo completo em [apps/api/prisma/schema.prisma](apps/api/prisma/schema.prisma).

Transições de status permitidas:
- `OPEN` → `IN_PROGRESS`
- `IN_PROGRESS` → `OPEN` ou `RESOLVED`
- `RESOLVED` → `OPEN`

Ao entrar em `RESOLVED`, `resolvedAt` é preenchido. Ao sair de `RESOLVED`, ele é limpo. Prioridades: `LOW`, `MEDIUM` e `HIGH`.

| Método | Rota | Permissão |
|---|---|---|
| POST | `/api/auth/login` | Pública |
| POST | `/api/auth/logout` | Autenticado |
| GET | `/api/auth/me` | Autenticado |
| GET | `/api/clients` | ADMIN ou SUPPORT |
| GET | `/api/clients/:id` | ADMIN ou SUPPORT |
| POST | `/api/clients` | ADMIN |
| PATCH | `/api/clients/:id` | ADMIN (inclui `active`) |
| GET | `/api/tickets` | ADMIN ou SUPPORT |
| GET | `/api/tickets/:id` | ADMIN ou SUPPORT |
| POST | `/api/tickets` | ADMIN ou SUPPORT |
| PATCH | `/api/tickets/:id` | ADMIN ou SUPPORT |
| PATCH | `/api/tickets/:id/status` | ADMIN ou SUPPORT |
| GET | `/api/dashboard` | ADMIN ou SUPPORT |
| GET | `/api/health` | Pública (liveness do processo) |
| GET | `/api/ready` | Pública (executa uma consulta ao MySQL e responde 503 se o banco estiver indisponível) |

Listagens aceitam `page` e `limit` (máximo 100). Chamados também aceitam `status`, `priority`, `clientId` e `search`. Clientes aceitam `search` e `active`. Erros seguem o formato `{ "error": { "code", "message", "requestId" } }`. Contratos e regras em [specs/08-api.md](specs/08-api.md).

## Segurança
Implementado no código:
- Senhas com bcrypt (custo 12 nas senhas criadas pelo seed). Para usuário inexistente ou inativo, o login executa uma comparação com hash fictício, para não revelar a existência da conta pelo tempo de resposta.
- Sessão JWT (HS256) de 8 horas, gravada no cookie `mf_session` com `HttpOnly`, `SameSite=Strict`, `Path=/` e `Secure` quando `NODE_ENV=production`. Não há refresh token.
- A cada requisição autenticada, o usuário é recarregado do banco. Usuário inativo ou inexistente recebe 401, e o papel exigido pela rota é conferido no servidor (403).
- Limite de 5 tentativas de login a cada 15 minutos por IP, em memória de cada processo.
- Escritas (`POST`, `PUT`, `PATCH`, `DELETE`) são recusadas com 403 quando o cabeçalho `Origin` existe e é diferente de `APP_ORIGIN`.
- Helmet, corpo JSON limitado a 100 kB, validação estrita com Zod (campos desconhecidos são rejeitados) e consultas com parâmetros.
- Logs em JSON com request ID, método, caminho (sem query string), status e duração. Cookies, cabeçalhos e corpos não são registrados.
- A conexão TLS com o banco é configurada pelos parâmetros de `DATABASE_URL`. `sslaccept=accept_invalid_certs` é recusado quando `NODE_ENV=production`.

Limitações conhecidas:
- Logout não revoga um token copiado. Ele continua válido até expirar, enquanto o usuário estiver ativo.
- Requisições sem cabeçalho `Origin` são aceitas nas escritas.
- O limite de login é local a cada instância.
- `JWT_SECRET` precisa ter pelo menos 32 caracteres. O placeholder de `.env.example` tem 33 e passa na validação. Ele deve ser substituído.
- Infraestrutura de rede e de banco privado ainda não foram implantadas (planejado).

Decisões em [ADR 010](docs/adr/010-jwt-cookie-httponly.md) e [ADR 015](docs/adr/015-permanecer-prisma-6.md). Requisitos em [specs/12-security.md](specs/12-security.md).

## Pré-requisitos
- Node.js 22.23.4 (conforme `.nvmrc`). Confira com `node -v`.
- npm, incluído na instalação do Node.
- Docker Desktop no Windows, ou Docker Engine, com `docker compose`.
- PowerShell para os comandos abaixo.

## Desenvolvimento local
Execute os comandos na raiz do repositório.

**1. Crie o arquivo de configuração local.** O arquivo `.env` não é versionado.
```powershell
Copy-Item .env.example .env
```

**2. Substitua os placeholders em `.env`.** O `.env.example` contém valores que precisam ser trocados:
- `MYSQL_PASSWORD`: senha da aplicação no banco local.
- `MYSQL_ROOT_PASSWORD`: senha de root, diferente da senha da aplicação.
- `DATABASE_URL`: troque o trecho `replace-with-url-encoded-password` pela mesma senha de `MYSQL_PASSWORD`. Se ela tiver caracteres reservados de URL, codifique-os (por exemplo, `@` vira `%40`).
- `JWT_SECRET`: um segredo aleatório com pelo menos 32 caracteres. Gere-o com `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`. Não cole o valor gerado em chats, issues ou logs.
- `SEED_ADMIN_PASSWORD` e `SEED_SUPPORT_PASSWORD`: senhas dos dois usuários de demonstração. O seed recusa valores que começam com `replace-`.
- `APP_ORIGIN`: mantenha `http://localhost:3000`. Esse valor funciona tanto com `npm run dev` quanto com `npm start`.

**3. Suba o MySQL.** O Compose inicia o MySQL 8.4 somente em `127.0.0.1:3306`, com os dados no volume `mf_servicedesk_mysql_data`.
```powershell
docker compose up -d --wait
```

**4. Instale as dependências.**
```powershell
npm ci
```

**5. Gere o cliente Prisma.**
```powershell
npm run prisma:generate
```

**6. Aplique as migrações.** O comando `prisma:deploy` aplica as migrações já existentes e não cria novas.
```powershell
npm run prisma:deploy
```

**7. Carregue os dados de demonstração.** Os dados são fictícios: dois usuários, três clientes e vinte chamados.
```powershell
npm run prisma:seed
```
O seed recusa `NODE_ENV=production` e placeholders. **Atenção:** executar o seed de novo redefine a senha e o papel dos dois usuários e reativa clientes que tenham o mesmo nome e o mesmo e-mail. Chamados cujo título foi editado são recriados com o título original, e o registro editado permanece.

**8. Inicie a aplicação em modo de desenvolvimento.**
```powershell
npm run dev
```
Abra `http://localhost:5173`. O Vite encaminha `/api` ao Express, que escuta na porta definida por `PORT` (3000 por padrão). `GET /api/health` confirma que o processo está ativo. `GET /api/ready` confirma o acesso ao MySQL.

**Modo de build e de inicialização (sem Vite):**
```powershell
npm run build
npm start
```
Abra `http://localhost:3000`. O Express serve a API e a SPA. As rotas `/api` são tratadas separadamente do fallback da SPA.

Para parar o banco local:
```powershell
docker compose down
```
Esse comando remove os contêineres e preserva o volume de dados. `docker compose down -v` também apaga os dados.

Os comandos de desenvolvimento e produção carregam `.env` sem substituir variáveis já definidas pelo processo.

## Scripts
Scripts da raiz, conforme `package.json`:

| Comando | Função |
|---|---|
| `npm run dev` | Sobe a API com recarga automática e o Vite juntos |
| `npm run build` | Compila a SPA (`apps/web/dist`) e a API (`apps/api/dist`) |
| `npm start` | Inicia `apps/api/dist/server.js` com o `.env` |
| `npm run lint` | Executa o ESLint no repositório |
| `npm run typecheck` | Executa `tsc --noEmit` em cada workspace |
| `npm test` | Executa os testes unitários (`vitest run`, sem banco) |
| `npm run test:unit` | Igual a `npm test` |
| `npm run test:integration` | Executa os testes de integração com `vitest.integration.config.ts`. Exige `TEST_DATABASE_URL`, que deve usar `mysql://`, host `127.0.0.1` ou `localhost`, nome de banco terminado em `_integration_test` e porta diferente de 3306 (a porta 3306 só é aceita com `CI=true`). Sem essa variável, a execução falha. Os dados do banco de desenvolvimento não devem ser usados. |
| `npm run test:coverage` | Testes unitários com cobertura (relatório em `coverage/unit`) |
| `npm run test:coverage:integration` | Testes de integração com cobertura (relatório em `coverage/integration`) |
| `npm run prisma:generate` | Gera o cliente Prisma |
| `npm run prisma:migrate` | Cria e aplica uma nova migração em desenvolvimento (`migrate dev`) |
| `npm run prisma:deploy` | Aplica as migrações existentes (`migrate deploy`) |
| `npm run prisma:seed` | Executa o seed de demonstração |

Os limites de cobertura configurados em `vitest.config.ts` são metas de 80% para services e regras de transição de status. São configuração, não resultado medido.

## Perfis de acesso
| Ação | ADMIN | SUPPORT |
|---|:---:|:---:|
| Entrar e sair, consultar o próprio usuário | Sim | Sim |
| Listar e consultar clientes | Sim | Sim |
| Criar, editar e inativar clientes | Sim | Não (403) |
| Listar, consultar, criar e editar chamados | Sim | Sim |
| Alterar o status de chamados | Sim | Sim |
| Consultar o dashboard | Sim | Sim |

Os dois usuários de demonstração são criados pelo seed, com e-mails e senhas definidos em `.env`.

## Estrutura do projeto
```
apps/
  api/
    prisma/            schema.prisma, migrations/, seed.ts
    src/
      app.ts           fábrica do Express, sem listen (usada também pelos testes)
      server.ts        inicialização e encerramento
      config/          variáveis de ambiente e conexão de readiness
      middleware/      request ID, log, Helmet, origem e erros
      modules/         auth, clients, tickets, dashboard, health
      shared/          erros, logger e utilitários HTTP
    tests/             testes unitários e de integração
  web/
    src/               App.tsx, pages, features, components, services, lib, layouts
docs/                  PRD, ADRs, diagramas, plano de testes, infraestrutura, evidências e entrega acadêmica
specs/                 especificações 01 a 14
backlog/               épicos e cards
infra/                 template CloudFormation e arquivos de apoio
.github/               workflows (em elaboração) e modelos de issue e PR
```

## Qualidade e CI/CD
Metas propostas, ainda não medidas neste repositório: p95 ≤ 500 ms em teste controlado de 20 VUs, 80% de cobertura nas regras de negócio e casos críticos aprovados nos testes de integração. Nenhum desses valores é resultado registrado.

Pipeline planejado (SPEC-11): instalação → lint → typecheck → testes unitários → testes de integração com MySQL temporário → build. Depois, publicação da imagem pelo SHA no GHCR, migração revisada, deploy, smoke test em `/api/health` e `/api/ready`, e rollback quando o schema for compatível. O pipeline ainda não foi executado no GitHub Actions. Detalhes em [specs/11-cicd.md](specs/11-cicd.md) e na [matriz de testes](docs/test-plan.md).

## Infraestrutura
Planejada na AWS, região `us-east-1` como referência: uma EC2 pequena, RDS MySQL 8.4 Single-AZ privado, Nginx com HTTPS por subdomínio DuckDNS e Let's Encrypt, Elastic IP, security groups, acesso administrativo pelo SSM (sem SSH) e CloudWatch. Não há alta disponibilidade. Escala vertical pode ser demonstrada, se autorizada. Escala horizontal com ALB e Auto Scaling é evolução planejada e não foi demonstrada.

O guia de implantação está em [docs/infrastructure.md](docs/infrastructure.md) e ainda está em revisão. Requisitos em [specs/09-cloud.md](specs/09-cloud.md) e [specs/13-observability.md](specs/13-observability.md). Os recursos devem ser removidos ao fim da demonstração, com verificação de resíduos faturáveis.

## Documentação
| Documento | Conteúdo |
|---|---|
| [PRD](docs/PRD.md) | Visão, personas, escopo e requisitos |
| [Especificações](specs/README.md) | 14 especificações funcionais e técnicas |
| [Backlog](backlog/README.md) | Épicos, cards, prioridades e dependências |
| [ADRs](docs/adr/README.md) | Decisões de arquitetura, nuvem e segurança |
| [Diagramas](docs/diagrams/README.md) | Arquitetura, ambiente local, modelo de dados, login, criação de chamado, estados e infraestrutura planejada |
| [Plano de testes](docs/test-plan.md) | Casos de teste planejados |
| [Infraestrutura](docs/infrastructure.md) | Guia de implantação na AWS (em revisão) |
| [Evidências](docs/evidence/README.md) | Itens a registrar, sem segredos |
| [Roadmap](docs/roadmap.md) | Releases, riscos, DoR e DoD |
| [Entrega acadêmica](docs/academic/README.md) | Pôster, roteiro, evidências e checklist |
| [AGENTS.md](AGENTS.md) | Instruções para agentes de código |

## Roadmap
- v0.1: fundação, banco e seed.
- v0.2: autenticação, segurança e clientes.
- v0.3: chamados e dashboard.
- v0.4: testes e validação.
- v0.5: nuvem, CI/CD e monitoramento.
- v1.0: entrega acadêmica com evidências reais.

A estimativa anterior de 18 horas é apenas uma referência otimista com assistência, não um compromisso. A prioridade é o fluxo completo, a segurança, a implantação, os testes e as evidências antes dos refinamentos opcionais.

## Projeto integrado
Título: Desenvolvimento e Implantação de um Sistema de Gestão de Chamados Técnicos em Computação em Nuvem com Aplicação de Práticas de DevOps e Qualidade de Software.

Orientadora: Mariangela Martimbianco Santos. Entregáveis: pôster em PDF, vídeo de 10 a 15 minutos, documento de análise das duas unidades, consentimento assinado, comprovante de CNPJ ativo, relatório de extensão e progressão no AVA. Prazo indicado no material: 23–30/11/2026 para a entrega final; progressão e correções do relatório até 02/12/2026, conforme calendário. Confirme a situação no AVA. Nenhuma entrega acadêmica é feita por este repositório.

Relação temática com CNAEs: desenvolvimento sob encomenda (62.01-5-01), licenciamento padronizado (62.03-1-00), customizável (62.02-3-00), processamento e hospedagem (63.11-9-00) e suporte técnico (62.09-1-00).

## Referências técnicas
- [Documentação da AWS](https://docs.aws.amazon.com/)
- [GitHub Actions](https://docs.github.com/actions)
- [Prisma](https://www.prisma.io/docs)
- [Express](https://expressjs.com/)
- [React](https://react.dev/)
- [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/)
- Materiais do curso de Computação em Nuvem e orientações do projeto integrado, 4º trimestre de 2026 (não redistribuídos).

## Licenciamento
Licença ainda não definida pelo titular. Não há concessão explícita de licença de software neste snapshot.
