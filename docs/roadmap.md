# Roadmap e governança
| Release | Cards | Resultado esperado |
|---|---|---|
| v0.1 | 001–004 | Workspace, banco, seed |
| v0.2 | 005–011 | Auth e clientes (011 P1) |
| v0.3 | 012–018 | Chamados e dashboard (015/018 P1) |
| v0.4 | 019–022 | Qualidade (022 P1) |
| v0.5 | 023–028 | Cloud/CI/CD |
| v1.0 | 029–032 | Evidências e entrega |

Infra 024 e ferramentas 019 podem iniciar em paralelo cedo. MF-022 depende de deploy. Estimativas anteriores 18h são otimistas e sujeitas a riscos, não prazo garantido. Prazo acadêmico 30/11/2026; priorizar P0 e evidências. Contingência: login e painel simples, cadastro/listagem clientes/chamados, transições e quatro contadores, testes críticos; documentar requisitos adiados, não alegar cumprimento integral. Não retirar cloud, segurança, CI/CD ou monitoramento sem orientação.

DoR: objetivo, spec, dependências, critérios verificáveis, escopo pequeno. DoD: requisitos e aceite, tipagem, testes, lint/typecheck, sem segredos, erros tratados, docs, Git, evidências quando aplicável.

Riscos: prazo (priorizar), limites sandbox (salvar código/evidências), custo (orçamento e cleanup), domínio (verificar DNS), rede RDS (testar cedo), deploy (imagem anterior e migrations compatíveis), expansão escopo (congelar P2). Empresa própria confirmada pelo estudante; comprovante/consentimento ainda pendentes. O aceite da fundação inicial está registrado no [MF-001](../backlog/cards/MF-001.md).
