# ADR 008 — Inativação de clientes, sem exclusão física

**Status:** Aceita. Implementada no código.

## Contexto
Chamados precisam manter o vínculo com o cliente para histórico e para o dashboard. A chave estrangeira `tickets.client_id` tem `RESTRICT`, então apagar um cliente com chamados falharia de qualquer forma.

## Decisão
- Campo `active` em `clients`, padrão `true`.
- `PATCH /api/clients/:id` com `{ "active": false }` inativa o cliente (somente ADMIN).
- Criar chamado para cliente inativo responde `409 CLIENT_INACTIVE`. A verificação ocorre dentro da transação, com trava de linha (ADR 003).
- A listagem de clientes aceita o filtro `active`.
- Não há rota de exclusão para clientes nem para chamados.

## Alternativas consideradas
- **Exclusão física com cascata:** apagaria o histórico de chamados.
- **Tabela separada de clientes arquivados:** mais complexidade sem ganho para o escopo.

## Consequências
- O histórico é preservado.
- Chamados já existentes de um cliente inativo continuam visíveis e podem ser editados e ter o status alterado.
- O seed reativa clientes que tenham o mesmo nome e o mesmo e-mail de um cliente de demonstração (ver o README, seção de desenvolvimento).

## Limitações
- Não há motivo de inativação nem registro de quem inativou.
