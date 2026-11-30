# SPEC-07 — Banco e persistência
P0. MySQL gerenciado no cloud, local em Docker. Prisma migrations, UTC, FK com Restrict, sem exclusão física. Três tabelas.

| Tabela | Campos |
|---|---|
| users | id PK, name varchar(120), email unique varchar(254), password_hash, role ADMIN/SUPPORT, active true, created_at, updated_at |
| clients | id PK, name varchar(120), company varchar(150) nullable, email varchar(254) nullable, phone varchar(20) nullable, active true, created_at, updated_at |
| tickets | id PK, client_id FK, created_by FK, title varchar(150), description text, status OPEN/IN_PROGRESS/RESOLVED, priority LOW/MEDIUM/HIGH, created_at, updated_at, resolved_at nullable |

IDs auto-increment; enums e defaults conforme specs 01–03. Índices clients(name, separadamente active), tickets(client_id), tickets(created_by), tickets(status,priority), tickets(created_at). Considerar índice composto somente após medição. User/Client 1:N Ticket. Seed idempotente: dois usuários com senhas fornecidas por ambiente, três clientes, vinte chamados fictícios distribuídos por status/prioridade, datas coerentes. Nunca seed de teste em produção real. Configuração Prisma depende da versão escolhida; modelo em docs/diagrams/schema.prisma.example não é migration executada.

Aceite: migrate em banco vazio e seed repetível; FKs impedem órfãos; persistência após restart; backup e restauração documentados. MF-003/004.
