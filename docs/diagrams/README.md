# Diagramas

Os diagramas são escritos em Mermaid, dentro deste Markdown. Visualizadores com suporte a Mermaid (como o GitHub) os renderizam. Esta documentação não foi renderizada por uma ferramenta durante a escrita: a sintaxe foi revisada manualmente.

Fonte de verdade do modelo de dados: [`apps/api/prisma/schema.prisma`](../../apps/api/prisma/schema.prisma). O arquivo [`schema.prisma.example`](schema.prisma.example) é uma modelagem anterior e não deve ser usado como referência. Ele difere do schema real em valores padrão (`role` e `priority`), no tipo de `description` (`@db.Text`) e nos nomes de campos e relações do chamado.

## 1. Arquitetura da aplicação (camadas)

```mermaid
flowchart TD
  UI["React e Vite (apps/web)"] -->|"HTTP em /api"| MW["Middlewares: request ID, log, Helmet, origem, JSON, cookies"]
  MW --> R["Rotas Express por módulo"]
  R --> AUTH["Autenticação: JWT, usuário ativo e papel"]
  R --> S["Services: auth, clients, tickets, dashboard"]
  S --> REPO["Repositories com Prisma"]
  REPO --> DB[("MySQL")]
```

Legenda: as rotas validam a entrada com Zod, os services aplicam as regras de negócio e os repositories executam as consultas. O middleware de autenticação roda antes das rotas protegidas.

## 2. Ambiente local

```mermaid
flowchart TD
  subgraph DEV["npm run dev"]
    B1["Navegador em http://localhost:5173"] --> VITE["Vite na porta 5173"]
    VITE -->|"/api pelo proxy"| API1["Express com --watch na porta 3000"]
  end
  subgraph PROD["npm run build e npm start"]
    B2["Navegador em http://localhost:3000"] --> API2["Express: /api e arquivos de apps/web/dist"]
  end
  API1 --> DB
  API2 --> DB
  DB[("MySQL 8.4 no Docker em 127.0.0.1:3306, volume mf_servicedesk_mysql_data")]
```

Legenda: em desenvolvimento, o Vite encaminha `/api` ao Express. Esse proxy reescreve o cabeçalho `Origin` apenas quando ele vem de `http://localhost:5173`, de modo que `APP_ORIGIN=http://localhost:3000` funciona nos dois modos.

## 3. Modelo de dados

```mermaid
erDiagram
  USERS ||--o{ TICKETS : "cria (created_by, RESTRICT)"
  CLIENTS ||--o{ TICKETS : "recebe (client_id, RESTRICT)"
  USERS {
    int id PK
    varchar name "ate 120"
    varchar email UK "ate 254"
    varchar password_hash "bcrypt"
    varchar role "ADMIN ou SUPPORT"
    boolean active
    datetime created_at
    datetime updated_at
  }
  CLIENTS {
    int id PK
    varchar name "ate 120"
    varchar company "opcional, ate 150"
    varchar email "opcional, ate 254"
    varchar phone "opcional, ate 20"
    boolean active
    datetime created_at
    datetime updated_at
  }
  TICKETS {
    int id PK
    int client_id FK
    int created_by FK
    varchar title "ate 150"
    text description
    varchar status "OPEN, IN_PROGRESS ou RESOLVED"
    varchar priority "LOW, MEDIUM ou HIGH"
    datetime created_at
    datetime updated_at
    datetime resolved_at "opcional"
  }
```

Legenda: as tabelas são `users`, `clients` e `tickets`, mapeadas pelos models `User`, `Client` e `Ticket`. Os tipos `role`, `status` e `priority` são enums no Prisma. Nenhuma relação permite exclusão em cascata.

## 4. Login e requisição autenticada

```mermaid
sequenceDiagram
  participant NAV as Navegador
  participant API as API Express
  participant DB as MySQL

  NAV->>API: POST /api/auth/login (e-mail e senha)
  API->>API: limite de 5 tentativas a cada 15 min por IP e validação Zod
  API->>DB: busca usuário pelo e-mail
  API->>API: bcrypt compare (usa hash fictício se o usuário não existe ou está inativo)
  alt credenciais válidas e usuário ativo
    API-->>NAV: 200 com dados do usuário (sem hash) e cookie mf_session HttpOnly SameSite Strict
  else credenciais inválidas
    API-->>NAV: 401 INVALID_CREDENTIALS
  end

  NAV->>API: requisição protegida com cookie mf_session
  API->>API: confere Origin em escritas e verifica o JWT (HS256)
  API->>DB: busca usuário pelo id do token
  alt usuário inexistente ou inativo
    API-->>NAV: 401 UNAUTHENTICATED
  else usuário ativo
    API->>API: confere o papel exigido pela rota
    alt papel insuficiente
      API-->>NAV: 403 FORBIDDEN
    else papel permitido
      API-->>NAV: resposta da rota
    end
  end
```

