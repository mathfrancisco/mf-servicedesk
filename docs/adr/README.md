# Architecture Decision Records
Status: propostos, validados durante implementação.
| ADR | Decisão | Motivo / trade-off |
|---|---|---|
| 001 | Monolito modular | Menos serviços; escala conjunta |
| 002 | TypeScript full stack | Familiaridade e contratos compartilhados |
| 003 | MySQL + Prisma | Alinhamento ao material; versão a fixar |
| 004 | AWS | Guia educacional; confirmar restrições |
| 005 | Docker | Reprodutibilidade; exige host/registry |
| 006 | Frontend servido pelo Express | Mesma origem, um deploy; release conjunto |
| 007 | REST | Contratos simples e testáveis |
| 008 | Inativação de clientes | Preserva vínculos; sem exclusão física |
| 009 | Single-tenant | Reduz escopo; não oferece isolamento SaaS |
