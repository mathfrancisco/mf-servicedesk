# Architecture Decision Records
Status: propostos, validados durante implementação.
| ADR | Decisão | Motivo / trade-off |
|---|---|---|
| 001 | Monolito modular | Menos serviços; escala conjunta |
| 002 | TypeScript full stack | Familiaridade e contratos compartilhados |
| 003 | MySQL + Prisma 6.19.3 | Compatível com Node 22 e com o datasource MySQL previsto |
| 004 | AWS | Guia educacional; confirmar restrições |
| 005 | Docker | Reprodutibilidade; exige host/registry |
| 006 | Frontend servido pelo Express | Mesma origem, um deploy; release conjunto |
| 007 | REST | Contratos simples e testáveis |
| 008 | Inativação de clientes | Preserva vínculos; sem exclusão física |
| 009 | Single-tenant | Reduz escopo; não oferece isolamento SaaS |

O MF-001 fixou Node 22.23.4 para o workspace. O Prisma 6.19.3 será introduzido junto à persistência. [Compatibilidade do Prisma ORM 6](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v6) · [Requisitos do Vite 7](https://vite.dev/blog/announcing-vite7).
