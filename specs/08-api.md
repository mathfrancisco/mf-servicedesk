# SPEC-08 — Contratos REST
P0; filtros avançados P1. Prefixo /api; JSON; datas ISO 8601 UTC; erros padronizados. Contratos propostos, ainda não implementados.

| Método | Rota | Body / retorno | Papel |
|---|---|---|---|
| POST | /auth/login | email,password → data user + cookie | público |
| POST | /auth/logout | 204, limpa cookie | autenticado |
| GET | /auth/me | data user | ambos |
| GET | /clients | lista paginada | ambos |
| GET | /clients/:id | data client | ambos |
| POST | /clients | name,company?,email?,phone? → 201 | ADMIN |
| PATCH | /clients/:id | campos editáveis, active? → 200 | ADMIN |
| GET | /tickets | lista paginada | ambos |
| GET | /tickets/:id | data ticket | ambos |
| POST | /tickets | title,description,clientId,priority? → 201 | ambos |
| PATCH | /tickets/:id | title?,description?,priority? → 200 | ambos |
| PATCH | /tickets/:id/status | status → 200 | ambos |
| GET | /dashboard | data indicadores | ambos |
| GET | /health | status,service,version | público |
| GET | /ready | status,database (503 se indisponível) | público |

Query de tickets: page=1, limit=20 (máx 100), status,priority,clientId,search; clients: page,limit,search,active. IDs inteiros positivos, enums válidos, rejeitar campos não permitidos e PATCH vazio. Lista: `{data: [], pagination: {page,limit,total,totalPages}}`. Ordenar tickets por createdAt DESC,id DESC; clientes por name,id. `totalPages=0` se total=0. Detail/create/update `{data: {...}}`. Login data id/name/email/role, nunca hash. `active` booleano. Status de criação e createdBy atribuídos no servidor.

Exemplo POST /api/tickets:
```json
{"title":"Falha na integração da API","description":"A integração apresenta timeout.","clientId":1,"priority":"HIGH"}
```
Resposta 201: data com id, title, description, clientId, createdBy, priority, status OPEN, createdAt, updatedAt, resolvedAt null.

Dashboard exemplo: `{data:{totalTickets:48,openTickets:12,inProgressTickets:8,resolvedTickets:28,resolutionRate:58.33,averageResolutionHours:4.2,byPriority:{LOW:14,MEDIUM:24,HIGH:10}}}` (simulado).

Erro: `{error:{code:"INVALID_STATUS_TRANSITION",message:"Transição de status não permitida.",requestId:"example"}}`. 400 validação, 401 auth, 403 permissão, 404 inexistente, 409 conflito, 429 limite, 500 interno, 503 readiness. Sem stack trace. Health/readiness respostas simples, sem detalhes de infraestrutura. OpenAPI opcional P1. Aceite: contratos e códigos exercitados por Supertest, validação em servidor, nenhuma senha retornada.