Legenda: o logout apenas limpa o cookie. Um token copiado continua válido até expirar, mas deixa de funcionar assim que o usuário for inativado, porque a checagem ocorre a cada requisição.

## 5. Criação de chamado durante a inativação do cliente

```mermaid
sequenceDiagram
  participant AT as Atendente (ADMIN ou SUPPORT)
  participant ADM as Administrador (ADMIN)
  participant API as API Express
  participant DB as MySQL (InnoDB)

  AT->>API: POST /api/tickets (clientId 7)
  API->>DB: BEGIN
  API->>DB: SELECT id, active FROM clients WHERE id = 7 FOR UPDATE
  DB-->>API: cliente 7 com active = 1 (linha travada)
  ADM->>API: PATCH /api/clients/7 com active false
  API->>DB: UPDATE clients SET active = 0 (aguarda a trava)
  API->>DB: INSERT do chamado
  API->>DB: COMMIT (libera a trava)
  DB-->>API: UPDATE concluído (cliente inativo)
  API-->>AT: 201 com o chamado criado

  Note over AT,DB: Caso alternativo: a inativação é confirmada antes da leitura da transação
  alt o SELECT encontra active = 0
    DB-->>API: cliente inativo
    API->>DB: ROLLBACK, sem inserir chamado
    API-->>AT: 409 CLIENT_INACTIVE
  else o SELECT encontra cliente inexistente
    API-->>AT: 409 CLIENT_NOT_FOUND
  end
```

Legenda: o `FOR UPDATE` trava a linha do cliente até o `COMMIT`. A inativação concorrente precisa dessa mesma linha, então ela espera ou é lida já confirmada. Em qualquer dos casos, a API nunca grava um chamado para cliente inativo que já estava confirmado como inativo. Chamados criados antes da inativação permanecem vinculados ao cliente.

## 6. Estados do chamado

```mermaid
stateDiagram-v2
  [*] --> OPEN : criação
  OPEN --> IN_PROGRESS : iniciar atendimento
  IN_PROGRESS --> OPEN : devolver à fila
  IN_PROGRESS --> RESOLVED : resolver (preenche resolved_at)
  RESOLVED --> OPEN : reabrir (limpa resolved_at)
```

Legenda: outras transições respondem `409 INVALID_STATUS_TRANSITION`. Se o status mudou entre a leitura e a escrita, a API responde `409 STATUS_CONFLICT`.

## 7. Infraestrutura planejada na AWS

> **Planejado, não implantado.** Este diagrama descreve a arquitetura da ADR 004 e das ADRs 011 a 014. Nenhum recurso foi criado na AWS e nenhum pipeline foi executado no GitHub Actions.

```mermaid
flowchart LR
  U["Usuário (navegador)"] -->|"HTTPS 443"| DNS["Subdomínio DuckDNS"]
  DNS --> EIP["Elastic IP"]
  ADM["Administrador"] -->|"SSM Session Manager (sem SSH)"| SRV
  GH["GitHub Actions (planejado)"] -->|"imagem por SHA (planejado)"| GHCR["GHCR (planejado)"]
  subgraph AWS["AWS us-east-1 (planejado)"]
    EIP --> SRV
    subgraph SRV["EC2 única, pública, com Elastic IP"]
      NGINX["Nginx com TLS (Let's Encrypt)"] -->|"porta 3000"| APP["Contêiner Express e SPA"]
    end
    APP -->|"TLS, porta 3306 (security group)"| RDS[("RDS MySQL 8.4 privado, Single-AZ")]
    SRV -.-> CW["CloudWatch"]
    RDS -.-> CW
  end
  GHCR -.->|"pull (planejado)"| SRV
```

Legenda: a EC2 é a única instância de aplicação, sem alta disponibilidade. O RDS não tem acesso público. A escala horizontal com ALB e Auto Scaling é uma evolução planejada e não foi demonstrada.
