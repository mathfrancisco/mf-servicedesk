# SPEC-02 — Clientes
P0 núcleo; P1 busca e filtros. Dependência SPEC-01.

RF-008 cadastrar; RF-009 listar; RF-010 consultar detalhe; RF-011 atualizar; RF-012 inativar/reativar; RF-013 buscar nome; RF-014 filtrar situação.

| Campo | Regra |
|---|---|
| name | obrigatório, 3–120 caracteres após trim |
| company | opcional, até 150 |
| email | opcional, formato válido, até 254 |
| phone | opcional, até 20 |
| active | booleano, true inicialmente |
| createdAt/updatedAt | automáticos |

RN-007 nome obrigatório; RN-008 ativo na criação; RN-009 inativo não recebe novo chamado; RN-010 preservar chamados existentes; RN-011 sem exclusão física.

Aceite: ADMIN cria válido 201, inválido 400, SUPPORT escreve 403; GET inexistente 404; inativação via PATCH preserva histórico, reativação permite novos chamados. Filtros por nome/active combináveis, paginação consistente; UI oculta controles de mutação para SUPPORT, mas backend é autoridade. Cliente inativo não aparece como opção de novo chamado. Não afirmar que dados históricos de contato são imutáveis: vínculo e criação são preservados, cadastro atual pode mudar.

Cards MF-009–011; TC-006–011.
