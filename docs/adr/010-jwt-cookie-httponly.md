# ADR 010 — JWT em cookie HttpOnly, com conferência do usuário no banco

**Status:** Aceita. Implementada no código. O atributo `Secure` depende de `NODE_ENV=production` e do HTTPS da ADR 014, que ainda não foi implantado.

## Contexto
A SPA precisa de sessão sem guardar o token em JavaScript. A SPEC-12 exige cookie `HttpOnly`, `Secure` em produção, `SameSite=Strict`, validação de origem nas escritas, expiração de 8 horas e ausência de refresh token.

## Decisão
- O login (`POST /api/auth/login`) emite um JWT HS256 com `sub` igual ao id do usuário. A expiração vem de `JWT_EXPIRES_IN` (padrão `8h`).
- O token vai no cookie `mf_session`, com `HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure` quando `NODE_ENV=production`.
- Em cada requisição autenticada, a API verifica a assinatura, valida o formato de `sub` e recarrega o usuário pelo id. Se ele não existir ou estiver inativo, responde `401`. O papel usado na autorização é o do banco naquele momento.
- O logout (`POST /api/auth/logout`) limpa o cookie e responde `204`.
- O login tem limite de 5 tentativas a cada 15 minutos por IP.
- Escritas (`POST`, `PUT`, `PATCH`, `DELETE`) são recusadas com `403` quando o cabeçalho `Origin` existe e é diferente de `APP_ORIGIN`.

## Alternativas consideradas
- **Token no `localStorage`:** exposto a qualquer script da página.
- **Sessão guardada no servidor ou em Redis:** Redis está fora do escopo do projeto.
- **Refresh token:** fora do escopo, pela SPEC-12.

## Consequências
- Inativar um usuário ou mudar o papel tem efeito na próxima requisição. Isso custa uma consulta ao banco por requisição autenticada.
- Sem revogação central, o modelo depende da checagem do usuário a cada requisição.

## Limitações
- O logout não revoga um token copiado. Ele continua válido até expirar, até 8 horas, enquanto o usuário estiver ativo.
- O `maxAge` do cookie está fixo em 8 horas e não acompanha `JWT_EXPIRES_IN`. Se a expiração do JWT mudar, o cookie precisa ser ajustado também.
- O limite de tentativas de login fica na memória de cada processo. Com várias instâncias, cada uma teria o seu limite.
- Requisições sem cabeçalho `Origin` são aceitas nas escritas. A proteção principal nesse caso é o `SameSite=Strict`.
- `JWT_SECRET` precisa ter pelo menos 32 caracteres. O placeholder de `.env.example` tem 33 caracteres e passa nessa validação. Por isso ele deve ser substituído manualmente.
