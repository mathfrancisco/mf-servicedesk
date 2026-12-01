# ADR 014 — HTTPS com subdomínio DuckDNS, Let's Encrypt e Elastic IP

**Status:** Aceita. Não implantada na AWS.

## Contexto
A SPEC-12 (SEC-006) exige HTTPS. Os cookies de sessão são `Secure` em produção (ADR 010). A decisão evita a compra de um domínio.

## Decisão
- Um subdomínio gratuito do DuckDNS aponta para um Elastic IP associado à EC2. O Elastic IP evita troca de endereço ao reiniciar a instância.
- O Nginx termina o TLS com certificado do Let's Encrypt, redireciona a porta 80 para 443 e encaminha as requisições para a aplicação na porta 3000.
- A porta 80 fica aberta para a validação do certificado e para o redirecionamento.
- A renovação automática do certificado está planejada. A ferramenta de emissão e renovação ainda será escolhida na implantação.

## Alternativas consideradas
- **Certificado do ACM:** os certificados públicos do ACM não podem ser instalados diretamente na EC2. Eles exigem um balanceador ou CloudFront, o que aumenta custo e complexidade.
- **Domínio próprio com Route 53:** é a opção mais limpa, mas gera custo de domínio.
- **IP público sem TLS:** não atende à SEC-006.
- **Certificado autoassinado:** o navegador exibiria alerta.

## Consequências
- Depende de um serviço de DNS gratuito de terceiros.
- O certificado precisa de renovação periódica. Se a renovação falhar, o HTTPS deixa de funcionar.
- O Elastic IP precisa ser liberado no encerramento da demonstração para não gerar cobrança residual.

## Limitações
- O DuckDNS não oferece garantia de disponibilidade.
- Nenhum certificado foi emitido. A evidência de HTTPS ainda não existe.
