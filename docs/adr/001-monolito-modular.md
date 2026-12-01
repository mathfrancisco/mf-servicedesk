# ADR 001 — Monolito modular com uma única imagem

**Status:** Aceita. Implementada no código; a imagem ainda não foi publicada.

## Contexto
O escopo do projeto é pequeno: autenticação, clientes, chamados e dashboard. O sistema precisa ser demonstrável com poucos recursos na AWS e com custo controlado, e a equipe é pequena. A SPEC-06 pede um monolito modular com uma imagem Docker.

## Decisão
Um único processo Node.js com Express atende a API em `/api` e serve o SPA React compilado. O código é dividido em módulos (`auth`, `clients`, `tickets`, `dashboard`, `health`) com camadas `routes → service → repository → Prisma`. O build gera um artefato de API (`apps/api/dist`) e um de frontend (`apps/web/dist`), servidos juntos.

## Alternativas consideradas
- **Microsserviços por módulo:** exigiriam serviços, contratos de rede e pipelines separados. O custo operacional não se justifica para este escopo, e a SPEC-06 proíbe a abordagem.
- **Frontend em hospedagem estática separada:** geraria dois deploys e exigiria CORS e cookies cross-site. Ver ADR 006.
- **Funções serverless:** aumentariam a complexidade de testes e de implantação sem benefício para o escopo.

## Consequências
- Um único artefato de release e um único rollback de aplicação.
- Regras que cruzam módulos (por exemplo, criar chamado verificando o cliente) ficam na mesma transação de banco. Ver ADR 003.
- Escala horizontal não é demonstrada. O escalonamento previsto é vertical.

## Limitações
- Não há escala independente por módulo.
- O limite de tentativas de login fica na memória de cada processo. Com mais de uma instância, o limite deixaria de ser global. Ver ADR 010.
