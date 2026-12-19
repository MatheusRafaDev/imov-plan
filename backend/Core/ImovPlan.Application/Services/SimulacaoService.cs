using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using ImovPlan.Application.DTOs;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using ImovPlan.Application.Services.Interfaces;

namespace ImovPlan.Application.Services
{
    public class SimulacaoService : ISimulacaoService
    {
        private readonly IHistoricoSimulacaoRepository _historicoSimulacaoRepo;
        private readonly IParticipanteRepository _participanteRepo;
        private readonly IParametrosFinanceirosRepository _parametrosRepo;
        private static readonly ConcurrentDictionary<string, SemaphoreSlim> _persistLocks = new();

        public SimulacaoService(
            IHistoricoSimulacaoRepository historicoSimulacaoRepo,
            IParticipanteRepository participanteRepo,
            IParametrosFinanceirosRepository parametrosRepo)
        {
            _historicoSimulacaoRepo = historicoSimulacaoRepo;
            _participanteRepo = participanteRepo;
            _parametrosRepo = parametrosRepo;
        }

        public async Task<SimulacaoResultado> ExecutarSimulacaoAsync(
            SimulacaoRequestDto request,
            Planejamento planejamento,
            decimal totalNecessario,
            string origem = "auto",
            int stepAtual = 0)
        {
            var parametros = await _parametrosRepo.GetAtivoAsync();
            var tipoInv = (request.TipoInvestimento ?? planejamento.TipoInvestimento ?? string.Empty).Trim().ToLowerInvariant();
            var percentualDoTipo = parametros.Investimentos?
                .FirstOrDefault(i => string.Equals(i.Tipo, tipoInv, StringComparison.OrdinalIgnoreCase))?.PercentualCdi;
            var percentualCdi = request.PercentualCdi > 0
                ? request.PercentualCdi
                : planejamento.PercentualCdi.GetValueOrDefault() > 0
                    ? planejamento.PercentualCdi!.Value
                    : percentualDoTipo.GetValueOrDefault() > 0 ? percentualDoTipo!.Value : parametros.PercentualCdiPadrao;

            decimal cenarioDelta = (request.Cenario?.ToLowerInvariant()) switch
            {
                "pessimista" => -2.0m,
                "otimista" => 2.0m,
                _ => 0m
            };
            var taxaCdiBase = request.TaxaCDI > 0 ? request.TaxaCDI : parametros.TaxaCdiAnualPadrao;
            var taxaCdiEfetiva = Math.Max(0m, taxaCdiBase + cenarioDelta);

            var taxaAnualEfetiva = (taxaCdiEfetiva / 100m) * (percentualCdi / 100m);
            var taxaMensal = tipoInv == "poupanca"
                ? CalcularTaxaMensalPoupanca(parametros, taxaCdiEfetiva)
                : (decimal)(Math.Pow((double)(1 + taxaAnualEfetiva), 1.0 / 12.0) - 1);

            // Fetch participants ensuring they belong to this planejamento (prevents IDOR)
            var participantesDb = new Dictionary<string, Participante>();
            var saldosIndividuais = new Dictionary<string, decimal>();
            var aportesSnapshotPorPessoa = new Dictionary<string, decimal>();
            var nomesIndividuais = new Dictionary<string, string>();

            foreach (var pid in planejamento.ParticipantesIds ?? Enumerable.Empty<string>())
            {
                if (participantesDb.ContainsKey(pid)) continue;
                var p = await _participanteRepo.GetByIdAsync(pid);
                if (p != null && string.Equals(p.PlanejamentoId, planejamento.Id, StringComparison.Ordinal))
                {
                    participantesDb[pid] = p;
                    var saldoInicial = p.ValorAtual ?? p.PatrimonioInicial?.Valor ?? 0m;
                    saldosIndividuais[pid] = saldoInicial;
                    aportesSnapshotPorPessoa[pid] = p.AporteMensal;
                    nomesIndividuais[pid] = p.Nome ?? string.Empty;
                }
            }

            if (participantesDb.Count == 0)
            {
                var planParts = await _participanteRepo.GetByPlanejamentoIdAsync(planejamento.Id);
                foreach (var p in planParts)
                {
                    if (participantesDb.ContainsKey(p.Id)) continue;
                    participantesDb[p.Id] = p;
                    var saldoInicial = p.ValorAtual ?? p.PatrimonioInicial?.Valor ?? 0m;
                    saldosIndividuais[p.Id] = saldoInicial;
                    aportesSnapshotPorPessoa[p.Id] = p.AporteMensal;
                    nomesIndividuais[p.Id] = p.Nome ?? string.Empty;
                }
            }

            var aportesMensaisRequest = request.AportesMensais ?? new List<AporteMensalDto>();
            var dataInicio = planejamento.DataInicio ?? DateTime.UtcNow;
            var checkpoints = new Dictionary<string, (int Mes, decimal Valor)>();

            // Mapeamento bidirecional entre o ID enviado no request (ex: 'p1' ou ObjectId) e o ID real do banco
            // Sem mutar as entidades Participante recuperadas do repositório.
            var requestIdToDbId = new Dictionary<string, string>();
            foreach (var aporte in aportesMensaisRequest)
            {
                if (participantesDb.ContainsKey(aporte.PessoaId))
                {
                    requestIdToDbId[aporte.PessoaId] = aporte.PessoaId;
                }
                else if (participantesDb.Count == 1 && aportesMensaisRequest.Count == 1)
                {
                    requestIdToDbId[aporte.PessoaId] = participantesDb.Keys.First();
                }
                else
                {
                    var match = participantesDb.Values.FirstOrDefault(p =>
                        !requestIdToDbId.ContainsValue(p.Id) &&
                        !string.IsNullOrEmpty(p.Nome) &&
                        p.Nome.Equals(aporte.PessoaNome, StringComparison.OrdinalIgnoreCase));
                    if (match != null)
                    {
                        requestIdToDbId[aporte.PessoaId] = match.Id;
                    }
                }

                if (requestIdToDbId.TryGetValue(aporte.PessoaId, out var realDbId) &&
                    participantesDb.ContainsKey(realDbId))
                {
                    if (aporte.ValorAtual.HasValue)
                    {
                        if (DateTime.TryParse(aporte.DataValorAtual, out var dataCheckpoint))
                        {
                            var mesCheckpoint = (dataCheckpoint.Year - dataInicio.Year) * 12 + dataCheckpoint.Month - dataInicio.Month;
                            if (mesCheckpoint >= 0)
                            {
                                checkpoints[realDbId] = (mesCheckpoint, aporte.ValorAtual.Value);
                                // Um checkpoint futuro nÃ£o pode contaminar o saldo de origem.
                                if (mesCheckpoint > 0)
                                    saldosIndividuais[realDbId] = participantesDb[realDbId].PatrimonioInicial?.Valor ?? 0m;
                            }
                        }
                        else
                        {
                            // Compatibilidade com clientes antigos, que ainda nÃ£o enviam a data.
                            saldosIndividuais[realDbId] = aporte.ValorAtual.Value;
                        }
                    }
                    if (aporte.Valor > 0)
                    {
                        aportesSnapshotPorPessoa[realDbId] = aporte.Valor;
                    }
                }
            }

            var totalAporteMensal = aportesMensaisRequest.Sum(a => a.Valor);
            var aportesRegularesEditados = request.AportesRegularesEditados ?? new Dictionary<int, decimal>();
            var aportesRegularesEditadosPorPessoa = request.AportesRegularesEditadosPorPessoa ?? new Dictionary<string, Dictionary<int, decimal>>();

            var resultado = new SimulacaoResultado();
            var meses = 0;
            var dataReferencia = dataInicio;

            var saldoInicialTotal = saldosIndividuais.Values.Sum();
            var saldoConjunto = request.ValorJaGuardado.HasValue && request.ValorJaGuardado.Value >= 0m
                ? request.ValorJaGuardado.Value
                : (saldoInicialTotal > 0 ? saldoInicialTotal : (planejamento.ValorJaGuardado ?? 0m));

            // O total exibido nunca pode divergir da soma por participante. Rateia um
            // saldo global informado entre os participantes, inclusive se todos comeÃ§am zerados.
            if (participantesDb.Count > 0 && saldoConjunto != saldoInicialTotal)
            {
                if (saldoInicialTotal > 0)
                {
                    foreach (var pid in participantesDb.Keys.ToList())
                        saldosIndividuais[pid] *= saldoConjunto / saldoInicialTotal;
                }
                else
                {
                    var parcela = saldoConjunto / participantesDb.Count;
                    foreach (var pid in participantesDb.Keys.ToList()) saldosIndividuais[pid] = parcela;
                }
            }

            var valorJaGuardado = saldoConjunto;
            var totalInvestido = saldoConjunto;
            var saldosBaseSimulacao = new Dictionary<string, decimal>(saldosIndividuais);
            int? mesAtingiu = null;
            DateTime? dataAtingiu = null;
            var temPrazoUsuario = planejamento.PrazoMaxMeses.HasValue && planejamento.PrazoMaxMeses.Value > 0;
            var limiteMesesOriginal = temPrazoUsuario
                ? planejamento.PrazoMaxMeses.GetValueOrDefault()
                : parametros.PrazoFinanciamentoPadraoMeses;
            var limiteMeses = limiteMesesOriginal;
            var totalRetiradoAcumulado = 0m;

            // Aportes extras e retiradas do Mês 0 (competência da DataInicio)
            var aportesExtrasRequest = request.AportesExtras ?? new List<AporteExtraDto>();
            var extrasMes0List = aportesExtrasRequest
                .Where(a => a.Data.Year == dataReferencia.Year && a.Data.Month == dataReferencia.Month && a.Revertido != true)
                .ToList();

            var extrasMes0AportesList = extrasMes0List.Where(a => !string.Equals(a.Tipo, "retirada", StringComparison.OrdinalIgnoreCase)).ToList();
            var extrasMes0RetiradasList = extrasMes0List.Where(a => string.Equals(a.Tipo, "retirada", StringComparison.OrdinalIgnoreCase)).ToList();

            var extrasMes0Aportes = extrasMes0AportesList.Sum(a => a.Valor);
            var extrasMes0Retiradas = extrasMes0RetiradasList.Sum(a => a.Valor);

            var saldoAntesRetiradaMes0 = saldoConjunto + extrasMes0Aportes;
            var retiradaEfetivaMes0 = Math.Min(extrasMes0Retiradas, Math.Max(0m, saldoAntesRetiradaMes0));
            saldoConjunto = Math.Max(0m, saldoAntesRetiradaMes0 - retiradaEfetivaMes0);
            totalInvestido += extrasMes0Aportes - retiradaEfetivaMes0;
            totalRetiradoAcumulado += retiradaEfetivaMes0;

            // Classificação de extras e retiradas do Mês 0 por pessoa vs globais
            var extrasMes0PorPessoa = new Dictionary<string, decimal>();
            var retiradasMes0PorPessoa = new Dictionary<string, decimal>();
            foreach (var p in participantesDb.Keys)
            {
                extrasMes0PorPessoa[p] = 0m;
                retiradasMes0PorPessoa[p] = 0m;
            }
            var extrasMes0Globais = 0m;
            var retiradasMes0Globais = 0m;

            foreach (var extra in extrasMes0AportesList)
            {
                var extraPid = extra.PessoaId;
                if (!string.IsNullOrEmpty(extraPid) && requestIdToDbId.TryGetValue(extraPid, out var mId))
                    extraPid = mId;

                if (!string.IsNullOrEmpty(extraPid) && extrasMes0PorPessoa.ContainsKey(extraPid))
                    extrasMes0PorPessoa[extraPid] += extra.Valor;
                else
                    extrasMes0Globais += extra.Valor;
            }

            foreach (var retirada in extrasMes0RetiradasList)
            {
                var retPid = retirada.PessoaId;
                if (!string.IsNullOrEmpty(retPid) && requestIdToDbId.TryGetValue(retPid, out var mId))
                    retPid = mId;

                if (!string.IsNullOrEmpty(retPid) && retiradasMes0PorPessoa.ContainsKey(retPid))
                    retiradasMes0PorPessoa[retPid] += retirada.Valor;
                else
                    retiradasMes0Globais += retirada.Valor;
            }

            var somaSaldosMes0ComExtras = participantesDb.Keys.Sum(p => saldosIndividuais[p] + extrasMes0PorPessoa[p]);

            // Registro inicial (Mês 0)
            var partesMes0 = new List<EvolucaoMensalParticipante>();
            foreach (var p in participantesDb.Keys)
            {
                var extraPessoaMes0 = extrasMes0PorPessoa[p];
                var retiradaPessoaMes0 = retiradasMes0PorPessoa[p];
                var basePessoaMes0 = saldosIndividuais[p] + extraPessoaMes0;
                var proporcaoMes0 = somaSaldosMes0ComExtras > 0 ? basePessoaMes0 / somaSaldosMes0ComExtras : 0m;

                var novoSaldoMes0 = basePessoaMes0 - retiradaPessoaMes0;
                if (extrasMes0Globais > 0 && proporcaoMes0 > 0)
                    novoSaldoMes0 += proporcaoMes0 * extrasMes0Globais;
                if (retiradasMes0Globais > 0 && proporcaoMes0 > 0)
                    novoSaldoMes0 -= proporcaoMes0 * retiradasMes0Globais;

                saldosIndividuais[p] = Math.Max(0m, novoSaldoMes0);

                partesMes0.Add(new EvolucaoMensalParticipante
                {
                    ParticipanteId = p,
                    Nome = nomesIndividuais[p],
                    AporteMensal = 0,
                    AportesExtras = extraPessoaMes0,
                    RendimentoLiquido = 0,
                    Saldo = saldosIndividuais[p]
                });
            }

            foreach (var checkpoint in checkpoints.Where(c => c.Value.Mes == 0))
            {
                var delta = checkpoint.Value.Valor - saldosIndividuais[checkpoint.Key];
                saldosIndividuais[checkpoint.Key] = checkpoint.Value.Valor;
                totalInvestido += delta;
            }
            saldoConjunto = saldosIndividuais.Values.Sum();
            foreach (var parte in partesMes0)
                parte.Saldo = saldosIndividuais[parte.ParticipanteId];

            resultado.DetalhesMensais.Add(new DetalheMensal
            {
                Mes = 0,
                DataReferencia = dataReferencia,
                AporteMensal = 0,
                AportesExtras = extrasMes0Aportes,
                Retiradas = extrasMes0Retiradas,
                RendimentoBruto = 0,
                Imposto = 0,
                RendimentoLiquido = 0,
                TotalAcumulado = saldoConjunto,
                Participantes = partesMes0
            });

            // Verificar atingimento da meta já no Mês 0
            if (saldoConjunto >= totalNecessario)
            {
                mesAtingiu = 0;
                dataAtingiu = dataInicio;
                var horizonteAposMeta = 6;
                limiteMeses = temPrazoUsuario
                    ? Math.Max(limiteMesesOriginal, horizonteAposMeta)
                    : Math.Min(limiteMeses, horizonteAposMeta);
            }

            var isIsentoIr = tipoInv == "lci_lca" || tipoInv == "poupanca";

            while (meses < limiteMeses)
            {
                meses++;
                dataReferencia = dataInicio.AddMonths(meses);

                // Aportes extras e retiradas do mês
                var extrasGlobaisMes = 0m;
                var retiradasGlobaisMes = 0m;
                var extrasPorPessoa = new Dictionary<string, decimal>();
                var retiradasPorPessoa = new Dictionary<string, decimal>();
                foreach (var p in participantesDb.Keys)
                {
                    extrasPorPessoa[p] = 0m;
                    retiradasPorPessoa[p] = 0m;
                }

                var movimentacoesMes = aportesExtrasRequest
                    .Where(a => a.Data.Year == dataReferencia.Year && a.Data.Month == dataReferencia.Month && a.Revertido != true)
                    .ToList();

                var aportesExtrasMes = movimentacoesMes.Where(a => !string.Equals(a.Tipo, "retirada", StringComparison.OrdinalIgnoreCase)).ToList();
                var retiradasMes = movimentacoesMes.Where(a => string.Equals(a.Tipo, "retirada", StringComparison.OrdinalIgnoreCase)).ToList();

                foreach (var extra in aportesExtrasMes)
                {
                    var extraPid = extra.PessoaId;
                    if (!string.IsNullOrEmpty(extraPid) && requestIdToDbId.TryGetValue(extraPid, out var mId))
                        extraPid = mId;

                    if (!string.IsNullOrEmpty(extraPid) && extrasPorPessoa.ContainsKey(extraPid))
                    {
                        extrasPorPessoa[extraPid] += extra.Valor;
                    }
                    else
                    {
                        extrasGlobaisMes += extra.Valor;
                    }
                }

                foreach (var retirada in retiradasMes)
                {
                    var retPid = retirada.PessoaId;
                    if (!string.IsNullOrEmpty(retPid) && requestIdToDbId.TryGetValue(retPid, out var mId))
                        retPid = mId;

                    if (!string.IsNullOrEmpty(retPid) && retiradasPorPessoa.ContainsKey(retPid))
                    {
                        retiradasPorPessoa[retPid] += retirada.Valor;
                    }
                    else
                    {
                        retiradasGlobaisMes += retirada.Valor;
                    }
                }

                var totalExtrasMes = extrasPorPessoa.Values.Sum() + extrasGlobaisMes;
                var totalRetiradasMes = retiradasMes.Sum(a => a.Valor);

                // Aportes regulares por pessoa
                var aporteRegularPorPessoa = new Dictionary<string, decimal>();
                foreach (var p in participantesDb.Keys) aporteRegularPorPessoa[p] = 0m;

                bool isLegacyEdited = aportesRegularesEditados.ContainsKey(meses);
                var defaultAporte = totalAporteMensal;

                foreach (var aporteRequest in aportesMensaisRequest)
                {
                    var pid = requestIdToDbId.TryGetValue(aporteRequest.PessoaId, out var mappedId)
                        ? mappedId
                        : aporteRequest.PessoaId;

                    if (!aporteRegularPorPessoa.ContainsKey(pid)) continue;

                    var reqPessoaId = aporteRequest.PessoaId;
                    if ((aportesRegularesEditadosPorPessoa.TryGetValue(pid, out var dict) ||
                         aportesRegularesEditadosPorPessoa.TryGetValue(reqPessoaId, out dict)) &&
                        dict != null &&
                        dict.TryGetValue(meses, out var editedValue))
                    {
                        aporteRegularPorPessoa[pid] = editedValue;
                    }
                    else if (isLegacyEdited && defaultAporte > 0)
                    {
                        aporteRegularPorPessoa[pid] = (aporteRequest.Valor / defaultAporte) * aportesRegularesEditados[meses];
                    }
                    else
                    {
                        aporteRegularPorPessoa[pid] = aporteRequest.Valor;
                    }
                }

                // Diff global (se houver legacy edit mas default aporte 0)
                var aporteRegularGlobal = aporteRegularPorPessoa.Values.Sum();
                if (isLegacyEdited && defaultAporte == 0)
                {
                    aporteRegularGlobal = aportesRegularesEditados[meses];
                }

                // Base de cálculo pro-rata de rendimentos:
                // - Saldo do início do mês rende pelo mês inteiro (30/30).
                // - Aporte regular rende a partir do dia de aporte do participante (dia 5 padrão -> 25/30).
                // - Aportes extras rendem pelos dias restantes a partir da data de crédito.
                // - Retiradas são deduzidas da base.
                decimal baseAporteRegularProRata = 0m;
                if (participantesDb.Count > 0 && aporteRegularPorPessoa.Values.Sum() > 0)
                {
                    foreach (var p in participantesDb.Keys)
                    {
                        var diaP = Math.Clamp(participantesDb[p].DiaAporte ?? 5, 1, 30);
                        var fatorP = Math.Max(0m, (30m - diaP) / 30m);
                        baseAporteRegularProRata += aporteRegularPorPessoa[p] * fatorP;
                    }
                    if (isLegacyEdited && defaultAporte == 0)
                    {
                        baseAporteRegularProRata += aportesRegularesEditados[meses] * Math.Max(0m, (30m - 5m) / 30m);
                    }
                }
                else
                {
                    var fatorReg = Math.Max(0m, (30m - 5m) / 30m);
                    baseAporteRegularProRata = aporteRegularGlobal * fatorReg;
                }

                var rendimentoAportesExtras = aportesExtrasMes.Sum(e => e.Valor * Math.Max(0m, (30m - Math.Clamp(e.Data.Day, 1, 30)) / 30m));
                var baseRendimento = saldoConjunto + baseAporteRegularProRata + rendimentoAportesExtras - totalRetiradasMes;
                baseRendimento = Math.Max(0m, baseRendimento);

                var rendimentoMesGlobal = baseRendimento * taxaMensal;
                var impostoGlobal = isIsentoIr ? 0m : CalcularIR(meses, rendimentoMesGlobal, parametros.AliquotasIr);
                var rendimentoLiquidoGlobal = rendimentoMesGlobal - impostoGlobal;

                var saldoAntesRetirada = saldoConjunto + aporteRegularGlobal + totalExtrasMes + rendimentoLiquidoGlobal;
                var retiradaEfetiva = Math.Min(totalRetiradasMes, Math.Max(0m, saldoAntesRetirada));
                var novoSaldoConjunto = Math.Max(0m, saldoAntesRetirada - retiradaEfetiva);
                totalInvestido += (aporteRegularGlobal + totalExtrasMes - retiradaEfetiva);
                totalRetiradoAcumulado += retiradaEfetiva;

                // Rendimento e retiradas por Pessoa
                var evolucoesIndividuais = new List<EvolucaoMensalParticipante>();
                var somaSaldosComAportesIndividuais = saldosIndividuais.Values.Sum() + aporteRegularPorPessoa.Values.Sum() + extrasPorPessoa.Values.Sum();

                foreach (var p in participantesDb.Keys)
                {
                    var saldoAnterior = saldosIndividuais[p];
                    var aportePessoa = aporteRegularPorPessoa[p];
                    var extraPessoa = extrasPorPessoa[p];
                    var retiradaPessoa = retiradasPorPessoa[p];
                    var saldoPessoaComAportes = saldoAnterior + aportePessoa + extraPessoa;

                    var proporcao = somaSaldosComAportesIndividuais > 0 ? saldoPessoaComAportes / somaSaldosComAportesIndividuais : 0m;
                    var rendPessoa = proporcao * rendimentoLiquidoGlobal;
                    var novoSaldoPessoa = saldoPessoaComAportes + rendPessoa - retiradaPessoa;

                    if (extrasGlobaisMes > 0 || (isLegacyEdited && defaultAporte == 0))
                    {
                        var aporteGlobalOrfao = extrasGlobaisMes + (isLegacyEdited && defaultAporte == 0 ? aportesRegularesEditados[meses] : 0m);
                        novoSaldoPessoa += proporcao * aporteGlobalOrfao;
                    }

                    if (retiradasGlobaisMes > 0)
                    {
                        novoSaldoPessoa -= proporcao * retiradasGlobaisMes;
                    }

                    novoSaldoPessoa = Math.Max(0m, novoSaldoPessoa);
                    saldosIndividuais[p] = novoSaldoPessoa;

                    evolucoesIndividuais.Add(new EvolucaoMensalParticipante
                    {
                        ParticipanteId = p,
                        Nome = nomesIndividuais[p],
                        AporteMensal = aportePessoa,
                        AportesExtras = extraPessoa,
                        RendimentoLiquido = rendPessoa,
                        Saldo = novoSaldoPessoa
                    });
                }

                // Checkpoints sÃ£o um fechamento informado pelo usuÃ¡rio: preservam os
                // meses anteriores e substituem somente o saldo daquele participante.
                foreach (var checkpoint in checkpoints.Where(c => c.Value.Mes == meses))
                {
                    var delta = checkpoint.Value.Valor - saldosIndividuais[checkpoint.Key];
                    saldosIndividuais[checkpoint.Key] = checkpoint.Value.Valor;
                    totalInvestido += delta;
                }
                novoSaldoConjunto = saldosIndividuais.Values.Sum();
                foreach (var evolucao in evolucoesIndividuais)
                    evolucao.Saldo = saldosIndividuais[evolucao.ParticipanteId];

                resultado.DetalhesMensais.Add(new DetalheMensal
                {
                    Mes = meses,
                    DataReferencia = dataReferencia,
                    AporteMensal = aporteRegularGlobal,
                    AportesExtras = totalExtrasMes,
                    Retiradas = totalRetiradasMes,
                    RendimentoBruto = rendimentoMesGlobal,
                    Imposto = impostoGlobal,
                    RendimentoLiquido = rendimentoLiquidoGlobal,
                    TotalAcumulado = novoSaldoConjunto,
                    Participantes = evolucoesIndividuais
                });

                saldoConjunto = novoSaldoConjunto;

                if (!mesAtingiu.HasValue && saldoConjunto >= totalNecessario)
                {
                    mesAtingiu = meses;
                    dataAtingiu = dataReferencia;
                    var horizonteAposMeta = meses + 6;
                    limiteMeses = temPrazoUsuario
                        ? Math.Max(limiteMesesOriginal, horizonteAposMeta)
                        : Math.Min(limiteMeses, horizonteAposMeta);
                }
            }

            resultado.MesesParaAtingir = mesAtingiu ?? meses;
            resultado.DataPrevistaAlvo = dataAtingiu ?? dataReferencia;
            resultado.TotalAcumulado = saldoConjunto;
            resultado.TotalInvestido = totalInvestido;
            resultado.TotalRetirado = totalRetiradoAcumulado;
            resultado.LucroLiquido = saldoConjunto - totalInvestido;

            // Persistir registro da simulação protegido por lock por planejamento
            var persistLock = _persistLocks.GetOrAdd(planejamento.Id, _ => new SemaphoreSlim(1, 1));
            await persistLock.WaitAsync();
            try
            {
                // Remover simulações anteriores para não poluir o banco e manter sempre apenas a mais recente
                await _historicoSimulacaoRepo.DeleteAllByPlanejamentoIdAsync(planejamento.Id);
                var versao = 1;

                var participantesSnapshot = new List<ParticipanteSnapshot>();
                foreach (var pid in participantesDb.Keys)
                {
                    var participante = participantesDb[pid];
                    var aporte = aportesMensaisRequest.FirstOrDefault(a =>
                        a.PessoaId == pid ||
                        (requestIdToDbId.TryGetValue(a.PessoaId, out var mId) && mId == pid));

                    participantesSnapshot.Add(new ParticipanteSnapshot
                    {
                        ParticipanteId = participante.Id,
                        Nome = participante.Nome,
                        AporteMensal = aporte?.Valor ?? aportesSnapshotPorPessoa.GetValueOrDefault(pid, participante.AporteMensal),
                        ValorInicial = saldosBaseSimulacao.GetValueOrDefault(participante.Id),
                        SobraMensal = participante.SobraMensal,
                        DiaAporte = participante.DiaAporte,
                    });
                }

                var registro = new HistoricoSimulacao
                {
                    PlanejamentoId = planejamento.Id,
                    GeradoEm = DateTime.UtcNow,
                    Origem = origem,
                    StepAtual = stepAtual,
                    Versao = versao,
                    // Inputs
                    ValorImovel = planejamento.ValorImovel ?? 0m,
                    TotalNecessario = totalNecessario,
                    ValorJaGuardado = valorJaGuardado,
                    AporteMensalTotal = totalAporteMensal,
                    TaxaCdiAnual = taxaCdiEfetiva,
                    PercentualCdi = percentualCdi,
                    TipoInvestimento = tipoInv,
                    AportesExtrasSnapshot = (request.AportesExtras ?? new List<AporteExtraDto>())
                        .Select(a => new AporteExtraSnapshot
                        {
                            Id = a.Id,
                            Data = a.Data,
                            Valor = a.Valor,
                            Origem = a.Origem,
                            PessoaId = a.PessoaId,
                            PessoaNome = a.PessoaNome,
                            Tipo = a.Tipo,
                            Motivo = a.Motivo,
                            Revertido = a.Revertido,
                            RevertidoEm = a.RevertidoEm,
                        })
                        .ToList(),
                    // Outputs
                    MesesParaAtingir = resultado.MesesParaAtingir,
                    DataPrevistaAlvo = resultado.DataPrevistaAlvo,
                    TotalInvestido = resultado.TotalInvestido,
                    TotalRetirado = resultado.TotalRetirado,
                    TotalAcumulado = resultado.TotalAcumulado,
                    LucroLiquido = resultado.LucroLiquido,
                    AtingiuMeta = mesAtingiu.HasValue,
                    Falta = Math.Max(0, totalNecessario - saldoConjunto),
                    ParticipantesSnapshot = participantesSnapshot,
                };

                await _historicoSimulacaoRepo.AddAsync(registro);

                // Persist EvolucaoMensalSimulacao separately
                var evolucaoMensal = resultado.DetalhesMensais.Select(d => new EvolucaoMensalSimulacao
                {
                    SimulacaoId = registro.Id,
                    Mes = d.Mes,
                    DataReferencia = d.DataReferencia,
                    AporteMensal = d.AporteMensal,
                    AportesExtras = d.AportesExtras,
                    Retiradas = d.Retiradas,
                    RendimentoBruto = d.RendimentoBruto,
                    Imposto = d.Imposto,
                    RendimentoLiquido = d.RendimentoLiquido,
                    TotalAcumulado = d.TotalAcumulado,
                    Participantes = d.Participantes
                });

                await _historicoSimulacaoRepo.AddEvolucaoAsync(evolucaoMensal);
            }
            finally
            {
                persistLock.Release();
            }

            return resultado;
        }

