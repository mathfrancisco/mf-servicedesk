# SPEC-05 — UI/UX
P0 fluxo principal; P1 refinamento.
| Rota | Conteúdo |
|---|---|
| /login | e-mail, senha, erro genérico |
| /dashboard | quatro contadores, taxa, média, distribuição e recentes |
| /clients | tabela, busca e formulário ADMIN; SUPPORT somente leitura |
| /tickets | tabela, filtros, novo chamado |
| /tickets/:id | detalhe, editar e ações de status válidas |

Design tokens: primary #0F172A, accent #2563EB, success #10B981, warning #F59E0B, danger #EF4444, secondary #64748B, background #F8FAFC, surface #FFFFFF; Inter com fallback. React/Vite + Tailwind + shadcn/ui. Estados loading/error/empty/success, labels, teclado, contraste, responsividade, mensagens de validação. Status em texto além de cor; ações inválidas ocultadas/desabilitadas. Confirmar inativação e reabertura; formulário não duplica envio. Rotas protegidas redirecionam ao login e sessão expirada é tratada. Same-origin API; em dev usar proxy do Vite.

Aceite: fluxo login → cliente → chamado → resolução → dashboard demonstrável em desktop e mobile; navegação por teclado e feedback claro; erros de API não apagam formulário sem motivo. Cards MF-008/010/014/017/018.
