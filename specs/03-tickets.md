# SPEC-03 — Chamados
P0 núcleo; P1 busca/filtros. Depende de SPEC-01 e 02.

RF-015 criar; RF-016 vincular cliente; RF-017 listar; RF-018 detalhe; RF-019 editar título/descrição; RF-020 prioridade; RF-021 status; RF-022 filtros; RF-023 busca título/protocolo; RF-024 registrar resolução; RF-025 reabrir.

| Campo | Regra |
|---|---|
| id | inteiro, protocolo automático |
| title | 5–150 caracteres |
| description | 10–3000 caracteres |
| clientId | cliente existente e ativo na criação |
| priority | LOW/MEDIUM/HIGH, MEDIUM padrão |
| status | OPEN/IN_PROGRESS/RESOLVED, OPEN inicial |
| createdBy | sessão autenticada |
| createdAt/updatedAt | automáticos em UTC |
| resolvedAt | nulo até resolução |

RN-012 cliente ativo na criação; RN-013 status inicial OPEN; RN-014 MEDIUM padrão; RN-015 autor vem da sessão; RN-016 transições válidas apenas; RN-017 resolver preenche resolvedAt; RN-018 reabrir limpa resolvedAt; RN-019 sem exclusão física; RN-020 vínculo/autor/data originais preservados. PATCH de edição não altera status, cliente ou autor. Mudança de cliente fora do MVP. Cliente inativo pode ter chamados existentes resolvidos/reabertos.

```mermaid
stateDiagram-v2
 [*] --> OPEN
 OPEN --> IN_PROGRESS
 IN_PROGRESS --> OPEN
 IN_PROGRESS --> RESOLVED
 RESOLVED --> OPEN
```

Aceite: criar válido 201; cliente inexistente 404/inativo 409; dados inválidos 400; status inicial definido pelo servidor; OPEN→RESOLVED 409; reabertura limpa data; transição condicional ao estado anterior, em conflito 409 sem sobrescrever. Atualização de status e resolvedAt atômica. Validar cliente ativo na criação de forma consistente com inativação concorrente (transação/locking ou estratégia equivalente). Filtros combinados, ordem createdAt DESC/id DESC. Busca numérica por protocolo exato ou título, páginas limitadas.

Cards MF-012–015; TC-009–020.
