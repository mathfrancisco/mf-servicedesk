# ADR 005 — Docker para reprodutibilidade

**Status:** Aceita. O MySQL local com Docker Compose está implementado. A imagem da aplicação e a publicação no GHCR estão pendentes.

## Contexto
O projeto precisa rodar igual na máquina do desenvolvedor, em testes de integração e na EC2. A SPEC-06 pede uma imagem Docker única. O banco local deve ser fácil de subir e de descartar.

## Decisão
- `docker-compose.yml` sobe MySQL 8.4 em `127.0.0.1:3306`, com volume nomeado `mf_servicedesk_mysql_data`. O comando `docker compose down` preserva o volume. O comando `docker compose down -v` o remove.
- A aplicação será empacotada por um `Dockerfile` na raiz, em uma única imagem. A publicação no GHCR com tag pelo SHA do commit está planejada (SPEC-11).

## Alternativas consideradas
- **MySQL instalado diretamente no sistema operacional:** mais difícil de reproduzir e de remover, e varia entre máquinas.

## Consequências
- É preciso ter Docker instalado (Docker Desktop no Windows ou Docker Engine no Linux).
- O banco local fica acessível apenas pelo próprio computador, pois a porta é ligada a `127.0.0.1`.

## Limitações
- A imagem da aplicação ainda não foi publicada no GHCR.
- O pipeline que constrói a imagem ainda não foi executado no GitHub Actions.
