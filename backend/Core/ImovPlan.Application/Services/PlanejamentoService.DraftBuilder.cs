using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using ImovPlan.Application.DTOs;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Enums;
using ImovPlan.Domain.Interfaces;
using Microsoft.Extensions.Logging;

namespace ImovPlan.Application.Services
{
    public partial class PlanejamentoService
    {
        private async Task<PlanoDraftDto> BuildDraftDtoAsync(Planejamento planejamento)
        {
            var id = planejamento.Id;

            List<Participante> participantesDoPlano;
            try
            {
                participantesDoPlano = (await _participanteRepo.ResolverDoPlanoAsync(planejamento)).ToList();
            }
            catch (Exception ex)
            {
                _logger?.LogError(ex, "Falha ao carregar participantes do plano {PlanoId}. Abortando montagem do rascunho para evitar perda de dados.", id);
                throw;
            }

            IEnumerable<AporteExtra> aportesExtras;
            try
            {
                aportesExtras = (await _aporteExtraRepo.GetByPlanejamentoIdAsync(id)) ?? Enumerable.Empty<AporteExtra>();
            }
            catch (Exception ex)
            {
                _logger?.LogWarning(ex, "Falha ao carregar aportes extras do plano {PlanoId}. Usando lista vazia.", id);
                aportesExtras = Enumerable.Empty<AporteExtra>();
            }

            Dictionary<int, decimal> aportesRegularesEditados = new();
            Dictionary<string, Dictionary<int, decimal>> aportesRegularesEditadosPorPessoa = new();
            try
            {
                var aporteEdits = (await _historicoAporteRepo.GetByPlanejamentoIdAsync(id)) ?? Enumerable.Empty<HistoricoAporte>();
                aportesRegularesEditados = aporteEdits
                    .Where(a => string.IsNullOrEmpty(a.ParticipanteId))
                    .GroupBy(a => a.Mes)
                    .ToDictionary(g => g.Key, g => g.OrderBy(a => a.EditadoEm).Last().ValorEditado);

                aportesRegularesEditadosPorPessoa = aporteEdits
                    .Where(a => !string.IsNullOrEmpty(a.ParticipanteId))
                    .GroupBy(a => a.ParticipanteId)
                    .ToDictionary(
                        g => g.Key,
                        g => g.GroupBy(a => a.Mes).ToDictionary(g2 => g2.Key, g2 => g2.OrderBy(a => a.EditadoEm).Last().ValorEditado)
                    );
            }
            catch (Exception ex)
            {
                _logger?.LogWarning(ex, "Falha ao carregar histórico de aportes do plano {PlanoId}.", id);
            }

            var saldoIndividualTotal = participantesDoPlano.Sum(p => p.PatrimonioInicial?.Valor ?? 0);
            var valorJaGuardado = saldoIndividualTotal > 0
                ? saldoIndividualTotal
                : planejamento.ValorJaGuardado ?? 0m;

            Dictionary<string, List<GastoDetalhado>> todosGastos = new();
            try
            {
                var gastosList = (await _gastoDetalhadoRepo.GetByPlanejamentoIdAsync(id)) ?? Enumerable.Empty<GastoDetalhado>();
                todosGastos = gastosList
                    .Where(g => !string.IsNullOrEmpty(g.ParticipanteId))
                    .GroupBy(g => g.ParticipanteId!)
                    .ToDictionary(g => g.Key, g => g.ToList());
            }
            catch (Exception ex)
            {
                _logger?.LogWarning(ex, "Falha ao carregar gastos detalhados do plano {PlanoId}.", id);
            }

            var participanteDtos = new List<PessoaDraftDto>();
            foreach (var p in participantesDoPlano)
            {
                var valorInicial = p.PatrimonioInicial?.Valor ?? 0;
                var tipoInvParticipante = p.PatrimonioInicial != null
                    ? MapFonteToTipoInvestimento(p.PatrimonioInicial.Fonte, p.PatrimonioInicial.TipoInvestimento)
                    : null;

                var gastos = (!string.IsNullOrEmpty(p.Id) && todosGastos.TryGetValue(p.Id, out var g)) ? g : new List<GastoDetalhado>();

                participanteDtos.Add(new PessoaDraftDto
                {
                    Id = p.Id,
                    Nome = p.Nome ?? string.Empty,
                    Renda_mensal = p.RendaMensal,
                    Renda_complementar = p.RendaComplementar,
                    Gastos_mensais = p.GastosMensais,
                    Usar_gastos_detalhados = p.UsarGastosDetalhados,
                    Gastos_detalhados = gastos.Select(g2 => new GastoDetalhadoDraftDto
                    {
                        Id = g2.Id,
                        Nome = g2.Nome ?? string.Empty,
                        Valor = g2.Valor,
                        Categoria = g2.Categoria ?? string.Empty,
                    }).ToList(),
                    Aporte_mensal = p.AporteMensal,
                    Meta_individual = p.MetaIndividual ?? 0m,
                    DiaAporte = p.DiaAporte ?? 5,
                    ValorInicial = valorInicial,
                    TipoInvestimento = tipoInvParticipante,
                    ValorAtual = p.ValorAtual,
                    DataValorAtual = p.DataValorAtual?.ToString("yyyy-MM-dd"),
                });
            }

            return new PlanoDraftDto
            {
                Id = planejamento.Id,
                SessionId = planejamento.SessionId,
                UsuarioId = planejamento.UsuarioId,
                Objetivo = new ObjetivoDraftDto
                {
                    ValorImovel = planejamento.ValorImovel ?? 0m,
                    PercentualEntrada = planejamento.PercentualEntrada ?? 0m,
                    PercentualCustosExtras = planejamento.PercentualCustosExtras ?? 0m,
                    MetaGeral = planejamento.MetaGeral ?? 0m,
                    ValorJaGuardado = valorJaGuardado,
                    TaxaCdiAnual = planejamento.TaxaCdiAnual ?? 0m,
                    PercentualCdi = planejamento.PercentualCdi ?? 0m,
                    PrazoMaxMeses = planejamento.PrazoMaxMeses ?? 0,
                    DataInicio = planejamento.DataInicio?.ToString("yyyy-MM-dd"),
                    NomePlano = string.IsNullOrWhiteSpace(planejamento.NomePlano) ? "Imóvel" : planejamento.NomePlano,
                    TipoInvestimento = planejamento.TipoInvestimento,
                    Estado = planejamento.Estado,
                    Cidade = planejamento.Cidade,
                },
                Pessoas = participanteDtos,
                BancoEscolhido = !string.IsNullOrEmpty(planejamento.BancoEscolhidoId)
                    ? new BancoDraftDto
                    {
                        Id = planejamento.BancoEscolhidoId,
                        Nome = planejamento.BancoEscolhidoNome ?? string.Empty,
                        Taxa = planejamento.BancoEscolhidoTaxa ?? 0,
                    }
                    : null,
                AportesExtras = aportesExtras.Select(a => new AporteExtraDraftDto
                {
                    Data = a.Data.ToString("yyyy-MM-dd"),
                    Valor = a.Valor,
                    Origem = a.Origem ?? string.Empty,
                    PessoaId = a.ParticipanteId,
                    PessoaNome = !string.IsNullOrEmpty(a.ParticipanteId)
                        ? participantesDoPlano.FirstOrDefault(p => p.Id == a.ParticipanteId)?.Nome?.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault()
                        : null,
                    Tipo = string.IsNullOrWhiteSpace(a.Tipo) ? "Aporte" : a.Tipo,
                    Motivo = a.Motivo,
                    Revertido = a.Revertido == true,
                    RevertidoEm = a.RevertidoEm?.ToString("yyyy-MM-dd"),
                }).ToList(),
                AportesRegularesEditados = aportesRegularesEditados,
                AportesRegularesEditadosPorPessoa = aportesRegularesEditadosPorPessoa,
                MesesConcluidos = planejamento.MesesConcluidos ?? new List<int>(),
            };
        }

