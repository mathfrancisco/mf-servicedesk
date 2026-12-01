# ADR 003 — MySQL com Prisma 6.19.3

**Status:** Aceita. Implementada no código. A versão do Prisma é tratada no ADR 015.

## Contexto
Usuários, clientes e chamados se relacionam por chaves estrangeiras. O projeto precisa de migrações versionadas, de restrições de integridade e de transições de status que não sofram com requisições concorrentes. A SPEC-07 prevê MySQL, local em Docker e gerenciado na AWS.

## Decisão
- MySQL 8.4 no ambiente local (Docker Compose, em `127.0.0.1:3306`) e RDS MySQL 8.4 na nuvem (ADR 013).
- Prisma Client e Prisma Migrate. A migração inicial está em `apps/api/prisma/migrations`. O schema real é `apps/api/prisma/schema.prisma`.
- Chaves estrangeiras com `ON DELETE RESTRICT` e `ON UPDATE RESTRICT`. Não há exclusão física de clientes nem de chamados.
- **Criação de chamado:** a transação lê o cliente com `SELECT ... FOR UPDATE` (trava a linha), confirma que ele existe e está ativo e só então insere o chamado. Se a inativação do cliente chegar ao mesmo tempo, ela espera a trava ou é lida já confirmada. O cenário está em `docs/diagrams/README.md`.
- **Transição de status:** o `UPDATE` tem condição `WHERE id = ? AND status = <status lido>`. Se nenhuma linha foi alterada, a API responde `409 STATUS_CONFLICT`, porque outra operação mudou o status antes.
- **Dashboard:** agregações em SQL bruto usando o `$queryRaw` com template do Prisma, que envia os valores como parâmetros. Nenhum valor é interpolado na string.
- O MySQL local usa `--default-time-zone=+00:00`, para que as datas sejam gravadas em UTC.

## Alternativas consideradas
- **mysql2 puro ou Knex/TypeORM:** mais código manual para migrações e tipos. O `mysql2` é usado apenas na consulta de readiness.
- **PostgreSQL:** não é o banco previsto pela SPEC-07.

## Consequências
- Migrações ficam versionadas e revisáveis.
- É preciso executar `npm run prisma:generate` após a instalação das dependências.
- O dashboard depende de SQL bruto, que deve ser revisado com cuidado a cada mudança.

## Limitações
- A versão 6 do Prisma tem achados no `npm audit` (ADR 015).
- A migração inicial ainda não foi aplicada em um RDS na AWS.
