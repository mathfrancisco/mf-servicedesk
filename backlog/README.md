# Backlog — 8 épicos / 32 cards

P0 essencial; P1 desejável. Consulte o status e as evidências em cada card e as specs antes de implementar.

| ID | Épico | Prioridade | Título | Dependências |
|---|---|---|---|---|
| [MF-001](cards/MF-001.md) | Foundation | P0 | Inicializar repositório e workspace | Nenhuma |
| [MF-002](cards/MF-002.md) | Foundation | P0 | Configurar ambiente local | MF-001 |
| [MF-003](cards/MF-003.md) | Foundation | P0 | Schema e migrations | MF-002 |
| [MF-004](cards/MF-004.md) | Foundation | P0 | Seed de demonstração | MF-003 |
| [MF-005](cards/MF-005.md) | Auth | P0 | Serviço de autenticação | MF-003 |
| [MF-006](cards/MF-006.md) | Auth | P0 | RBAC e middlewares | MF-005 |
| [MF-007](cards/MF-007.md) | Auth | P0 | Segurança e erros | MF-001 |
| [MF-008](cards/MF-008.md) | Auth | P0 | Interface de login | MF-005; MF-006 |
| [MF-009](cards/MF-009.md) | Clients | P0 | API de clientes | MF-003; MF-006 |
| [MF-010](cards/MF-010.md) | Clients | P0 | Interface de clientes | MF-009 |
| [MF-011](cards/MF-011.md) | Clients | P1 | Busca e paginação de clientes | MF-009; MF-010 |
| [MF-012](cards/MF-012.md) | Tickets | P0 | Cadastro e consulta de chamados | MF-009 |
| [MF-013](cards/MF-013.md) | Tickets | P0 | Máquina de estados | MF-012 |
| [MF-014](cards/MF-014.md) | Tickets | P0 | Interface de chamados | MF-012; MF-013 |
| [MF-015](cards/MF-015.md) | Tickets | P1 | Filtros e pesquisa de chamados | MF-012; MF-014 |
| [MF-016](cards/MF-016.md) | Dashboard | P0 | Serviço de indicadores | MF-013 |
| [MF-017](cards/MF-017.md) | Dashboard | P0 | Interface dashboard | MF-016 |
| [MF-018](cards/MF-018.md) | Dashboard | P1 | Padronizar layout e UX | MF-008; MF-010; MF-014; MF-017 |
| [MF-019](cards/MF-019.md) | Quality | P0 | Ferramentas de qualidade | MF-001 |
| [MF-020](cards/MF-020.md) | Quality | P0 | Testes unitários | MF-013; MF-016; MF-019 |
| [MF-021](cards/MF-021.md) | Quality | P0 | Testes de integração | MF-020 |
| [MF-022](cards/MF-022.md) | Quality | P1 | Interface e desempenho | MF-017; MF-025 |
| [MF-023](cards/MF-023.md) | Cloud | P0 | Containerizar aplicação | MF-017 |
| [MF-024](cards/MF-024.md) | Cloud | P0 | Provisionar AWS | Nenhuma |
| [MF-025](cards/MF-025.md) | Cloud | P0 | Deploy e HTTPS | MF-023; MF-024 |
| [MF-026](cards/MF-026.md) | Cloud | P0 | Pipeline CI | MF-019; MF-021 |
| [MF-027](cards/MF-027.md) | Cloud | P0 | Pipeline CD | MF-025; MF-026 |
| [MF-028](cards/MF-028.md) | Cloud | P0 | Monitoramento e escala | MF-025 |
| [MF-029](cards/MF-029.md) | Academic | P0 | Documentação e evidências | MF-025; MF-026; MF-027; MF-028 |
| [MF-030](cards/MF-030.md) | Academic | P0 | Pôster e relatório | MF-029 |
| [MF-031](cards/MF-031.md) | Academic | P0 | Vídeo de apresentação | MF-025; MF-026; MF-027; MF-028 |
| [MF-032](cards/MF-032.md) | Academic | P0 | Entrega acadêmica | MF-030; MF-031 |

Importação: scripts/publish-github.sh cria repositório privado e issues. Para repo existente, usar scripts/create-issues.sh owner/repo. Nenhuma issue é criada por este arquivo sozinho.
