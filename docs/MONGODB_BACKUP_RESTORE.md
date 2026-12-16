# Backup e restauracao do MongoDB

## Requisitos

- `mongodump` e `mongorestore` instalados na maquina ou no ambiente de operacao.
- Credencial com permissao de leitura para backup e escrita para restauracao.
- Nunca coloque a string de conexao em logs, commits ou arquivos versionados.

## Backup local ou em servidor

No Windows:

```powershell
.\scripts\backup-mongodb.ps1 `
  -ConnectionString "mongodb+srv://USUARIO:SENHA@host/?retryWrites=true&w=majority" `
  -DatabaseName "ImovPlanDb" `
  -RetentionDays 30
```

O script gera um arquivo `.archive` compactado em `backups/` e remove arquivos com mais de 30 dias.

## Restauracao

1. Confirme o ambiente e o banco alvo.
2. Pare o backend para evitar novas escritas.
3. Restaure em banco temporario quando houver risco:

```powershell
mongorestore --uri="mongodb+srv://USUARIO:SENHA@host/?retryWrites=true&w=majority" --db="ImovPlanDbRestore" --archive=".\backups\ImovPlanDb-20261215-220000.archive" --gzip
```

4. Valide usuarios, planejamentos e simulacoes no banco temporario.
5. Quando aprovado, restaure no banco final ou altere a configuracao da API para apontar ao banco restaurado.
6. Reinicie a API e execute `/health`, `/api/health` e `/metrics`.

## Rotacao e recomendacao operacional

- Executar backups diarios.
- Manter ao menos 7 diarios, 4 semanais e 12 mensais em armazenamento externo.
- Criptografar os arquivos.
- Testar restauracao pelo menos uma vez por mes.
- Registrar no monitoramento a data/hora da ultima restauracao testada e do ultimo backup bem-sucedido.
