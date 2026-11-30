# SPEC-04 — Dashboard
P0 · Depende SPEC-03.
RF-026 total; RF-027 abertos; RF-028 em andamento; RF-029 resolvidos; RF-030 distribuição por prioridade; RF-031 últimos cinco; RF-032 taxa de resolução; RF-033 tempo médio.

Total = todos; status e prioridades são contagens por enum; taxa = resolvidos/total × 100 (0 quando vazio); média = média de (resolvedAt-createdAt) em horas corridas para RESOLVED (null sem resolvidos). Reabertura remove chamado do conjunto de resolvidos. Sem SLA/horas úteis. Últimos cinco via GET /api/tickets?limit=5. Backend agrega banco completo, não página atual. Arredondar valores apenas no contrato/apresentação; manter totais consistentes usando snapshot/transação quando necessário.

Aceite: banco vazio retorna zeros e média null; contagens somam total; seed conhecido produz valores esperados; após mudança de status, refetch atualiza painel; dados sem mock em produção. Cards MF-016/017; TC-021/022.
