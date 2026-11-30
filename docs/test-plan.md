# Plano de testes

Todos pendentes. Executar com MySQL isolado e dados fictícios.

| ID | Cenário | Resultado esperado | Status |
|---|---|---|---|
| TC-001 | Login válido | 200 | Pendente |
| TC-002 | Senha inválida | 401 | Pendente |
| TC-003 | Usuário inativo | 401 | Pendente |
| TC-004 | Rota sem autenticação | 401 | Pendente |
| TC-005 | SUPPORT cadastra cliente | 403 | Pendente |
| TC-006 | Cliente válido | 201 | Pendente |
| TC-007 | Cliente sem nome | 400 | Pendente |
| TC-008 | Inativar cliente | 200 e histórico preservado | Pendente |
| TC-009 | Criar chamado cliente ativo | 201 | Pendente |
| TC-010 | Cliente inexistente | 404 | Pendente |
| TC-011 | Cliente inativo | 409 | Pendente |
| TC-012 | Título inválido | 400 | Pendente |
| TC-013 | Prioridade inválida | 400 | Pendente |
| TC-014 | OPEN → IN_PROGRESS | 200 | Pendente |
| TC-015 | IN_PROGRESS → RESOLVED | 200 | Pendente |
| TC-016 | OPEN → RESOLVED | 409, estado preservado | Pendente |
| TC-017 | Reabrir chamado | 200 | Pendente |
| TC-018 | Resolver preenche resolvedAt | data preenchida | Pendente |
| TC-019 | Reabrir limpa resolvedAt | null | Pendente |
| TC-020 | Filtrar status | registros corretos | Pendente |
| TC-021 | Dashboard vazio | zeros, média null | Pendente |
| TC-022 | Dashboard populado | agregações corretas | Pendente |
| TC-023 | Health | 200 | Pendente |
| TC-024 | Banco indisponível | readiness 503 | Pendente |

Complementares: logout, token expirado, rate limit, origem inválida, concorrência de transições, paginação, fluxo E2E e TLS. k6: teste controlado 20 VUs, registrar duração, p95, erros e recursos. Meta 80% cobertura business logic e p95 ≤500ms, não resultados.
