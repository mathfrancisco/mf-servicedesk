# SPEC-09 — Infraestrutura cloud
P0 · AWS us-east-1 (confirmar permissões/região). EC2 pequena t3.micro/equivalente, Linux, EBS 8–20 GB; RDS MySQL Single-AZ privado; VPC/sub-redes e SG; Nginx HTTPS; GHCR; CloudWatch. Um servidor para demo, sem HA prometida. RDS DBaaS; se orientadora exigir PaaS de aplicação, demonstrar serviço gerenciado complementar (validar antes).

| Porta | Origem |
|---|---|
| EC2 443 | internet |
| EC2 80 | redirect/certificado |
| EC2 22 | IP administrativo autorizado, ou SSM em vez de SSH |
| app 3000 | localhost/proxy |
| RDS 3306 | SG EC2 |

Procedimento: conferir saldo, limites e orçamento → provisionar EC2/RDS e conectividade → instalar Docker/Nginx → carregar configuração segura → migration revisada → executar imagem SHA → DNS/subdomínio e TLS → smoke test → CloudWatch → registrar evidências → encerrar/remover recursos conforme necessidade. Usar conexão TLS ao RDS, usuário de aplicação com permissões mínimas e usuário de migration separado quando possível. Sandbox educacional temporário, guia indica sessões de 3h e possível descarte; não depender de persistência e não expor segredos nos prints.

Escala vertical micro→small se autorizada, medir antes/depois e registrar interrupção. Horizontal proposta: ALB + ASG, app stateless, JWT compartilhado e banco externo, revisar rate limiter distribuído antes de multiplicar instâncias. Não alegar execução se somente diagrama. Custos: horas EC2/RDS × tarifas + disco/IP/logs/rede; estimativas anteriores ilustrativas; confirmar console, monitorar, desligar/remover e verificar resíduos faturáveis. Aceite: HTTPS externo, persistência, RDS privado, SG e métricas verificáveis; evidências reais. MF-024/025/028.
