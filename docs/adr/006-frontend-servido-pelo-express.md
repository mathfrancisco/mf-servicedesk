# ADR 006 — Frontend servido pelo Express

**Status:** Aceita. Implementada no código.

## Contexto
Front-end e API precisam compartilhar a mesma origem para que o cookie de sessão funcione com `SameSite=Strict` e para evitar CORS. Um único deploy simplifica a entrega e o rollback.

## Decisão
- `createApp` serve `apps/web/dist` com `express.static`.
- Requisições que não começam por `/api` e pedem HTML recebem `index.html` (fallback da SPA).
- Rotas desconhecidas sob `/api` retornam `404` em JSON. Elas nunca recebem o `index.html`.
- Em desenvolvimento, o Vite (porta 5173) encaminha `/api` para o Express. Ver a seção de desenvolvimento no README.

## Alternativas consideradas
- **Front-end em armazenamento estático com CDN e API em outro domínio:** exigiria CORS e cookies `SameSite=None`, mais fáceis de errar.

## Consequências
- Um único artefato de release.
- Na implantação planejada, o Nginx fica na frente, apenas para TLS e encaminhamento (ADR 014).

## Limitações
- O Express serve os arquivos estáticos diretamente. Em escala maior, seria mais eficiente servi-los por um proxy ou CDN.
