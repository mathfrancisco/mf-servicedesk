# ADR 009 — Single-tenant

**Status:** Aceita. Implementada no código.

## Contexto
O projeto atende uma única organização beneficiária, em um contexto acadêmico. Multi-tenancy aumentaria o escopo de modelagem, de autorização e de testes.

## Decisão
O banco não tem coluna de tenant. Todos os usuários autenticados enxergam os mesmos clientes e chamados, conforme o papel (ADMIN ou SUPPORT).

## Alternativas consideradas
- **Multi-tenant por coluna (`tenant_id`) ou por schema:** fora do escopo da SPEC-01 e da SPEC-07.

## Consequências
- Modelo e autorização simples.
- Não há isolamento de dados entre organizações.

## Limitações
- O sistema não serve como produto multi-cliente sem refatoração de modelo e de autorização.
