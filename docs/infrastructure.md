# Infraestrutura AWS e deploy (MF-023, MF-024, MF-025, MF-027, MF-028)

Runbook da demonstração acadêmica: uma EC2 (Amazon Linux 2023, acesso só por SSM), um RDS MySQL 8.4 privado, Nginx com HTTPS (Let's Encrypt, subdomínio DuckDNS), imagens Docker vindas do GHCR. É um servidor único, sem alta disponibilidade.

Cada bloco de código diz onde roda: **[PowerShell/Windows]**, **[CloudShell]** (bash, console AWS) ou **[Servidor]** (bash, como root, em uma sessão SSM).

## 0. O que foi testado e o que não foi

A criação da stack de fundação (`mf-024-foundation.yaml`) foi iniciada em 2026-11-30, e o console da AWS mostrou **`CREATE_COMPLETE`** no mesmo dia. O deploy da aplicação, a conexão com o RDS, o certificado e as demais evidências (como o e-mail do SNS recebido) ainda estão pendentes. Essas evidências só existirão depois que você executar os passos e registrá-las (seção 10). Todo o restante do que está descrito abaixo foi apenas escrito e testado localmente, como indica a tabela. O workflow de CD (seção 16) **nunca foi executado** e a stack OIDC (`mf-027-github-oidc.yaml`) **não existe e não está aprovada**.

| Item | Estado |
| --- | --- |
| Imagens `runtime` e `migrate` (build, usuário não-root, health check, SIGTERM em ~0,5 s, `/api/health` e `/api/ready` 200, `/` serve o React, rota `/api` desconhecida devolve 404 JSON) | Testado localmente (Docker, Node 22.23.4) |
| Prisma CLI ausente da imagem `runtime`; consulta Prisma real (escrita com o usuário da aplicação) | Testado localmente |
| TLS do banco com `sslaccept=strict&sslcert=<bundle>` (schema engine, query engine, mysql2 de `/ready`), bundle com a CA de teste em último lugar, CA errada e hostname divergente | Testado localmente contra MySQL 8.4 com `require_secure_transport=ON` e CA própria |
| `provision.sh` (instalação dos pacotes no Amazon Linux 2023, CA do RDS validada, Nginx HTTP-only) | Testado em contêiner `amazonlinux:2023` (sem systemd real; `systemctl` simulado; criação do swap **não** testada, pois o contêiner herda o swap do host) |
| `db-setup.sh` (usuários, grants, arquivos 0600, restauração do SSM) | Testado em contêiner AL2023 contra MySQL 8.4 com TLS; o comando `aws` foi **simulado** por um stub |
| `deploy.sh` (validações, lock, falha de pull, falha de migration, deploy, rollback automático) | Testado em contêiner AL2023 com o Docker local; `docker pull` real só foi exercitado no caminho de falha (nenhum registry foi usado) |
| `seed-demo.sh` | Testado local (confirmação, recusa com usuários existentes, senhas e hashes ausentes da saída) |
| `issue-cert.sh` | Testado só até o `certbot`: validações de DNS/IMDS com stubs, staging/produção, units systemd verificadas com `systemd-analyze`. **Nenhum certificado real foi emitido** |
| Nginx (`nginx -t` nos dois modos com o Nginx 1.30.7 do AL2023; redirect, 413, TLS 1.1 recusado, HSTS uma única vez, proxy para o app) | Testado local com certificado descartável |
| 503 em `/api/ready` com banco inacessível | Testado local (seção 9) |
| Template CloudFormation | Apenas `cfn-lint` (sem erros). **Não** validado pela AWS |
| `shellcheck` e `bash -n` em todos os scripts | Limpos |

## 1. Pré-requisitos e limites do plano Free

- Conta AWS no plano Free com US$ 100 em créditos, região **us-east-1**. Não presuma o "free tier de 12 meses" antigo: confira saldo, validade dos créditos e limites em *Billing and Cost Management*. Créditos não aparecem no orçamento deste template de propósito (ver seção 3).
- O plano Free não permite `db.t3.small`; por isso o template só aceita `db.t3.micro` para o RDS. A EC2 pode ir de `t3.micro` para `t3.small` somente se autorizado (seção 14).
- Um subdomínio DuckDNS que você controla (o hostname não tem valor padrão em lugar nenhum). Você aponta o IP manualmente no site do DuckDNS; nenhum token do DuckDNS é usado.
- Um e-mail para os alertas (parâmetro `AlertEmail`, escondido com `NoEcho`).
- As imagens são construídas e publicadas pelo workflow de CD (seção 16, nunca executado até agora): `ghcr.io/mathfrancisco/mf-servicedesk:<SHA completo>` (runtime) e `...:<SHA completo>-migrate`. O servidor **só baixa** imagens (build em 1 GB de RAM não é confiável) e nunca usa `latest`.
- **Pacote GHCR público.** Um pacote novo pode nascer privado mesmo com o repositório público. Antes do primeiro deploy, o dono deve conferir que as imagens não contêm segredos (testado: nenhum `.env`, chave ou segredo nas imagens locais; `.dockerignore` exclui `.env*`, `.git`, `node_modules`, `dist`, `coverage`) e então abrir *Package settings → Change visibility → Public* no GitHub. **Nenhuma credencial de registry é colocada no servidor.**
- Quem cria a stack precisa de permissão para EC2, VPC, RDS, IAM (roles sem nome), Secrets Manager, SNS, CloudWatch e Budgets.

## 2. Custos (us-east-1, sob demanda)

Fonte: AWS Price List API oficial, arquivos `index.csv` regionais baixados em 2026-12-01 (UTC): `https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/<Serviço>/current/us-east-1/index.csv` para `AmazonEC2` (publicado 2026-11-24), `AmazonVPC` (2026-11-30), `AmazonRDS` (2026-11-27), `AWSSecretsManager`, `AmazonCloudWatch`, `AmazonSNS`, `AWSDataTransfer`; e `https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSBudgets/current/index.csv`. Itens mensais foram proporcionalizados por horas/730. Valores em US$.

| Recurso | Preço unitário | 24 h | 7 dias (168 h) | 730 h |
| --- | --- | --- | --- | --- |
| EC2 `t3.micro` Linux | 0,0104 / h | 0,2496 | 1,7472 | 7,592 |
| EBS gp3 10 GiB | 0,08 / GB-mês | 0,0263 | 0,1841 | 0,80 |
| IPv4 público (Elastic IP, em uso ou ocioso) | 0,005 / h | 0,12 | 0,84 | 3,65 |
| RDS `db.t3.micro` MySQL Single-AZ | 0,017 / h | 0,408 | 2,856 | 12,41 |
| RDS armazenamento gp3 20 GiB | 0,115 / GB-mês | 0,0756 | 0,5293 | 2,30 |
| Secrets Manager (1 segredo) | 0,40 / segredo-mês (+0,000005 / chamada de API) | 0,0132 | 0,0921 | 0,40 |
| Alarme CloudWatch padrão (1) | 0,10 / alarme-mês | 0,0033 | 0,0230 | 0,10 |
| SNS e-mail | 1.000 entregas grátis, depois 0,00002 cada | 0 | 0 | 0 |
| AWS Budgets (1 orçamento, sem ações) | 0,00 | 0 | 0 | 0 |
| Backups e snapshots do RDS | 0,095 / GB-mês (a franquia gratuita de backup não consta no arquivo: **não confirmado**) | não confirmado | não confirmado | não confirmado |
| Transferência de dados para a internet | 0,09 / GB na primeira faixa (0 a 10 TB); franquia mensal gratuita: **não confirmado** | não confirmado | não confirmado | não confirmado |
| Parameter Store (2 parâmetros padrão) e Session Manager | **não confirmado** (não consultados no arquivo de preços) | não confirmado | não confirmado | não confirmado |
| **Total parcial (apenas itens confirmados)** | | **0,896** | **6,272** | **27,25** |

O total é **parcial**: faltam backups/snapshots, transferência de saída e SSM. Com créditos, a conta pode não gerar cobrança, mas o consumo existe.

Riscos de custo:

- Instâncias RDS `t3` rodam em modo *unlimited* e isso **não pode ser desligado**; créditos de CPU excedentes custam US$ 0,075 por vCPU-hora (preço confirmado em `CPUCredits:db.t3`). A EC2 foi configurada com `CPUCredits: standard` no template, que não gera esse custo.
- IPv4 público cobra mesmo ocioso. Liberar o Elastic IP faz parte do teardown (seção 15).
- O snapshot final do RDS (DeletionPolicy `Snapshot`) continua cobrando até ser apagado. Tamanho máximo 20 GB, no máximo US$ 1,90 / mês se o preço acima valer.
- O orçamento padrão (US$ 20 / mês) é **menor** que o total de 730 h (US$ 27,25). Passe `MonthlyBudgetUsd` maior ou os alertas de 50 % e 80 % vão disparar no meio do mês.

## 3. Criar e revisar a stack (CloudFormation)

A criação usa somente CloudFormation, no CloudShell ou no console. Não há Terraform.

1. Abra o AWS CloudShell em us-east-1 e use *Actions → Upload file* para enviar `infra/cloudformation/mf-024-foundation.yaml` (ou use o console: *CloudFormation → Create stack → Upload a template file*, que também permite revisar o change set antes de executar).
2. Crie o change set. **[CloudShell]**

```bash
export AWS_REGION=us-east-1
aws cloudformation create-change-set \
  --stack-name mf-servicedesk --change-set-name initial --change-set-type CREATE \
  --template-body file://mf-024-foundation.yaml \
  --parameters ParameterKey=AlertEmail,ParameterValue='<seu-email>' ParameterKey=MonthlyBudgetUsd,ParameterValue=30 \
  --capabilities CAPABILITY_IAM
aws cloudformation wait change-set-create-complete --stack-name mf-servicedesk --change-set-name initial
```

3. **Revise antes de executar.** O esperado é só criação (`Add`), 28 recursos: VPC, internet gateway, rota, 4 sub-redes, 2 associações, 2 security groups e 3 regras de entrada, role + instance profile, 1 segredo, subnet group, parameter group (`mysql8.4`), RDS, EC2, Elastic IP, tópico SNS, alarme e orçamento. Nada de NAT Gateway, ALB ou IP público no banco. **[CloudShell]**

```bash
aws cloudformation describe-change-set --stack-name mf-servicedesk --change-set-name initial \
  --query 'Changes[].ResourceChange.[Action,LogicalResourceId,ResourceType]' --output table
```

4. Execute e aguarde (o RDS leva vários minutos). **[CloudShell]**

```bash
aws cloudformation execute-change-set --stack-name mf-servicedesk --change-set-name initial
aws cloudformation wait stack-create-complete --stack-name mf-servicedesk
aws cloudformation describe-stacks --stack-name mf-servicedesk --query 'Stacks[0].Outputs' --output table
```

Anote `ApplicationInstanceId`, `ApplicationPublicIp` (o Elastic IP), `DatabaseEndpointAddress`, `DatabaseCredentialsSecretArn`. Se a criação falhar, leia *Events* no console, corrija e recrie; uma stack em `ROLLBACK_COMPLETE` precisa ser apagada antes de criar de novo.

O que o template cria e configura (cada item abaixo, exceto o que a própria AWS validar, só foi checado com `cfn-lint`):

- **Rede e segurança:** internet só nas portas 80/443 da EC2; MySQL 3306 só do security group da EC2; sem porta 22. O security group do banco tinha `SecurityGroupEgress: []`, que pode deixar a regra padrão "permitir tudo" ativa; foi substituído por uma regra-substituta (`255.255.255.255/32`, ICMP 252/86, a mesma que o AWS CDK usa) que não casa com tráfego real. **Não validado na AWS.**
- **RDS:** MySQL 8.4, `db.t3.micro`, gp3 20 GiB criptografado, 1 dia de backup, Extended Support desativado, `PubliclyAccessible=false`, parameter group `mysql8.4` com `require_secure_transport=1`.
- **EC2:** `t3.micro`, AL2023 x86_64, IMDSv2 obrigatório, EBS 10 GiB criptografado, `CPUCredits: standard`, Elastic IP associado (depende da conclusão do anexo do internet gateway).
- **IAM:** a role da instância tem `AmazonSSMManagedInstanceCore`, `secretsmanager:GetSecretValue` somente no ARN exato do segredo do master e `ssm:GetParameter`/`ssm:PutParameter` somente nos dois parâmetros `/<ProjectName>/app-env` e `/<ProjectName>/migrate-env`. O `PutParameter` existe porque o CloudFormation não cria `SecureString`: o `db-setup.sh` cria esses parâmetros na primeira execução (camada padrão, gratuita no preço padrão da AWS, chave padrão `aws/ssm`). Nenhum valor secreto vai ao template, a parâmetros, saídas ou user data.
- **Alertas:** tópico SNS com assinatura de e-mail e alarme de CPU da EC2 > 70 % por 3 períodos de 5 minutos (monitoramento básico, sem monitoramento detalhado pago).
- **Orçamento:** mensal, em USD, contando o uso **antes dos créditos** (`IncludeCredit: false`), com alertas por e-mail em 50 % e 80 % do gasto real e 100 % do previsto. O orçamento **só avisa; não impede nem interrompe gastos.** Alertas de previsão precisam de algum histórico de uso para funcionar.

## 4. Confirmar o e-mail do SNS

O alarme só consegue avisar depois que a assinatura for confirmada. Abra o e-mail "AWS Notification - Subscription Confirmation" e clique em *Confirm subscription* (se não chegar, veja o spam). Confirme: **[CloudShell]**

```bash
aws sns list-subscriptions-by-topic --topic-arn "$(aws cloudformation describe-stacks --stack-name mf-servicedesk --query "Stacks[0].Outputs[?OutputKey=='AlertTopicArn'].OutputValue" --output text)" \
  --query 'Subscriptions[].SubscriptionArn'
```

`PendingConfirmation` significa que ainda falta confirmar. Os alertas do orçamento chegam direto por e-mail e não dependem dessa confirmação.

## 5. DuckDNS

No site do DuckDNS, defina o IP do seu subdomínio como o valor de `ApplicationPublicIp` (o Elastic IP). Não há automação e nenhum token é usado. Remova qualquer registro IPv6 do subdomínio (o servidor só atende IPv4; o `issue-cert.sh` recusa se houver AAAA). O hostname é sempre um parâmetro dos scripts; nada é inventado por padrão.

## 6. Acesso por SSM e obtenção dos scripts

Acesse a instância pelo console: *EC2 → Instances → (a instância) → Connect → Session Manager*. Não há SSH. Se o botão estiver desabilitado, espere alguns minutos pelo registro da instância no SSM. **[Servidor]**

```bash
sudo -i
dnf install -y git
git clone https://github.com/mathfrancisco/mf-servicedesk.git /opt/mf-servicedesk
cd /opt/mf-servicedesk
git checkout --detach <SHA-completo-aprovado>
git rev-parse HEAD            # confira que é o SHA que você revisou
less infra/server/provision.sh infra/server/lib.sh   # revise antes de executar (repita para os outros scripts)
```

O repositório é público: busque um SHA específico, revise e só então execute. **Não use `curl | bash`.** Os scripts rodam como `bash infra/server/<script>.sh` (não dependem do bit executável). Nenhum script usa `set -x`, nenhum recebe senha por argumento e os arquivos secretos são criados com `umask 077`.

## 7. Provisionar o servidor

**[Servidor]** (substitua pelo seu subdomínio)

```bash
cd /opt/mf-servicedesk
bash infra/server/provision.sh meu-app.duckdns.org
```

Instala `docker`, `nginx`, `certbot` (pacote 2.6.0 do repositório padrão do AL2023, **não** precisa de venv), `jq`, cliente MySQL (`mariadb1011-client-utils`), cria 1 GiB de swap (o servidor tem 1 GB de RAM), limita logs do Docker (10 MB × 3), baixa o bundle de CA do RDS por HTTPS e o valida como PEM (se não for PEM válido, nada é instalado), e deixa o Nginx só em HTTP atendendo `/.well-known/acme-challenge/` (todo o resto devolve 404 até existir certificado). Pode ser executado de novo sem problemas.

## 8. Banco de dados, deploy, certificado, seed (nesta ordem)

O `APP_ORIGIN` da aplicação precisa ser exatamente `https://<hostname>` (sem barra final); por isso o hostname entra já no passo do banco.

### 8.1 Usuários do banco e configuração

**[Servidor]** com os valores das saídas da stack:

```bash
cd /opt/mf-servicedesk
bash infra/server/db-setup.sh \
  --db-host <DatabaseEndpointAddress> \
  --db-name servicedesk \
  --master-secret-arn <DatabaseCredentialsSecretArn> \
  --app-origin https://meu-app.duckdns.org
```

- Lê o usuário master do Secrets Manager (o master só é usado aqui), conecta com TLS **verificado** (CA e hostname) e cria:
  - `mf_app`: apenas `SELECT, INSERT, UPDATE` no banco da aplicação, `REQUIRE SSL`. Não há `DELETE` (não há exclusão física).
  - `mf_migrate`: `SELECT, INSERT, UPDATE, CREATE, ALTER, DROP, INDEX, REFERENCES` no banco, `REQUIRE SSL`. É o mínimo que o `prisma migrate deploy` precisou nos testes (a migration inicial foi aplicada com esse usuário).
- Gera as senhas no servidor (`openssl rand`), codifica a URL corretamente e grava `/etc/mf-servicedesk/app.env` e `migrate.env` (modo 0600, root). As senhas nunca são exibidas nem passam por argumentos. Repetir o script reaproveita as senhas existentes; `--rotate` gera novas.
- Guarda uma cópia nos parâmetros SecureString `/mf-servicedesk/app-env` e `/mf-servicedesk/migrate-env` do SSM (para recriar a instância); se o arquivo local sumir e o parâmetro existir, ele é restaurado.
- `DATABASE_URL` usa a forma comprovada: `mysql://usuario:senha@host:3306/banco?sslaccept=strict&sslcert=/etc/ssl/rds/rds-us-east-1-bundle.pem`.

**TLS do banco, o que foi provado.** A forma `sslaccept=strict&sslcert=<bundle>` funciona no schema engine (migrate) e no query engine (consultas Prisma) mesmo com a CA de teste como **último** certificado do bundle (ou seja, o Prisma carrega todos os certificados, não só o primeiro) e no pool mysql2 usado por `/api/ready`. Em modo `strict`, o Prisma **verifica a cadeia e também o hostname**: CA errada falhou (`self-signed certificate in certificate chain`) e hostname divergente falhou (`hostname mismatch`), tanto no Prisma quanto no `/api/ready` (503). Sem `sslcert` e sem CA no sistema, falha. Os certificados nunca foram enfraquecidos. Nos testes a CA era própria; com o RDS real vale o bundle da AWS, **não testado na AWS**.

### 8.2 Deploy

Pré-condição: o pacote GHCR é público e as imagens do SHA existem. **[Servidor]**

```bash
cd /opt/mf-servicedesk
bash infra/server/deploy.sh ghcr.io/mathfrancisco/mf-servicedesk <SHA-completo-de-40-caracteres>
```

O script valida o repositório e o SHA (40 hexadecimais), usa um lock (dois deploys não se sobrepõem), baixa as duas imagens, roda as migrations com `mf_migrate` (a aplicação usa `mf_app`; as credenciais não são compartilhadas), registra a versão anterior, troca o contêiner (`127.0.0.1:3000`, `--restart unless-stopped`, logs limitados, sistema de arquivos somente leitura, sem capabilities) e espera `/api/health` e `/api/ready`. Se a verificação falhar, volta a imagem anterior; se isso também falhar, avisa com `CRITICO` e sai com erro 2.

- **Há uma interrupção curta** (segundos) a cada deploy: é um servidor só, sem balanceador.
- Se o pull ou as migrations falharem, a versão em execução continua no ar (testado).
- **Reverter a imagem não reverte o schema.** Migrations devem ser compatíveis com a versão anterior (expandir antes de contrair); uma migration destrutiva exige revisão antes do deploy.
- A versão implantada fica em `/var/lib/mf-servicedesk/deployed.env`.

### 8.3 Certificado e HTTPS

Primeiro um teste no ambiente de staging do Let's Encrypt (sem estourar limites; o certificado não é confiável nos navegadores). **[Servidor]**

```bash
bash infra/server/issue-cert.sh meu-app.duckdns.org --accept-le-terms --staging --email <seu-email>
bash infra/server/issue-cert.sh meu-app.duckdns.org --accept-le-terms --email <seu-email>   # definitivo
```

`--accept-le-terms` registra que você aceita os termos do Let's Encrypt (https://letsencrypt.org/repository/); sem `--email` o script registra a conta sem e-mail (`--register-unsafely-without-email`). O script confere (IMDSv2) que o hostname resolve para o IPv4 público **desta** instância e não tem AAAA; emite por HTTP-01 (webroot), troca o Nginx para HTTPS (TLS 1.2/1.3, redireciona HTTP para HTTPS, mantém o caminho ACME, define `Host`, `X-Forwarded-For` (sobrescrito), `X-Forwarded-Proto`, corpo máximo de 110 kB, sem segundo HSTS: o Helmet já o envia) e ativa a renovação por timer systemd (`mf-certbot-renew.timer`, duas vezes por dia, com recarga do Nginx). A emissão real **não foi testada**. Depois do certificado de teste, rodar de novo sem `--staging` o substitui; o inverso é recusado.

Teste a renovação: `certbot renew --dry-run` e `systemctl list-timers mf-certbot-renew.timer`.

### 8.4 Seed de demonstração (uma vez)

Somente para a demonstração acadêmica, com **dados fictícios**. O seed recusa `NODE_ENV=production`, então roda a partir da imagem `migrate` com `NODE_ENV=demo`. **[Servidor]**

```bash
bash infra/server/seed-demo.sh
```

Pede a confirmação `SEMEAR-DEMO`, os e-mails e as senhas (admin e suporte) por prompts ocultos (nunca por argumento). Usa as credenciais da **aplicação** (`mf_app`: o seed só faz SELECT/INSERT/UPDATE) com TLS verificado. A saída passa por um filtro que remove as senhas e hashes bcrypt. O script **recusa** rodar se já existir qualquer usuário (reexecutar redefiniria senhas e duplicaria chamados editados).

Seed parcial: se o seed falhar no meio, `users` já pode ter linhas e o script recusará novas tentativas. Como é só dado de demonstração, limpe com o usuário master (leia a senha do segredo; nada de `DELETE` para `mf_app`): `DELETE FROM tickets; DELETE FROM clients; DELETE FROM users;` e rode de novo.

## 9. Verificações (MF-025 e MF-028)

**[Servidor]**

```bash
curl -sS https://meu-app.duckdns.org/api/health   # {"status":"ok",...}
curl -sS https://meu-app.duckdns.org/api/ready    # {"status":"ready","database":"connected"}
curl -sSI http://meu-app.duckdns.org/ | head -3   # 301 para https
docker ps --format '{{.Names}} {{.Status}}'       # (healthy)
docker exec mf-servicedesk id                     # uid=1000(node), não root
```

No navegador: abra `https://meu-app.duckdns.org`, faça login e crie/edite um chamado; recarregue a página e reinicie o contêiner (`docker restart mf-servicedesk`) para provar persistência.

**Teste do 503 em `/api/ready` sem parar o RDS.** Suba um segundo contêiner, temporário, apontando para um banco inacessível, em outra porta local. **[Servidor]**

```bash
IMG="$(docker inspect --format '{{.Config.Image}}' mf-servicedesk)"
docker run -d --rm --name mf-servicedesk-readycheck -p 127.0.0.1:3001:3000 \
  -e 'DATABASE_URL=mysql://u:p@127.0.0.1:3306/servicedesk?sslaccept=strict&sslcert=/etc/ssl/rds/rds-us-east-1-bundle.pem' \
  -e JWT_SECRET="$(openssl rand -hex 32)" -e APP_ORIGIN=https://meu-app.duckdns.org "$IMG"
sleep 5
curl -s -o /dev/null -w 'health=%{http_code}\n' http://127.0.0.1:3001/api/health   # 200
curl -s -w '\nready=%{http_code}\n' http://127.0.0.1:3001/api/ready                 # 503
docker rm -f mf-servicedesk-readycheck
```

(`127.0.0.1:3306` dentro do contêiner não tem nada escutando.) Testado localmente: health 200 e ready 503 com corpo genérico (`not_ready`/`unavailable`), sem detalhes. No mesmo ambiente local, `/api/ready` também deu 503 com CA errada e com hostname divergente.

**Logs.** A aplicação escreve JSON no stdout (`level`, `requestId`, `method`, `path`, `statusCode`, `durationMs`). **Limitação registrada:** os logs **não** são enviados ao CloudWatch (custo e permissões extras). Leia por SSM: `docker logs --tail 100 mf-servicedesk` e correlacione pelo `requestId`.

**Métricas e alarme (SPEC-13).** No console: *CloudWatch → Metrics → EC2 → Per-Instance* (`CPUUtilization`, `NetworkIn/Out`) e *RDS → DatabaseConnections*; *Alarms* mostra o alarme de CPU > 70 % (3 períodos de 5 minutos). Memória e disco **não** são medidos (exigem agente e permissões extras: limitação). Baseline e latência: meça com carga controlada e registre; não invente uptime.

Para ver o alarme disparar (opcional, gera CPU por alguns minutos): `timeout 1200 sh -c 'for i in 1 2; do (while :; do :; done) & done; wait'` na instância e acompanhe em *Alarms*. **[Servidor]**

## 10. Evidências redigidas

Registre horário, comando e resultado, **sem** IDs de conta, ARNs completos, endpoints, IPs, nomes de segredo, senhas, tokens ou e-mails. Exemplos: **[CloudShell]**

```bash
aws rds describe-db-instances --db-instance-identifier mf-servicedesk-mysql \
  --query 'DBInstances[0].[PubliclyAccessible,StorageEncrypted,MultiAZ,EngineVersion,DBInstanceClass]' --output text
aws ec2 describe-security-groups --group-ids <DatabaseSecurityGroupId> \
  --query 'SecurityGroups[0].IpPermissions[].[FromPort,UserIdGroupPairs[].GroupId]' --output text | sed -E 's/sg-[0-9a-f]+/sg-<redigido>/g'
aws rds describe-db-parameters --db-parameter-group-name <nome> --query "Parameters[?ParameterName=='require_secure_transport'].ParameterValue" --output text
```

Ao colar saídas em documentos: `| sed -E 's/[0-9]{12}/<CONTA>/g; s/([0-9]{1,3}\.){3}[0-9]{1,3}/<IP>/g'`.

## 11. Rollback

**[Servidor]** Veja `PREVIOUS_SHA` em `/var/lib/mf-servicedesk/deployed.env` e reimplante-o:

```bash
cat /var/lib/mf-servicedesk/deployed.env
bash infra/server/deploy.sh ghcr.io/mathfrancisco/mf-servicedesk <PREVIOUS_SHA>
```

O `deploy.sh` mantém no disco só a versão atual e a anterior; mais antigas precisam ser baixadas de novo (o pacote precisa continuar público). **O rollback de imagem não desfaz migrations.** Se uma migration quebrou a versão antiga, a saída é uma correção para frente ou a restauração do banco (seção 12).

## 12. Backup e restauração (SPEC-07)

- O RDS tem backup automático com retenção de **1 dia** (janela curta, escolha de custo). Para uma demonstração, crie também um snapshot manual antes de mudanças arriscadas. **[CloudShell]**

```bash
aws rds create-db-snapshot --db-instance-identifier mf-servicedesk-mysql --db-snapshot-identifier mf-servicedesk-manual-$(date -u +%Y%m%d%H%M)
aws rds wait db-snapshot-available --db-snapshot-identifier <id-do-snapshot>
```

- Restaurar um snapshot cria **outra** instância (novo endpoint), não sobrescreve a atual: **[CloudShell]**

```bash
aws rds restore-db-instance-from-db-snapshot --db-instance-identifier mf-servicedesk-restored \
  --db-snapshot-identifier <id-do-snapshot> --db-instance-class db.t3.micro --no-publicly-accessible \
  --db-subnet-group-name <DbSubnetGroup da stack> --vpc-security-group-ids <DatabaseSecurityGroupId> \
  --db-parameter-group-name <parameter group da stack>
```

  Depois aponte `--db-host` do `db-setup.sh` (com `--rotate` se necessário) para o novo endpoint e faça um novo deploy. Instâncias restauradas geram custo extra até serem removidas. Mantenha o snapshot **e** a instância nova até conferir os dados.
- Cópia lógica (opcional, testada apenas na sintaxe): com o usuário `mf_app` (só leitura basta), a partir do servidor, usando um arquivo de opções temporário em `/dev/shm`:

```bash
umask 077
. /opt/mf-servicedesk/infra/server/lib.sh
parse_database_url "$(env_get /etc/mf-servicedesk/app.env DATABASE_URL)"
cnf="$(mysql_cnf "$DB_USER" "$DB_PASS" "$DB_HOST" "$DB_PORT")"
mysqldump --defaults-extra-file="$cnf" --ssl-ca="$CA_FILE" --ssl-verify-server-cert \
  --single-transaction --no-tablespaces "$DB_NAME" > /root/servicedesk-$(date -u +%Y%m%d).sql
rm -f "$cnf"; chmod 600 /root/servicedesk-*.sql
```

  O arquivo contém dados e hashes: não o copie para fora do servidor sem necessidade e apague-o depois. A restauração lógica em um banco vazio deve usar o usuário de migration (precisa de `CREATE`/`DROP`), nunca o da aplicação.

## 13. Pontos de atenção do template e de segurança

- Região única (us-east-1), duas AZs só para o *subnet group*; o RDS é Single-AZ. Sem HA prometida.
- A EC2 está em sub-rede pública porque não há NAT Gateway; só 80/443 estão abertos. O RDS fica em sub-redes sem rota para a internet.
- O nome `${ProjectName}-mysql` do RDS é fixo; uma segunda stack com o mesmo `ProjectName` na mesma conta/região conflita.
- Trocar o `AmiId` (parâmetro que aponta para o AMI "mais recente" do AL2023) numa atualização pode **substituir** a instância; revise o change set. Substituir a instância exige repetir as seções 6 a 8 (a configuração volta do SSM com o `db-setup.sh`).

## 14. Escala vertical (somente se autorizada)

SPEC-09 permite subir a EC2 de `t3.micro` para `t3.small` apenas com autorização, medindo antes e depois e registrando a interrupção. Não escale o RDS (o plano Free não permite `db.t3.small`). Passos: registrar CPU/latência de referência; criar um change set com `InstanceType=t3.small` (a EC2 é **parada e iniciada** pelo CloudFormation, o Elastic IP é mantido); medir de novo. **[CloudShell]**

```bash
aws cloudformation create-change-set --stack-name mf-servicedesk --change-set-name resize --change-set-type UPDATE \
  --use-previous-template --parameters ParameterKey=InstanceType,ParameterValue=t3.small \
  ParameterKey=AlertEmail,UsePreviousValue=true ParameterKey=MonthlyBudgetUsd,UsePreviousValue=true \
  --capabilities CAPABILITY_IAM
```

Confira no change set que a ação é `Modify` com `Replacement=False` para a instância antes de executar. Custo: `t3.small` Linux custa US$ 0,0208 / h (confirmado no mesmo arquivo de preços), o dobro do `t3.micro`. **Não executado.**

## 15. Teardown completo (para de cobrar)

Faça o inventário **antes** e **depois**. O RDS gera um snapshot final (`DeletionPolicy: Snapshot`) que continua cobrando; apague-o quando não precisar mais. **[CloudShell]**

```bash
# 1. (opcional) snapshot manual extra antes de apagar
# 2. apagar a stack: EC2, EBS, RDS (gera snapshot final), VPC, SNS, alarme, orçamento, segredo
aws cloudformation delete-stack --stack-name mf-servicedesk
aws cloudformation wait stack-delete-complete --stack-name mf-servicedesk

# 3. snapshots do RDS (final e manuais): liste e apague quando autorizado
aws rds describe-db-snapshots --query 'DBSnapshots[].[DBSnapshotIdentifier,SnapshotType,AllocatedStorage]' --output table
aws rds delete-db-snapshot --db-snapshot-identifier <id>

# 4. backups automáticos retidos (só existem se mantidos explicitamente)
aws rds describe-db-instance-automated-backups --query 'DBInstanceAutomatedBackups[].DBInstanceIdentifier'

# 5. parâmetros SecureString criados pelo db-setup.sh (NÃO fazem parte da stack)
aws ssm delete-parameters --names /mf-servicedesk/app-env /mf-servicedesk/migrate-env

# 6. segredo do master: a stack o remove, mas o Secrets Manager mantém uma janela de recuperação.
#    Para eliminá-lo de vez (irreversível), depois que a stack foi apagada:
aws secretsmanager list-secrets --include-planned-deletion --query 'SecretList[].[Name,DeletedDate]' --output table
aws secretsmanager delete-secret --secret-id <nome-ou-arn> --force-delete-without-recovery

# 7. conferir resíduos que ainda cobram
aws ec2 describe-addresses --query 'Addresses[].[PublicIp,AllocationId,AssociationId]' --output table   # Elastic IPs
aws ec2 release-address --allocation-id <eipalloc-...>   # somente se sobrou um do projeto
aws ec2 describe-volumes --query 'Volumes[].[VolumeId,State,Size]' --output table
aws cloudformation list-stacks --stack-status-filter DELETE_FAILED ROLLBACK_COMPLETE CREATE_FAILED --query 'StackSummaries[].StackName'
aws cloudwatch describe-alarms --query 'MetricAlarms[].AlarmName'
aws budgets describe-budgets --account-id <id-da-conta> --query 'Budgets[].BudgetName'
```

Liberar o Elastic IP faz parte do teardown: IPv4 público cobra por hora mesmo ocioso (US$ 0,005 / h). Fora da AWS: apague o registro no DuckDNS e, se quiser, o pacote GHCR (GitHub → Packages). Se a stack travar em `DELETE_FAILED`, leia *Events*, resolva a dependência e apague de novo. Confirme no *Billing → Bills* depois de 24 h que nada novo está sendo cobrado.

## 16. CD: publicar no GHCR e implantar (MF-027)

**Estado: o workflow `.github/workflows/deploy.yml` nunca foi executado e a stack `infra/cloudformation/mf-027-github-oidc.yaml` não existe e não está aprovada.** Tudo abaixo é preparação para você revisar. Nenhuma etapa de publicação ou de deploy descrita nesta seção foi executada no GitHub ou na AWS.

### 16.1 O que o workflow faz

Dispara só em `push` para `main` e em `workflow_dispatch` (e cada job confere `refs/heads/main`); nunca em pull request, `pull_request_target` ou `workflow_run`.

1. `ci`: chama `ci.yml`. Se algum teste falhar, nada é publicado.
2. `publish` (único job com `packages: write`): confere se as tags do SHA já existem no GHCR. Duas existem: não reconstrói nem sobrescreve nada. Só uma existe: **falha** com mensagem (apague a tag isolada em GitHub > Packages e rode de novo). Nenhuma existe (inclusive pacote novo): constrói `runtime` e `migrate` (linux/amd64, a partir do SHA exato, sem `latest`), **verifica as duas** (usuário não-root, sem Prisma CLI na `runtime`, Prisma presente na `migrate`, nenhum `.env`, labels `org.opencontainers.image.source` e `.revision`) e só então envia as duas. Qualquer erro de rede, de credencial ou HTTP diferente de 404 do registry é falha, nunca "tag ausente".
3. `deploy` (único job com `id-token: write`): **só roda se a variável de repositório `AWS_DEPLOY_ENABLED` for exatamente `true`** e usa o environment `production`. Assume a role por OIDC (sem chave de acesso guardada), executa por SSM o documento fixo `MF-ServiceDesk-Deploy` (único parâmetro: o SHA de 40 hexadecimais), espera até 20 min e falha em qualquer status diferente de `Success`. Depois testa `https://<hostname>/api/health` e `/api/ready` com certificado estrito e 12 tentativas, e confere por SSM (documento somente leitura `MF-ServiceDesk-DeployedSha`) que `deployed.env` e a imagem do contêiner em execução correspondem ao SHA do run. O resumo do job registra run id, SHA e resultados, sem IDs de instância, IPs ou segredos.

Concorrência: um deploy por vez (`cancel-in-progress: false`). **O GitHub mantém no máximo um run pendente por grupo: se vários commits entram na fila atrás de um deploy em andamento, os runs pendentes mais antigos são descartados.** O commit mais novo contém os anteriores, então ele é o que importa.

O workflow **não faz rollback automático**. O `deploy.sh` já restaura sozinho a imagem anterior quando a nova não fica saudável; se o smoke test falhar, o job falha e imprime como reverter (16.6).

### 16.2 Ordem recomendada (uma vez)

1. Confirme que a stack de fundação terminou e que o servidor foi provisionado (seções 3 a 8.1).
2. Faça o merge do PR. O workflow roda `ci` e `publish`; o `deploy` fica **pulado** (a variável ainda não existe). Confira em *Actions* que as duas imagens foram enviadas.
3. **Pacote GHCR público:** um pacote novo nasce privado. Depois de conferir que não há segredos nas imagens, em *Packages > mf-servicedesk > Package settings* use *Change visibility > Public*. O servidor baixa sem credencial. Confira também em *Manage Actions access* que o repositório tem acesso de escrita (o label `source` costuma ligar o pacote ao repositório; sem isso o próximo push com `GITHUB_TOKEN` seria negado).
4. **Primeiro deploy, manual por SSM** (seção 8.2) com o SHA publicado. É manual porque, antes de o pacote ser público, o servidor não consegue baixar a imagem.
5. Configure o environment `production` (16.3).
6. Revise e crie a stack OIDC (16.4).
7. Crie as variáveis (16.5), deixando `AWS_DEPLOY_ENABLED=true` por **último**.

### 16.3 Environment `production` (antes de criar a role)

*Settings > Environments > New environment > `production`*:

- *Deployment branches and tags*: **Selected branches and tags** com apenas `main`. Sem isso, outra branch que referencie o environment poderia obter a role, pois a confiança da role é pelo nome do environment e não pela branch.
- *Required reviewers*: você mesmo (ou quem aprova deploys). Observação: se *Prevent self-review* estiver ligado e você for o único revisor, o deploy não poderá ser aprovado.

Um job que cita um environment inexistente o cria **sem proteção**; por isso crie e proteja antes de ativar o deploy.

### 16.4 Stack OIDC (revisar e criar depois)

O template cria (opcionalmente) o provedor OIDC do GitHub, a role de deploy e dois documentos SSM fixos.

- **Provedor:** uma conta só pode ter um provedor para `token.actions.githubusercontent.com`. Veja se já existe com `aws iam list-open-id-connect-providers`; se existir, informe o ARN em `ExistingOidcProviderArn`. Não há `ThumbprintList`: a AWS valida o endpoint do GitHub com sua própria biblioteca de CAs confiáveis e só usa thumbprint como alternativa (documentação do IAM, "Create an OpenID Connect (OIDC) identity provider in IAM").
- **Subject:** como o job usa environment, o subject é `<prefixo>:environment:production`, **não** uma branch. O prefixo depende de como o GitHub emite o token deste repositório. Repositórios criados a partir de 2026-07-15 usam o formato imutável com IDs (`repo:dono@<id-do-dono>/repo@<id-do-repo>`); os antigos usam `repo:dono/repo`. Leia o valor real (somente leitura, sem segredo): `gh api repos/mathfrancisco/mf-servicedesk/actions/oidc/customization/sub --jq .sub_claim_prefix` e passe o resultado em `GitHubSubjectPrefix`. Se o campo estiver ausente, vale `repo:mathfrancisco/mf-servicedesk`. Um prefixo errado simplesmente impede o assume-role; ele nunca abre acesso a mais. Fonte: GitHub Docs, "OpenID Connect reference" (seções *Filtering for a specific environment* e *Immutable subject claims*).
- **Confiança:** `aud = sts.amazonaws.com` e `sub` exato (`StringEquals`). Sessão máxima de 1 hora (mínimo da AWS); o workflow pede 45 min.
- **Permissões da role (apenas):** `ssm:SendCommand` nos dois documentos `MF-ServiceDesk-Deploy` e `MF-ServiceDesk-DeployedSha` e na ARN da única instância (parâmetro `InstanceArn`); `ssm:GetCommandInvocation` em `*`, porque o IAM não oferece escopo por recurso para essa ação (a role consegue ler status/saída de comandos da conta, mas não enviar nenhum outro). **Não** há `AWS-RunShellScript`, nem IAM, EC2, RDS ou Secrets Manager.
- **O documento de deploy roda o `infra/server/deploy.sh` do checkout que já está no servidor** (`/opt/mf-servicedesk`, seção 6), com o repositório de imagens fixo. Ele **não** faz `git pull` nem executa scripts do commit novo. Logo, os scripts do servidor podem ser mais antigos que a imagem implantada. Atualizá-los é um passo separado e revisado: na sessão SSM, `cd /opt/mf-servicedesk && git fetch && git checkout --detach <SHA revisado>`, leia o diff dos scripts e só então faça novos deploys.
- Crie por change set, como na seção 3: `aws cloudformation create-change-set --stack-name mf-servicedesk-github-oidc ... --capabilities CAPABILITY_IAM`, revise (esperado: provedor, role e 2 documentos) e execute. Os nomes dos documentos são fixos (o workflow os encontra sem permissões extras); uma segunda stack igual conflita.

### 16.5 Variáveis

| Variável | Onde | Valor |
| --- | --- | --- |
| `AWS_DEPLOY_ROLE_ARN` | repositório ou environment | saída `DeployRoleArn` da stack OIDC |
| `MF_DEPLOY_INSTANCE_ID` | repositório ou environment | saída `ApplicationInstanceId` da stack de fundação |
| `MF_APP_HOSTNAME` | repositório ou environment | hostname DuckDNS, minúsculo, sem `https://` |
| `AWS_DEPLOY_ENABLED` | **repositório** (o `if` do job não lê variáveis de environment) | `true` para ativar; ausente ou outro valor mantém o deploy pulado |

O workflow valida o formato de cada uma e não imprime os valores. Não há segredos de repositório: o push usa `GITHUB_TOKEN` e a AWS usa OIDC.

### 16.6 Verificações, rollback e limites

Depois de um deploy: o resumo do run mostra os três resultados (comando, smoke, SHA). No servidor, `cat /var/lib/mf-servicedesk/deployed.env` e `docker ps`.

**Rollback manual** (o workflow não o faz): Session Manager como root; leia `PREVIOUS_SHA` em `deployed.env` e rode `cd /opt/mf-servicedesk && bash infra/server/deploy.sh ghcr.io/mathfrancisco/mf-servicedesk <PREVIOUS_SHA>` (mesmo procedimento da seção 11). O pacote precisa continuar público e o SHA anterior ainda precisa existir no GHCR.

Limites: servidor único, com interrupção curta a cada deploy; **rollback de imagem não desfaz migrations** (migrations devem ser compatíveis com a versão anterior); scripts do servidor não são atualizados automaticamente (16.4); runs pendentes antigos podem ser descartados (16.1); a primeira publicação real no GHCR e a role OIDC nunca foram exercitadas.

### 16.7 O que foi testado localmente

`actionlint 1.7.7` e `shellcheck` limpos; `cfn-lint` limpo no template OIDC; construção real das duas imagens e as verificações de publicação contra elas (e contra uma imagem propositalmente ruim); lógica de existência de tags contra um registry local descartável e contra um servidor simulado (pacote novo, ambas, só uma, 401/403/500, 404 sem código de registry, falha de rede, credencial recusada); espera e falha do SSM, verificação do SHA e smoke test (certificado confiável, não confiável, 503, conexão recusada) com um `aws` simulado. **Não testado:** qualquer execução no GitHub Actions, push para o GHCR real, resposta real do GHCR para pacote inexistente com credencial autenticada, `AssumeRoleWithWebIdentity`, documentos SSM na AWS, o `deploy.sh` via SSM (HOME/PATH do agente).
## 17. Referências

- [AWS CloudFormation: AWS::EC2::Instance](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-ec2-instance.html)
- [AWS CloudFormation: AWS::EC2::EIP](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-ec2-eip.html)
- [AWS CloudFormation: AWS::RDS::DBInstance](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-rds-dbinstance.html)
- [AWS CloudFormation: AWS::RDS::DBParameterGroup](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-rds-dbparametergroup.html)
- [AWS CloudFormation: AWS::Budgets::Budget](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-budgets-budget.html)
- [AWS CloudFormation: AWS::SecretsManager::Secret](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-secretsmanager-secret.html)
- [Bundle de CA do RDS (us-east-1)](https://truststore.pki.rds.amazonaws.com/us-east-1/us-east-1-bundle.pem)
- [AWS Price List API](https://pricing.us-east-1.amazonaws.com)
