# ADR 004 — AWS como nuvem alvo

**Status:** Aceita. Não implantada: nenhum recurso foi criado na conta AWS.

## Contexto
O módulo de Computação em Nuvem exige infraestrutura real. O material do curso cobre AWS, GCP e Azure. A SPEC-09 define AWS em `us-east-1` como referência, com permissões e limites da conta ainda por confirmar. A conta é educacional e temporária.

## Decisão
Usar a AWS para:
- EC2 para a aplicação (ADR 012);
- RDS MySQL para o banco (ADR 013);
- CloudWatch para métricas e alarme inicial (SPEC-13);
- Elastic IP e DNS para o endereço público (ADR 014).

A região de referência é `us-east-1`, a confirmar.

## Alternativas consideradas
- **GCP ou Azure:** também cobertos pelo material do curso. A escolha segue o planejamento da SPEC-09.
- **VPS genérico ou máquina local:** não permite demonstrar serviços gerenciados de banco, rede privada e monitoramento.

## Consequências
- Há custo por hora de EC2 e RDS, além de armazenamento, IP, logs e tráfego.
- Os recursos precisam ser removidos ao fim da demonstração, com verificação de resíduos faturáveis (SPEC-09).
- A conta educacional pode ter sessões limitadas. Por isso o banco não deve ser a única fonte de dados.

## Limitações
- Nada foi criado na AWS. Nenhum resultado de nuvem está registrado.
- Permissões, região e limites da conta precisam ser confirmados antes da implantação.