        public decimal CalcularIR(int meses, decimal rendimento)
        {
            return CalcularIR(meses, rendimento, ParametrosFinanceiros.DefaultAliquotasIr());
        }

        private decimal CalcularIR(int meses, decimal rendimento, List<AliquotaIrParametro> aliquotas)
        {
            if (rendimento <= 0) return 0;

            var dias = meses * 30;
            var aliquota = aliquotas
                .OrderBy(a => a.AteDias ?? int.MaxValue)
                .FirstOrDefault(a => a.AteDias == null || dias <= a.AteDias)?.Aliquota ?? 0.15m;
            return rendimento * aliquota;
        }

        private static decimal CalcularTaxaMensalPoupanca(ParametrosFinanceiros parametros, decimal taxaCdiEfetiva)
        {
            // TODO: substituir o fallback por uma leitura atual da Selic quando o provider
            // estiver disponível; enquanto isso, preserva a aproximação legada baseada no CDI.
            var selic = parametros.TaxaSelicAnualPadrao > 0 ? parametros.TaxaSelicAnualPadrao : taxaCdiEfetiva;
            if (selic > 8.5m)
                return 0.005m + Math.Max(0m, parametros.TaxaTrMensalPoupanca);

            var anual = (selic / 100m) * 0.70m;
            return (decimal)(Math.Pow((double)(1 + anual), 1.0 / 12.0) - 1);
        }

        public decimal AplicarJurosCompostos(decimal capital, decimal taxaMensal, int meses)
        {
            return capital * (decimal)Math.Pow((double)(1 + taxaMensal), meses);
        }
    }
}
