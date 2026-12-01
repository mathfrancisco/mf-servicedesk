# ADR 011 — CloudFormation para a infraestrutura

**Status:** Aceita. Não implantada: o template não foi executado em nenhuma conta AWS.

## Contexto
A infraestrutura precisa ser reproduzível, revisável antes de cada mudança e removível ao fim da demonstração. A conta é educacional e temporária. O template de fundação (`infra/cloudformation/mf-024-foundation.yaml`) já existe no repositório. O guia de uso está em `docs/infrastructure.md`.

## Decisão
Usar AWS CloudFormation. A fundação fica em uma única stack. Cada alteração é revisada em um change set antes de ser aplicada. Os comandos de validação e de change set estão no guia de infraestrutura.

## Alternativas consideradas
- **Terraform:** exige gerenciar o estado remoto e uma ferramenta a mais.
- **Criação manual pelo console:** difícil de reproduzir e de comprovar. Não deixa histórico versionado.
- **Scripts de CLI avulsos:** não oferecem reversão de stack nem controle de estado.

## Consequências
- Recurso nativo da AWS, sem arquivo de estado para manter.
- Change sets permitem revisar o que será criado, alterado ou removido.
- O template fica acoplado à AWS e tende a ser extenso.

## Limitações
- Nenhuma stack foi criada. A validação do template na AWS ainda não foi registrada como evidência.
- A remoção dos recursos ao fim da demonstração precisa ser conferida manualmente, incluindo recursos residuais que geram cobrança (SPEC-09).
