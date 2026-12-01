# ADR 007 — API REST em JSON

**Status:** Aceita. Implementada no código.

## Contexto
O front-end React consome a API por HTTP. Os contratos precisam ser simples, previsíveis e testáveis com Supertest. A SPEC-08 define as rotas.

## Decisão
- Prefixo `/api`. Recursos: `/auth`, `/clients`, `/tickets`, `/dashboard`, `/health` e `/ready`.
- Sucesso: `{ "data": ... }`. Listas: `{ "data": [...], "pagination": { page, limit, total, totalPages } }`.
- Erro: `{ "error": { "code", "message", "requestId" } }`, com `requestId` por requisição (cabeçalho `X-Request-Id`).
- Atualização parcial com `PATCH`. Mudança de status tem rota própria: `PATCH /api/tickets/:id/status`.
- Códigos HTTP: 400 validação, 401 autenticação, 403 permissão, 404 não encontrado, 409 conflito de regra ou de status, 429 limite de tentativas, 413 corpo grande, 503 readiness.

## Alternativas consideradas
- **GraphQL:** mais camadas de schema e de cliente do que o escopo justifica.
- **RPC com uma rota por ação:** menos aderente aos recursos e mais difícil de documentar.

## Consequências
- Rotas e códigos são simples de testar com Supertest.
- Respostas de chamado trazem também `client` e `author` (nome e id), além dos campos da SPEC-08.

## Limitações
- Não há documento OpenAPI gerado. A especificação é a SPEC-08 e os testes de integração.
