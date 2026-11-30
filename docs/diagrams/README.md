# Diagramas
```mermaid
flowchart TD
  UI[React/Vite] --> HTTP[Express routes/controller]
  HTTP --> S[Auth / Clients / Tickets / Dashboard services]
  S --> R[Repositories / Prisma]
  R --> DB[(MySQL)]
```
```mermaid
erDiagram
 USER ||--o{ TICKET : creates
 CLIENT ||--o{ TICKET : owns
 USER { int id PK }
 CLIENT { int id PK }
 TICKET { int id PK
 int client_id FK
 int created_by FK }
```
```mermaid
flowchart LR
 U[HTTPS] --> EC2[Nginx + Docker on EC2]
 EC2 --> DB[(Private RDS)]
 EC2 --> CW[CloudWatch]
 G[GitHub Actions] --> GH[GHCR]
 GH --> EC2
```
Escala futura: ALB → ASG EC2 → RDS; sem execução comprovada. Estados do chamado em SPEC-03.
