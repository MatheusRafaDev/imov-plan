# Monitoramento e alertas

## Endpoints

- `/health`: health check do serviço e MongoDB.
- `/api/health`: alias para consumidores da API.
- `/metrics`: métricas HTTP em formato Prometheus text.
- `/api/admin/operations`: visão operacional e eventos de auditoria, restrita ao role `Admin`.
- `/api/admin/audit`: histórico de auditoria global ou por `userId`, restrito ao role `Admin`.

## Alertas recomendados

1. API indisponível por mais de 1 minuto.
2. Health check MongoDB em estado unhealthy por mais de 2 minutos.
3. Taxa de respostas 5xx superior a 5% em 5 minutos.
4. `/metrics` sem atualização por mais de 2 minutos.
5. Ausência de backup diário por mais de 26 horas.
6. Aumento abrupto de `login.failure` nos últimos 10 minutos.
7. Qualquer evento `account.delete` fora da janela operacional esperada.

## Integracao

Prometheus pode coletar `/metrics`; Grafana pode criar painéis de disponibilidade e respostas HTTP.
O provedor de alertas deve encaminhar para e-mail, Teams ou PagerDuty.
Use somente as URLs HTTPS publicas nos coletores e proteja `/api/admin/*` por autenticacao JWT com role `Admin`.
