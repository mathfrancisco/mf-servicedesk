# SPEC-01 — Autenticação e autorização
P0 · Atores ADMIN e SUPPORT · Dependência SPEC-07.

| ID | Requisito |
|---|---|
| RF-001 | Login por e-mail e senha |
| RF-002 | Validar credenciais |
| RF-003 | Manter sessão autenticada |
| RF-004 | Logout |
| RF-005 | Proteger endpoints privados |
| RF-006 | Autorizar por perfil |
| RF-007 | Consultar usuário autenticado |

RN-001 e-mail único, normalizado; RN-002 hash bcrypt; RN-003 usuário inativo não acessa; RN-004 JWT 8h; RN-005 erro genérico de credenciais; RN-006 sem cadastro público, contas provisionadas por seed administrativo.

| Operação | ADMIN | SUPPORT |
|---|---|---|
| Dashboard, ler clientes e chamados | Sim | Sim |
| Criar/editar/inativar/reativar cliente | Sim | Não |
| Criar/editar/alterar status/reabrir chamado | Sim | Sim |

Cookie HttpOnly, Secure em produção, SameSite Strict, mesma origem. Logout limpa cookie, não revoga token copiado. Middleware verifica assinatura, validade e estado/papel atual no banco. Login com rate limit. Nunca retornar hash.

## Aceite
- Given usuário ativo com senha correta, when login, then 200, cookie e acesso ao dashboard.
- Senha incorreta, usuário inexistente/inativo ou token expirado: 401 genérico.
- SUPPORT tenta mutação de cliente: 403; sem sessão: 401.
- Logout 204 limpa cookie; /me não devolve hash.

Cards MF-005–008; TC-001–005.