        private async Task<Planejamento?> GetPlanoPreferencialDoUsuarioAsync(string usuarioId)
        {
            var planos = await _planejamentoRepo.GetAllByUsuarioIdAsync(usuarioId);
            foreach (var plano in planos)
            {
                if ((await _participanteRepo.ResolverDoPlanoAsync(plano)).Count > 0)
                    return plano;
            }

            return planos.FirstOrDefault();
        }

        private static DateTime? ParseCheckpointDate(string? value)
        {
            return DateTime.TryParseExact(
                value,
                "yyyy-MM-dd",
                System.Globalization.CultureInfo.InvariantCulture,
                System.Globalization.DateTimeStyles.None,
                out var parsed)
                ? parsed
                : null;
        }

        private static bool TryParseDateInvariant(string value, out DateTime parsed)
        {
            if (DateTime.TryParseExact(
                value,
                "yyyy-MM-dd",
                System.Globalization.CultureInfo.InvariantCulture,
                System.Globalization.DateTimeStyles.None,
                out parsed))
            {
                return true;
            }

            return DateTime.TryParse(
                value,
                System.Globalization.CultureInfo.InvariantCulture,
                System.Globalization.DateTimeStyles.AssumeUniversal | System.Globalization.DateTimeStyles.AdjustToUniversal,
                out parsed);
        }

        private static void PruneIdleLocks(System.Collections.Concurrent.ConcurrentDictionary<string, SemaphoreSlim> dict)
        {
            if (dict.Count <= 500) return;

            foreach (var kvp in dict)
            {
                if (kvp.Value.CurrentCount == 1)
                {
                    dict.TryRemove(kvp.Key, out _);
                }
            }
        }

        private static FonteSaldo MapTipoInvestimentoToFonte(string? tipo)
        {
            return tipo?.ToLowerInvariant() switch
            {
                "poupanca" => FonteSaldo.Poupanca,
                "cdb_100" => FonteSaldo.RendaFixa,
                "cdb_120" => FonteSaldo.RendaFixa,
                "tesouro_selic" => FonteSaldo.RendaFixa,
                "lci_lca" => FonteSaldo.RendaFixa,
                "fundo_di" => FonteSaldo.Investimento,
                "conta_corrente" => FonteSaldo.ContaCorrente,
                _ => FonteSaldo.Poupanca,
            };
        }

        private static string? MapFonteToTipoInvestimento(FonteSaldo fonte, string? tipoInvestimento = null)
        {
            if (!string.IsNullOrEmpty(tipoInvestimento))
                return tipoInvestimento;

            return fonte switch
            {
                FonteSaldo.Poupanca => "poupanca",
                FonteSaldo.RendaFixa => "cdb_100",
                FonteSaldo.RendaVariavel => "manual",
                FonteSaldo.Investimento => "fundo_di",
                FonteSaldo.ContaCorrente => "conta_corrente",
                FonteSaldo.Outros => "manual",
                _ => null,
            };
        }
    }
}
