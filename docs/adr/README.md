# Architecture Decision Records

Cada ADR segue o mesmo formato: contexto, decisão, alternativas consideradas, consequências e limitações.

Legenda de status:
- **Aceita:** decisão adotada. Quando diz "implementada", o código do repositório já reflete a decisão.
- **Aceita, não implantada:** decisão adotada para a infraestrutura na AWS. Nenhum recurso foi criado e nenhum pipeline foi executado.
- **Aceita de forma temporária:** decisão com revisão obrigatória antes da entrega.

| ADR | Decisão | Status | Motivo / trade-off |
|---|---|---|---|
| [001](001-monolito-modular.md) | Monolito modular | Aceita | Menos serviços; escala conjunta |
| [002](002-typescript-full-stack.md) | TypeScript full stack | Aceita | Familiaridade e tipos compartilhados por convenção |
| [003](003-mysql-prisma.md) | MySQL com Prisma 6.19.3 | Aceita | Integridade pelo banco, transações e migrações |
| [004](004-aws-nuvem-alvo.md) | AWS como nuvem alvo | Aceita, não implantada | Serviços gerenciados; custo e remoção de recursos |
| [005](005-docker.md) | Docker | Aceita | Reprodutibilidade; exige Docker no host |
| [006](006-frontend-servido-pelo-express.md) | Frontend servido pelo Express | Aceita | Mesma origem, um deploy |
| [007](007-rest.md) | API REST em JSON | Aceita | Contratos simples e testáveis |
| [008](008-inativacao-de-clientes.md) | Inativação de clientes | Aceita | Preserva vínculos; sem exclusão física |
| [009](009-single-tenant.md) | Single-tenant | Aceita | Reduz escopo; sem isolamento entre organizações |
| [010](010-jwt-cookie-httponly.md) | JWT em cookie HttpOnly com conferência no banco | Aceita | Token fora do JavaScript; logout não revoga token copiado |
| [011](011-cloudformation.md) | CloudFormation para a infraestrutura | Aceita, não implantada | Nativo da AWS; change sets revisáveis |
| [012](012-ec2-unica-rds-privado-ssm.md) | Uma EC2, RDS privado e SSM sem SSH | Aceita, não implantada | Simples e de baixo custo; sem alta disponibilidade |
| [013](013-rds-mysql-84.md) | RDS MySQL 8.4 com Extended Support desativado | Aceita, não implantada | Versão 8.0 saiu do suporte padrão em 31/07/2026 |
| [014](014-https-duckdns-letsencrypt-eip.md) | HTTPS com DuckDNS, Let's Encrypt e Elastic IP | Aceita, não implantada | HTTPS sem domínio pago; depende de terceiro e de renovação |
| [015](015-permanecer-prisma-6.md) | Permanecer no Prisma 6.19.3 por enquanto | Aceita de forma temporária | Evita upgrade major sem validação; achados do npm audit registrados |

Referências das versões usadas: [compatibilidade do Prisma ORM 6](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v6) e [requisitos do Vite 7](https://vite.dev/blog/announcing-vite7).
