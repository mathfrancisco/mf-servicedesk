# MF ServiceDesk

> Plataforma web de gestão de chamados técnicos para pequenas empresas de tecnologia, com computação em nuvem, DevOps e qualidade de software.

![Status](https://img.shields.io/badge/status-em%20desenvolvimento-blue) ![Architecture](https://img.shields.io/badge/architecture-modular%20monolith-blue) ![Cloud](https://img.shields.io/badge/cloud-AWS-orange) ![TypeScript](https://img.shields.io/badge/language-TypeScript-3178C6)

**Status:** fundação em desenvolvimento. O workspace já serve a página inicial e a rota de saúde do processo. As funcionalidades de negócio e a implantação na AWS permanecem pendentes.

## Índice
- [Contexto](#contexto)
- [Produto](#produto)
- [Arquitetura](#arquitetura)
- [Stack](#stack)
- [Dados e API](#dados-e-api)
- [Segurança](#segurança)
- [Qualidade e CI/CD](#qualidade-e-cicd)
- [Infraestrutura](#infraestrutura)
- [Desenvolvimento](#desenvolvimento)
- [Documentação](#documentação)
- [Roadmap](#roadmap)
- [Projeto Integrado](#projeto-integrado)

## Contexto
Projeto Integrado de Análise e Desenvolvimento de Sistemas da UNIFEOB, 4º trimestre de 2026, módulo Computação em Nuvem. Beneficiária: MF Tecnologia e Sistemas (Matheus Francisco Desenvolvimento de Software LTDA). A utilização da própria empresa foi confirmada pelo estudante; termo assinado e comprovante cadastral ainda devem compor a entrega acadêmica. O CNPJ e documentos administrativos ficam fora do repositório público por padrão.

Hipótese: solicitações de suporte dispersas dificultam a priorização e o acompanhamento de demandas. O objetivo é validar essa necessidade e oferecer uma aplicação centralizada, demonstrando provisionamento, deploy, segurança, monitoramento, escalabilidade e qualidade. ODS 9 — Indústria, Inovação e Infraestrutura.

## Produto
| Módulo | Escopo |
|---|---|
| Autenticação | Login, logout, sessão JWT em cookie protegido, ADMIN e SUPPORT |
| Clientes | Cadastro, consulta, edição, inativação, busca |
| Chamados | Registro, prioridade, consulta, filtros, transições e resolução |
| Dashboard | Totais, distribuição por prioridade, taxa e tempo de resolução |
| Operação | Health, readiness, logs, métricas, CI/CD |

Não inclui IA, WhatsApp, pagamentos, chat, anexos, multi-tenancy, microserviços ou Kubernetes. Clientes não possuem login. O produto é single-tenant; dados de demonstração são fictícios.

## Arquitetura
```mermaid
flowchart TD
 U[Usuário] -->|HTTPS| N[Nginx na EC2]
 N --> A[Docker: Express + React estático]
 A -->|TLS / 3306| D[(RDS MySQL privado)]
 A --> L[Logs estruturados]
 E[EC2 / RDS métricas] --> W[CloudWatch]
 L -. agente opcional .-> W
 G[GitHub Actions] --> R[GHCR: imagem por SHA]
 R --> A
```
Monolito modular em camadas: HTTP → serviços → repositories → Prisma. Frontend e API na mesma origem, um artefato de aplicação. [ADRs](docs/adr/README.md) · [Diagramas](docs/diagrams/README.md).

## Stack
| Camada | Escolha proposta |
|---|---|
| Frontend | React, Vite, TypeScript, Tailwind, shadcn/ui |
| API | Express, TypeScript, Zod |
| Dados | MySQL, Prisma Migrate |
| Auth | JWT, bcrypt, RBAC |
| Qualidade | ESLint, TypeScript strict, Vitest, Supertest, k6 |
| Operação | Docker, Nginx, GitHub Actions, GHCR |
| Nuvem | EC2, RDS, CloudWatch |

O workspace usa Node 22.23.4, fixado em `.nvmrc`, e dependências com versões exatas em `package-lock.json`. O Prisma 6.19.3 foi selecionado para o ambiente MySQL dos próximos cards.

## Dados e API
Três entidades: User (1:N Ticket), Client (1:N Ticket), Ticket. Cliente ativo obrigatório na criação; inativação preserva registros. Status: OPEN → IN_PROGRESS → RESOLVED, IN_PROGRESS → OPEN e RESOLVED → OPEN. Prioridade LOW/MEDIUM/HIGH. Resolução preenche `resolvedAt`; reabertura limpa o campo. Sem exclusão física.

| Método | Rota | Permissão |
|---|---|---|
| POST | /api/auth/login | Pública |
| POST | /api/auth/logout | Autenticado |
| GET | /api/auth/me | Autenticado |
| GET | /api/clients | ADMIN/SUPPORT |
| GET | /api/clients/:id | ADMIN/SUPPORT |
| POST | /api/clients | ADMIN |
| PATCH | /api/clients/:id | ADMIN |
| GET | /api/tickets | ADMIN/SUPPORT |
| GET | /api/tickets/:id | ADMIN/SUPPORT |
| POST | /api/tickets | ADMIN/SUPPORT |
| PATCH | /api/tickets/:id | ADMIN/SUPPORT |
| PATCH | /api/tickets/:id/status | ADMIN/SUPPORT |
| GET | /api/dashboard | ADMIN/SUPPORT |
| GET | /api/health | Pública |
| GET | /api/ready | Pública |

[Contratos HTTP](specs/08-api.md) · [Modelagem](specs/07-database.md).

## Segurança
Hash bcrypt; cookie HttpOnly, Secure em produção e SameSite Strict; validação de origem nas escritas; rate limit; RBAC no servidor; segredo via ambiente; RDS não público; HTTPS; logs sem segredos. Sessão de 8h, sem refresh token; logout remove cookie, não revoga token roubado. Usuário ativo e papel conferidos a cada requisição. [Spec de segurança](specs/12-security.md).

## Qualidade e CI/CD
Metas propostas: p95 ≤ 500 ms em teste controlado de 20 VUs, 80% de cobertura nas regras de negócio, casos críticos aprovados. Não são resultados medidos. CI: install → lint → typecheck → unit → integração MySQL → build. CD: publicar SHA no GHCR → migrar com revisão → deploy → smoke test → rollback se schema compatível. [Matriz de testes](docs/test-plan.md) · [Pipeline](specs/11-cicd.md).

## Infraestrutura
AWS us-east-1 como referência; EC2 pequena, RDS MySQL Single-AZ privado, Nginx HTTPS, Security Groups, CloudWatch. Escala vertical demonstrável se permitida, horizontal com ALB/Auto Scaling como evolução (não alegar implementação sem evidência). RDS é DBaaS; confirmar se PaaS de aplicação adicional é exigido. Controlar custos e remover recursos após demonstração; sandbox educacional é temporário. [Cloud](specs/09-cloud.md) · [Observabilidade](specs/13-observability.md).

## Desenvolvimento
Com Node 22.23.4 e npm 10, execute na raiz do repositório. Copie o exemplo para criar o arquivo local de configuração, que não é versionado. Defina senhas locais distintas para `MYSQL_PASSWORD` e `MYSQL_ROOT_PASSWORD`, substituindo ambos os placeholders da senha de aplicação pelo mesmo segredo: a senha em `DATABASE_URL` representa o valor de `MYSQL_PASSWORD`, URL-encoded quando tiver caracteres reservados.

```bash
cp .env.example .env
npm ci
docker compose up -d --wait
npm run dev
```

No Windows PowerShell, use `Copy-Item .env.example .env`. O Compose inicia MySQL 8.4 somente em `127.0.0.1:3306`, com os dados preservados no volume `mf_servicedesk_mysql_data`; a aplicação conecta com `MYSQL_USER`, não com root.

Abra `http://localhost:5173`. O Vite encaminha `/api` ao Express na porta definida por `PORT` (3000 por padrão); os comandos de desenvolvimento e produção carregam `.env` sem substituir variáveis já definidas pelo processo. `GET /api/health` é liveness do processo. `GET /api/ready` executa uma consulta ao MySQL e retorna 503 quando o banco está indisponível. Nesta etapa, `mysql2` implementa a consulta de readiness antes do schema Prisma do MF-003. O prefixo `/api` permanece reservado ao Express; as demais rotas HTML usam o fallback da SPA.

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

O build compila a SPA e a API. `npm start` serve ambas em `http://localhost:3000`; as rotas `/api` são tratadas separadamente do fallback da SPA.

```bash
docker compose down
```

Esse comando remove os containers e preserva o volume local.

## Documentação
| Documento | Conteúdo |
|---|---|
| [PRD](docs/PRD.md) | Visão, personas, escopo, requisitos |
| [Specs](specs/README.md) | 14 especificações funcionais e técnicas |
| [Backlog](backlog/README.md) | 8 épicos, 32 cards, prioridades e dependências |
| [ADRs](docs/adr/README.md) | 9 decisões arquiteturais |
| [Plano de testes](docs/test-plan.md) | 24 casos iniciais |
| [Roadmap](docs/roadmap.md) | Releases, riscos, DoR/DoD |
| [Entrega acadêmica](docs/academic/README.md) | Pôster, roteiro, evidências e checklist |
| [AGENTS.md](AGENTS.md) | Instruções para agentes de código |

## Roadmap
- v0.1: fundação, banco e seed.
- v0.2: autenticação, segurança e clientes.
- v0.3: chamados e dashboard.
- v0.4: testes e validação.
- v0.5: cloud, CI/CD, monitoramento.
- v1.0: entrega acadêmica com evidências reais.

Estimativa anterior de 18 horas é apenas referência otimista com assistência; não é compromisso. Priorização: fluxo completo, segurança, deploy, testes e evidências antes de refinamentos opcionais.

## Projeto Integrado
Título: Desenvolvimento e Implantação de um Sistema de Gestão de Chamados Técnicos em Computação em Nuvem com Aplicação de Práticas de DevOps e Qualidade de Software.

Orientadora: Mariangela Martimbianco Santos. Entregáveis: pôster PDF, vídeo de 10–15 min, análise das duas disciplinas, consentimento assinado, comprovante CNPJ ativo, relatório de extensão e progressão AVA. Prazo indicado no material: 23–30/11/2026 para entrega final; progressão e correções do relatório até 02/12/2026, conforme calendário. Confirmar situação no AVA; nenhuma entrega foi feita por este repositório.

Relação temática com CNAEs: desenvolvimento sob encomenda (62.01-5-01), licenciamento padronizado (62.03-1-00), customizável (62.02-3-00), processamento/hospedagem (63.11-9-00) e suporte técnico (62.09-1-00).

## Referências técnicas
- [AWS Documentation](https://docs.aws.amazon.com/)
- [GitHub Actions](https://docs.github.com/actions)
- [Prisma](https://www.prisma.io/docs)
- [Express](https://expressjs.com/)
- [React](https://react.dev/)
- [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/)
- Materiais UNIFEOB de Computação em Nuvem e orientações do PI, 4º trimestre de 2026 (não redistribuídos).

## Licenciamento
Licença ainda não definida pelo titular. Não há concessão explícita de licença de software neste snapshot. 
