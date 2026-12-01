# ADR 013 — RDS MySQL 8.4 com Extended Support desativado

**Status:** Aceita. Não implantada na AWS.

## Contexto
A AWS informa que a versão principal 8.0 do RDS for MySQL chega ao fim do suporte padrão em 31 de julho de 2026 (ver [documentação de versões do RDS for MySQL](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/MySQL.Concepts.VersionMgmt.html)). O ambiente local usa MySQL 8.4 (`docker-compose.yml`). Manter o mesmo major nos dois ambientes reduz divergências.

## Decisão
- Usar RDS for MySQL 8.4 na nuvem.
- Manter o Extended Support desativado, para não aceitar cobrança de suporte estendido sem decisão explícita.

## Alternativas consideradas
- **RDS MySQL 8.0 com Extended Support:** geraria custo adicional e manteria uma versão fora do suporte padrão.
- **RDS MySQL 8.0 sem suporte estendido:** não é aceitável, porque a versão ficaria sem correções.

## Consequências
- Local e nuvem usam o mesmo major, o que facilita o diagnóstico de problemas de compatibilidade.
- A versão precisa ser revisada antes do fim do suporte do 8.4. As datas são publicadas pela AWS por versão menor.

## Limitações
- A compatibilidade de Prisma 6.19.3 e de `mysql2` 3.26.0 com o RDS 8.4 ainda não foi testada na AWS. O ambiente Docker local é a referência atual.
- Esta decisão não define a versão menor exata do RDS. Ela deve ser escolhida no momento da criação.
