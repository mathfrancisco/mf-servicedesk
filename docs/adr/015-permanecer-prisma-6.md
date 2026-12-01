# ADR 015 — Permanecer no Prisma 6.19.3 por enquanto

**Status:** Aceita de forma temporária. Revisar antes da entrega final.

## Contexto
Em 30/11/2026, o `npm audit` sobre o `package-lock.json` atual reportou 4 achados de severidade alta, todos na cadeia do pacote `prisma` (CLI, devDependency direta):
- `prisma` (6.13.0-dev.1 até 7.10.0): depende de `@prisma/config`;
- `@prisma/config`: depende de `deepmerge-ts` e `effect`;
- `deepmerge-ts` (<8.0.0): GHSA-ggr8-5vv4-36mx, esgotamento de pilha ao mesclar grafos recursivos (CWE-674);
- `effect` (<=3.22.0): GHSA-7589-6fvf-x4pw, ReDoS em `Schema.TemplateLiteral` (CWE-1333).

A correção indicada pelo próprio `npm audit` é atualizar o `prisma` para 7.10.1, que é uma mudança de versão principal.

## Decisão
Manter o Prisma 6.19.3, que é a versão definida no ADR 003, e registrar o achado como risco aceito temporariamente.

## Alternativas consideradas
- **Atualizar para o Prisma 7.10.1 agora:** exige revisar o schema, o cliente gerado, as migrações e os scripts. Essa mudança está fora do escopo deste card e não foi testada.
- **Ignorar o achado sem registro:** não é aceitável.

## Consequências
- O alerta continua no `npm audit`. Ele deve ser citado na entrega como risco conhecido.
- Os pacotes afetados fazem parte da CLI, não do cliente de execução. Ainda precisa ser verificado se a imagem de produção instala devDependencies. Se instalar, o risco se estende à imagem.

## Limitações e revisão
- Antes da entrega, reexecutar `npm audit` e decidir entre atualizar para a versão 7 ou aceitar formalmente o risco com registro.
- Este ADR não avalia se os achados são exploráveis no uso do projeto.
