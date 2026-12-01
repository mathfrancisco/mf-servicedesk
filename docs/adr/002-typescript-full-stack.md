# ADR 002 — TypeScript em toda a stack

**Status:** Aceita. Implementada no código.

## Contexto
Front-end e API são mantidos pela mesma equipe no mesmo repositório. Os contratos de entrada e saída precisam ser claros para os testes e para o cliente web.

## Decisão
- TypeScript com `strict` no front-end (`apps/web`) e na API (`apps/api`), com `tsconfig` em cada workspace.
- Validação de entrada no servidor com Zod, em objetos estritos (`z.strictObject`), que rejeitam campos não previstos.
- Verificação de tipos com `npm run typecheck` (executa em todos os workspaces).

## Alternativas consideradas
- **JavaScript puro:** sem checagem estática de contratos.
- **Duas linguagens (uma no front e outra no back):** exigiria tipos duplicados em duas linguagens e mais ferramentas.

## Consequências
- Refatorações são verificadas pelo compilador em toda a base.
- Há custo de escrita de tipos e de configuração.
- O pacote compartilhado de contratos previsto na SPEC-06 (`packages/shared/contracts`) não existe no repositório. Os tipos do cliente web (`apps/web/src/services/types.ts`) são mantidos à parte, à mão.

## Limitações
- Não há garantia automática de que os tipos do front-end coincidem com as respostas da API. Essa garantia depende dos testes de integração.
