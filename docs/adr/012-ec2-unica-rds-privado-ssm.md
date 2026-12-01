# ADR 012 — Uma EC2, RDS privado e acesso administrativo pelo SSM

**Status:** Aceita. Não implantada na AWS.

## Contexto
A demonstração usa um único servidor e não promete alta disponibilidade (SPEC-09). O banco não pode ser acessível pela internet (SPEC-12, SEC-011). O acesso administrativo não deve deixar a porta 22 aberta ao mundo (SPEC-11).

## Decisão
- Uma instância EC2 pequena (`t3.micro` ou equivalente, conforme a SPEC-09) roda o Nginx e o contêiner da aplicação. Ela recebe HTTPS na porta 443.
- RDS MySQL 8.4 em instância única Single-AZ, sem acesso público (ADR 013).
- O security group do RDS aceita a porta 3306 apenas do security group da EC2.
- A porta 22 fica fechada. A administração usa o AWS Systems Manager Session Manager, com um perfil de instância SSM.
- A aplicação recebe os segredos por variáveis de ambiente, sem gravá-los no repositório.

## Alternativas consideradas
- **SSH aberto para o IP do administrador:** aumenta a superfície de ataque e exige gestão de chaves.
- **ALB com Auto Scaling:** é a evolução planejada. Exige aplicação sem estado local e limite de tentativas compartilhado entre instâncias. Ficou de fora por custo e complexidade.
- **ECS/Fargate ou Elastic Beanstalk:** não escolhidos. Um PaaS complementar só entra se a orientação do curso exigir (SPEC-09).

## Consequências
- Ponto único de falha: a manutenção ou a reinicialização da instância derruba o serviço.
- O banco não tem réplica nem failover.
- O acesso administrativo depende de a instância estar registrada no SSM.

## Limitações
- A escala demonstrável é vertical (de `t3.micro` para `t3.small`, se autorizada). A escala horizontal não foi demonstrada.
- Nenhum acesso real foi testado.
