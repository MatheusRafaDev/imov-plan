using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using System.Linq;
using System.Threading;
using MongoDB.Bson;
using ImovPlan.Application.DTOs;
using ImovPlan.Application.Services.Interfaces;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Enums;
using ImovPlan.Domain.Interfaces;

using Microsoft.Extensions.Logging;

namespace ImovPlan.Application.Services
{
    public partial class PlanejamentoService : IPlanoService
    {
        private readonly IPlanejamentoRepository _planejamentoRepo;
        private readonly IParticipanteRepository _participanteRepo;
        private readonly IAporteExtraRepository _aporteExtraRepo;
        private readonly IHistoricoAporteRepository _historicoAporteRepo;
        private readonly IGastoDetalhadoRepository _gastoDetalhadoRepo;
        private readonly IParametrosFinanceirosRepository _parametrosRepo;
        private readonly IHistoricoSimulacaoRepository _historicoSimulacaoRepo;
        private readonly ILogger<PlanejamentoService>? _logger;

        private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, SemaphoreSlim> _locks = new();
        private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, SemaphoreSlim> _userDraftLocks = new();

        public PlanejamentoService(
            IPlanejamentoRepository planejamentoRepo,
            IParticipanteRepository participanteRepo,
            IAporteExtraRepository aporteExtraRepo,
            IHistoricoAporteRepository historicoAporteRepo,
            IGastoDetalhadoRepository gastoDetalhadoRepo,
            IParametrosFinanceirosRepository parametrosRepo,
            IHistoricoSimulacaoRepository historicoSimulacaoRepo,
            ILogger<PlanejamentoService>? logger = null)
        {
            _planejamentoRepo = planejamentoRepo;
            _participanteRepo = participanteRepo;
            _aporteExtraRepo = aporteExtraRepo;
            _historicoAporteRepo = historicoAporteRepo;
            _gastoDetalhadoRepo = gastoDetalhadoRepo;
            _parametrosRepo = parametrosRepo;
            _historicoSimulacaoRepo = historicoSimulacaoRepo;
            _logger = logger;
        }



        public async Task<PlanoDraftDto?> GetDraftByUsuarioIdAsync(string usuarioId)
        {
            try
            {
                var planejamento = await GetPlanoPreferencialDoUsuarioAsync(usuarioId);
                if (planejamento == null) return null;

                return await BuildDraftDtoAsync(planejamento);
            }
            catch (Exception ex)
            {
                _logger?.LogError(ex, "Erro ao obter draft para o usuário {UsuarioId}", usuarioId);
                throw;
            }
        }

        public async Task<List<PlanoResumoDto>> GetTodosResumosByUsuarioIdAsync(string usuarioId)
        {
            var planejamentos = await _planejamentoRepo.GetAllByUsuarioIdAsync(usuarioId);
            return planejamentos.Select(p => new PlanoResumoDto
            {
                Id = p.Id,
                NomePlano = string.IsNullOrWhiteSpace(p.NomePlano) ? "Imóvel" : p.NomePlano,
                ValorImovel = p.ValorImovel ?? 0m,
                PercentualEntrada = p.PercentualEntrada ?? 0m,
                MetaGeral = p.MetaGeral ?? 0m,
                PrazoMaxMeses = p.PrazoMaxMeses,
                Estado = p.Estado,
                Cidade = p.Cidade,
                Status = p.Status,
                CreatedAt = p.CreatedAt,
            }).ToList();
        }

        public async Task<ExportacaoUsuarioDto> ExportarDadosUsuarioAsync(string usuarioId)
        {
            var planejamentos = await _planejamentoRepo.GetAllByUsuarioIdAsync(usuarioId);
            var exportacao = new ExportacaoUsuarioDto
            {
                UsuarioId = usuarioId,
                ExportadoEm = DateTime.UtcNow,
            };

            foreach (var planejamento in planejamentos)
            {
                var simulacoes = (await _historicoSimulacaoRepo.GetAllByPlanejamentoIdAsync(planejamento.Id)).ToList();
                var evolucaoMensal = new List<EvolucaoMensalSimulacao>();

                foreach (var simulacao in simulacoes)
                {
                    evolucaoMensal.AddRange(await _historicoSimulacaoRepo.GetEvolucaoBySimulacaoIdAsync(simulacao.Id));
                }

                exportacao.Planos.Add(new ExportacaoPlanoDto
                {
                    Planejamento = planejamento,
                    Rascunho = await BuildDraftDtoAsync(planejamento),
                    HistoricoAportes = (await _historicoAporteRepo.GetByPlanejamentoIdAsync(planejamento.Id)).ToList(),
                    Simulacoes = simulacoes,
                    EvolucaoMensal = evolucaoMensal,
                });
            }

            return exportacao;
        }

        public async Task<PlanoDraftDto> CreateNewDraftForUserAsync(string usuarioId)
        {
            // Ao contrário de GetOrCreateDraftForUserAsync, aqui SEMPRE criamos um plano novo —
            // usado pela tela "Meus Planos" quando o usuário pede explicitamente um novo plano.
            var existentes = await _planejamentoRepo.GetAllByUsuarioIdAsync(usuarioId);
            var proximoNumero = existentes.Count + 1;

            var planejamento = new Planejamento
            {
                UsuarioId = usuarioId,
                Status = "Draft",
                NomePlano = existentes.Count == 0 ? "Imóvel" : $"Imóvel {proximoNumero}",
            };

            await _planejamentoRepo.CreateAsync(planejamento);
            return await BuildDraftDtoAsync(planejamento);
        }

        public async Task<bool> LinkPlanoToUserAsync(string id, string usuarioId, string? sessionId = null)
        {
            var planejamento = await _planejamentoRepo.GetByIdAsync(id);
            if (planejamento == null)
                return false;

            // Já pertence ao próprio usuário
            if (planejamento.UsuarioId == usuarioId)
                return true;

            // Só vincula planos "órfãos" (sem dono) para não sequestrar o plano de outro usuário.
            if (!string.IsNullOrEmpty(planejamento.UsuarioId))
                return false;

            // Se o plano possui SessionId associado, exigir correspondência exata de sessão
            if (!string.IsNullOrEmpty(planejamento.SessionId) &&
                !string.Equals(planejamento.SessionId, sessionId, StringComparison.Ordinal))
            {
                return false;
            }

            planejamento.UsuarioId = usuarioId;
            planejamento.SessionId = null;
            await _planejamentoRepo.UpdateAsync(id, planejamento);
            return true;
        }

        public async Task<bool> RenomearPlanoAsync(string id, string nome, string usuarioIdAutenticado)
        {
            if (string.IsNullOrWhiteSpace(nome))
                return false;

            var planejamento = await _planejamentoRepo.GetByIdAsync(id);
            if (planejamento == null || planejamento.UsuarioId != usuarioIdAutenticado)
                return false;

            planejamento.NomePlano = nome.Trim();
            await _planejamentoRepo.UpdateAsync(id, planejamento);
            return true;
        }

        public async Task<PlanoDraftDto> GetOrCreateDraftForUserAsync(string usuarioId)
        {
            // Lock por usuário evita corrida criando múltiplos drafts iniciais simultâneos.
            var userLock = _userDraftLocks.GetOrAdd(usuarioId, _ => new SemaphoreSlim(1, 1));
            await userLock.WaitAsync();
            try
            {
                var existing = await GetPlanoPreferencialDoUsuarioAsync(usuarioId);
                if (existing != null)
                {
                    return await BuildDraftDtoAsync(existing);
                }

                var planejamento = new Planejamento
                {
                    UsuarioId = usuarioId,
                    Status = "Draft"
                };

                await _planejamentoRepo.CreateAsync(planejamento);
                return await BuildDraftDtoAsync(planejamento);
            }
            finally
            {
                userLock.Release();
                PruneIdleLocks(_userDraftLocks);
            }
        }



        public async Task<bool> UpdateDraftAsync(string id, PlanoDraftDto draftDto, string usuarioIdAutenticado)
        {
            if (string.IsNullOrEmpty(usuarioIdAutenticado))
                return false;

            var semaphore = _locks.GetOrAdd(id, _ => new SemaphoreSlim(1, 1));
            await semaphore.WaitAsync();
            try
            {
                var existingPlanejamento = await _planejamentoRepo.GetByIdAsync(id);
                if (existingPlanejamento == null)
                    return false;

                if (existingPlanejamento.UsuarioId != usuarioIdAutenticado)
                    return false;

                // ── Map Planejamento fields ──
                if (draftDto.Objetivo != null)
                {
                    var o = draftDto.Objetivo;
                    existingPlanejamento.ValorImovel = o.ValorImovel;
                    existingPlanejamento.PercentualEntrada = o.PercentualEntrada;
                    existingPlanejamento.PercentualCustosExtras = o.PercentualCustosExtras;
                    existingPlanejamento.MetaGeral = o.MetaGeral;
                    existingPlanejamento.ValorJaGuardado = o.ValorJaGuardado;
                    existingPlanejamento.TaxaCdiAnual = o.TaxaCdiAnual;
                    existingPlanejamento.PercentualCdi = o.PercentualCdi;
                    existingPlanejamento.PrazoMaxMeses = o.PrazoMaxMeses;
                    existingPlanejamento.NomePlano = string.IsNullOrWhiteSpace(o.NomePlano) ? "Imóvel" : o.NomePlano.Trim();
                    existingPlanejamento.TipoInvestimento = o.TipoInvestimento;
                    existingPlanejamento.Estado = string.IsNullOrWhiteSpace(o.Estado) ? null : o.Estado.Trim().ToUpperInvariant();
                    existingPlanejamento.Cidade = string.IsNullOrWhiteSpace(o.Cidade) ? null : o.Cidade.Trim();

                    if (!string.IsNullOrEmpty(o.DataInicio))
                    {
                        if (TryParseDateInvariant(o.DataInicio, out var dt))
                            existingPlanejamento.DataInicio = dt;
                    }

                    // Update CustosCompra subdocument directly in Planejamento
                    var parametros = await _parametrosRepo.GetAtivoAsync();
                    var valorEntrada = o.ValorImovel * o.PercentualEntrada / 100m;
                    var custoItbiPadrao = parametros?.CustoItbiPadrao ?? 0m;
                    var custoEscrituraPadrao = parametros?.CustoEscrituraPadrao ?? 0m;
                    var custoRegistroPadrao = parametros?.CustoRegistroPadrao ?? 0m;
                    var custoITBI = o.ValorImovel * (custoItbiPadrao > 0m ? custoItbiPadrao : 0.02m);
                    var custoEscritura = o.ValorImovel * (custoEscrituraPadrao > 0m ? custoEscrituraPadrao : 0.01m);
                    var custoRegistro = o.ValorImovel * (custoRegistroPadrao > 0m ? custoRegistroPadrao : 0.005m);
                    var totalNecessario = o.MetaGeral > 0m
                        ? o.MetaGeral
                        : valorEntrada + (o.ValorImovel * o.PercentualCustosExtras / 100m);

                    if (existingPlanejamento.CustosCompra != null)
                    {
                        existingPlanejamento.CustosCompra.ValorEntrada = valorEntrada;
                        existingPlanejamento.CustosCompra.TotalNecessario = totalNecessario;
                        existingPlanejamento.CustosCompra.CustoITBI = custoITBI;
                        existingPlanejamento.CustosCompra.CustoEscritura = custoEscritura;
                        existingPlanejamento.CustosCompra.CustoRegistro = custoRegistro;
                        existingPlanejamento.CustosCompra.CalculadoEm = DateTime.UtcNow;
                    }
                    else
                    {
                        existingPlanejamento.CustosCompra = new CustosCompra
                        {
                            ValorEntrada = valorEntrada,
                            TotalNecessario = totalNecessario,
                            CustoITBI = custoITBI,
                            CustoEscritura = custoEscritura,
                            CustoRegistro = custoRegistro,
                            CalculadoEm = DateTime.UtcNow,
                        };
                    }
                }

                // ── Map Banco Escolhido ──
                if (draftDto.BancoEscolhido != null)
                {
                    existingPlanejamento.BancoEscolhidoId = draftDto.BancoEscolhido.Id;
                    existingPlanejamento.BancoEscolhidoNome = draftDto.BancoEscolhido.Nome;
                    existingPlanejamento.BancoEscolhidoTaxa = draftDto.BancoEscolhido.Taxa;
                }

                // ── Map Monthly Tracking Data ──
                if (draftDto.MesesConcluidos != null)
                {
                    existingPlanejamento.MesesConcluidos = draftDto.MesesConcluidos;
                }

                // ── Upsert Participantes FIRST so temporary frontend IDs (e.g., "p1") map to persisted IDs ──
                var tempIdToRealId = new Dictionary<string, string>(StringComparer.Ordinal);
                var orphanIdToRealId = new Dictionary<string, string>(StringComparer.Ordinal);
                if (draftDto.Pessoas != null)
                {
                    var existingPlanParticipantes = (await _participanteRepo.GetByPlanejamentoIdAsync(id)).ToList();
                    var keptParticipanteIds = new List<string>();

                    for (int i = 0; i < draftDto.Pessoas.Count; i++)
                    {
                        var pDto = draftDto.Pessoas[i];
                        Participante? participante = null;

                        // 1. Tentar encontrar pelo Id exato (excluindo já mantidos para evitar duplicatas)
                        if (!string.IsNullOrEmpty(pDto.Id))
                            participante = existingPlanParticipantes.FirstOrDefault(p => p.Id == pDto.Id && !keptParticipanteIds.Contains(p.Id));

                        // 2. Fallback para IDs temporários do frontend (ex: 'p1') ou mismatch
                        if (participante == null && existingPlanParticipantes.Count > 0)
                        {
                            if (draftDto.Pessoas.Count == 1 && existingPlanParticipantes.Count == 1 && !keptParticipanteIds.Contains(existingPlanParticipantes[0].Id))
                            {
                                participante = existingPlanParticipantes[0];
                            }
                            else if (!string.IsNullOrWhiteSpace(pDto.Nome))
                            {
                                participante = existingPlanParticipantes.FirstOrDefault(p =>
                                    !keptParticipanteIds.Contains(p.Id) &&
                                    !string.IsNullOrEmpty(p.Nome) &&
                                    p.Nome.Equals(pDto.Nome, StringComparison.OrdinalIgnoreCase));
                            }
                        }

                        if (participante != null)
                        {
                            // Update existing participante fields
                            participante.Nome = pDto.Nome ?? string.Empty;
                            participante.RendaMensal = pDto.Renda_mensal;
                            participante.RendaComplementar = pDto.Renda_complementar;
                            participante.GastosMensais = pDto.Gastos_mensais;
                            participante.UsarGastosDetalhados = pDto.Usar_gastos_detalhados;
                            participante.SobraMensal = pDto.Renda_mensal + pDto.Renda_complementar - pDto.Gastos_mensais;
                            participante.AporteMensal = pDto.Aporte_mensal;
                            participante.MetaIndividual = pDto.Meta_individual;
                            participante.DiaAporte = pDto.DiaAporte ?? 5;
                            participante.ValorAtual = pDto.ValorAtual;
                            participante.DataValorAtual = ParseCheckpointDate(pDto.DataValorAtual);

                            // Update PatrimonioInicial subdocument directly in-place
                            if (pDto.ValorInicial > 0)
                            {
                                var tipoInvestimento = pDto.TipoInvestimento ?? draftDto.Objetivo?.TipoInvestimento;
                                var fonte = MapTipoInvestimentoToFonte(tipoInvestimento);
                                if (participante.PatrimonioInicial != null)
                                {
                                    participante.PatrimonioInicial.Valor = pDto.ValorInicial;
                                    participante.PatrimonioInicial.Fonte = fonte;
                                    participante.PatrimonioInicial.TipoInvestimento = tipoInvestimento;
                                    participante.PatrimonioInicial.RegistradoEm = DateTime.UtcNow;
                                }
                                else
                                {
                                    participante.PatrimonioInicial = new PatrimonioInicial
                                    {
                                        Valor = pDto.ValorInicial,
                                        Fonte = fonte,
                                        TipoInvestimento = tipoInvestimento,
                                        RegistradoEm = DateTime.UtcNow,
                                    };
                                }
                            }
                            else
                            {
                                participante.PatrimonioInicial = null;
                            }

                            await _participanteRepo.UpdateAsync(participante.Id, participante);
                            keptParticipanteIds.Add(participante.Id);
                        }
                        else
                        {
                            // Create new participante — NEVER trust client-supplied ObjectId for brand-new participant
                            participante = new Participante
                            {
                                Id = ObjectId.GenerateNewId().ToString(),
                                PlanejamentoId = id,
                                Nome = pDto.Nome ?? string.Empty,
                                RendaMensal = pDto.Renda_mensal,
                                RendaComplementar = pDto.Renda_complementar,
                                GastosMensais = pDto.Gastos_mensais,
                                UsarGastosDetalhados = pDto.Usar_gastos_detalhados,
                                SobraMensal = pDto.Renda_mensal + pDto.Renda_complementar - pDto.Gastos_mensais,
                                AporteMensal = pDto.Aporte_mensal,
                                MetaIndividual = pDto.Meta_individual,
                                DiaAporte = pDto.DiaAporte ?? 5,
                                ValorAtual = pDto.ValorAtual,
                                DataValorAtual = ParseCheckpointDate(pDto.DataValorAtual),
                            };

                            // Set PatrimonioInicial subdocument
                            if (pDto.ValorInicial > 0)
                            {
                                var tipoInvestimento = pDto.TipoInvestimento ?? draftDto.Objetivo?.TipoInvestimento;
                                var fonte = MapTipoInvestimentoToFonte(tipoInvestimento);
                                participante.PatrimonioInicial = new PatrimonioInicial
                                {
                                    Valor = pDto.ValorInicial,
                                    Fonte = fonte,
                                    TipoInvestimento = tipoInvestimento,
                                    RegistradoEm = DateTime.UtcNow,
                                };
                            }

                            await _participanteRepo.CreateAsync(participante);
                            keptParticipanteIds.Add(participante.Id);
                        }

                        if (!string.IsNullOrEmpty(pDto.Id))
                        {
                            tempIdToRealId[pDto.Id] = participante.Id;
                        }

                        // Replace GastosDetalhados for this participante (batch delete then batch insert)
                        await _gastoDetalhadoRepo.DeleteByParticipanteIdAsync(participante.Id);
                        if (pDto.Gastos_detalhados != null && pDto.Gastos_detalhados.Count > 0)
                        {
                            var gastosToAdd = pDto.Gastos_detalhados.Select(gDto => new GastoDetalhado
                            {
                                PlanejamentoId = id,
                                ParticipanteId = participante.Id,
                                Nome = gDto.Nome,
                                Valor = gDto.Valor,
                                Categoria = gDto.Categoria,
                            }).ToList();
                            await _gastoDetalhadoRepo.AddRangeAsync(gastosToAdd);
                        }
                    }

                    // Delete any participantes that were removed from the draft
                    var toDelete = existingPlanParticipantes.Where(p => !keptParticipanteIds.Contains(p.Id)).ToList();
                    foreach (var old in toDelete)
                    {
                        await _gastoDetalhadoRepo.DeleteByParticipanteIdAsync(old.Id);
                        await _participanteRepo.DeleteAsync(old.Id);
                    }

                    // Update planejamento reference list
                    existingPlanejamento.ParticipantesIds = keptParticipanteIds;

                    // Migra referências órfãs de IDs antigos quando existe exatamente
                    // uma pessoa atual sem edição e uma única referência órfã.
                    if (draftDto.AportesRegularesEditadosPorPessoa != null)
                    {
                        var editKeys = draftDto.AportesRegularesEditadosPorPessoa.Keys.ToList();
                        var orphanKeys = editKeys
                            .Where(key => !keptParticipanteIds.Contains(key) &&
                                          !tempIdToRealId.ContainsKey(key))
                            .ToList();
                        var mappedKeys = editKeys
                            .Select(key => tempIdToRealId.TryGetValue(key, out var realId) ? realId : key)
                            .Where(keptParticipanteIds.Contains)
                            .ToHashSet(StringComparer.Ordinal);
                        var unmatchedIds = keptParticipanteIds
                            .Where(id => !mappedKeys.Contains(id))
                            .ToList();

                        if (orphanKeys.Count == 1 && unmatchedIds.Count == 1)
                        {
                            orphanIdToRealId[orphanKeys[0]] = unmatchedIds[0];
                        }
                    }
                }

                string ResolveParticipanteId(string participanteId)
                {
                    if (tempIdToRealId.TryGetValue(participanteId, out var realId))
                        return realId;
                    if (orphanIdToRealId.TryGetValue(participanteId, out var migratedId))
                        return migratedId;
                    return participanteId;
                }

                // ── Map Aportes Extras → AporteExtraRepository (resolving temporary participant IDs) ──
                if (draftDto.AportesExtras != null)
                {
                    await _aporteExtraRepo.DeleteByPlanejamentoIdAsync(id);

                    var novasExtras = draftDto.AportesExtras.Select(a =>
                    {
                        var pessoaId = string.IsNullOrEmpty(a.PessoaId)
                            ? ""
                            : ResolveParticipanteId(a.PessoaId);

                        return new AporteExtra
                        {
                            PlanejamentoId = id,
                            ParticipanteId = pessoaId,
                            Data = !string.IsNullOrEmpty(a.Data) && TryParseDateInvariant(a.Data, out var d) ? d : DateTime.UtcNow,
                            Valor = a.Valor,
                            Origem = a.Origem,
                            Tipo = string.IsNullOrWhiteSpace(a.Tipo) ? "Aporte" : a.Tipo,
                            Motivo = a.Motivo,
                            Revertido = a.Revertido,
                            RevertidoEm = !string.IsNullOrEmpty(a.RevertidoEm) && TryParseDateInvariant(a.RevertidoEm, out var revDt) ? revDt : null,
                        };
                    }).ToList();
                    await _aporteExtraRepo.AddRangeAsync(novasExtras);
                }

                // ── Map AportesRegularesEditados + PorPessoa → HistoricoAporteRepository (selective deletion!) ──
                var historicoList = new List<HistoricoAporte>();

                if (draftDto.AportesRegularesEditados != null)
                {
                    await _historicoAporteRepo.DeleteGlobaisByPlanejamentoIdAsync(id);
                    historicoList.AddRange(draftDto.AportesRegularesEditados.Select(kvp => new HistoricoAporte
                    {
                        PlanejamentoId = id,
                        ParticipanteId = string.Empty,
                        Mes = kvp.Key,
                        ValorEditado = kvp.Value,
                        EditadoEm = DateTime.UtcNow,
                    }));
                }

                if (draftDto.AportesRegularesEditadosPorPessoa != null)
                {
                    await _historicoAporteRepo.DeletePorPessoaByPlanejamentoIdAsync(id);
                    foreach (var participanteKvp in draftDto.AportesRegularesEditadosPorPessoa)
                    {
                        if (participanteKvp.Value == null) continue;
                        var participanteId = ResolveParticipanteId(participanteKvp.Key);
                        historicoList.AddRange(participanteKvp.Value.Select(mesKvp => new HistoricoAporte
                        {
                            PlanejamentoId = id,
                            ParticipanteId = participanteId,
                            Mes = mesKvp.Key,
                            ValorEditado = mesKvp.Value,
                            EditadoEm = DateTime.UtcNow,
                        }));
                    }
                }

                if (historicoList.Count > 0)
                {
                    await _historicoAporteRepo.AddRangeAsync(historicoList);
                }

                await _planejamentoRepo.UpdateAsync(id, existingPlanejamento);
                return true;
            }
            catch (Exception ex)
            {
                _logger?.LogError(ex, "Erro ao atualizar rascunho do plano {PlanoId}: {Message}", id, ex.Message);
                throw;
            }
            finally
            {
                semaphore.Release();
                PruneIdleLocks(_locks);
            }
        }

        public async Task<PlanoDraftDto?> GetDraftAsync(string id, string usuarioIdAutenticado)
        {
            try
            {
                var planejamento = await _planejamentoRepo.GetByIdAsync(id);
                if (planejamento == null)
                    return null;

                if (string.IsNullOrEmpty(usuarioIdAutenticado) || planejamento.UsuarioId != usuarioIdAutenticado)
                    return null;

                return await BuildDraftDtoAsync(planejamento);
            }
            catch (Exception ex)
            {
                _logger?.LogError(ex, "Erro ao obter draft {PlanoId} para o usuário {UsuarioId}", id, usuarioIdAutenticado);
                throw;
            }
        }

        public async Task<bool> ConcluirPlanoAsync(string id, string usuarioId)
        {
            var planejamento = await _planejamentoRepo.GetByIdAsync(id);
            if (planejamento == null || planejamento.UsuarioId != usuarioId)
                return false;

            planejamento.Status = "Completed";
            await _planejamentoRepo.UpdateAsync(id, planejamento);
            return true;
        }

        public async Task DeleteAllUserDataAsync(string usuarioId)
        {
            // Usuário pode ter mais de um plano (feature de múltiplos planos) — apagar TODOS,
            // não só o mais recente, para não deixar planos órfãos ao excluir a conta.
            var planejamentos = await _planejamentoRepo.GetAllByUsuarioIdAsync(usuarioId);
            foreach (var planejamento in planejamentos)
            {
                await DeletePlanejamentoCascadeAsync(planejamento);
            }
        }

        public async Task<bool> DeletePlanoAsync(string id, string usuarioIdAutenticado)
        {
            var planejamento = await _planejamentoRepo.GetByIdAsync(id);
            if (planejamento == null)
                return false;

            if (string.IsNullOrEmpty(usuarioIdAutenticado) || planejamento.UsuarioId != usuarioIdAutenticado)
                return false;

            await DeletePlanejamentoCascadeAsync(planejamento);
            return true;
        }

        private async Task DeletePlanejamentoCascadeAsync(Planejamento planejamento)
        {
            var planejamentoId = planejamento.Id;
            // Remove gastos pelo plano antes dos participantes para também limpar
            // registros órfãos de saves antigos.
            await _gastoDetalhadoRepo.DeleteByPlanejamentoIdAsync(planejamentoId);

            // Deletar Participantes
            var participantes = await _participanteRepo.ResolverDoPlanoAsync(planejamento);
            foreach (var p in participantes)
            {
                await _participanteRepo.DeleteAsync(p.Id);
            }

            // Deletar AportesExtras
            await _aporteExtraRepo.DeleteByPlanejamentoIdAsync(planejamentoId);

            // Deletar HistoricoAportes
            await _historicoAporteRepo.DeleteByPlanejamentoIdAsync(planejamentoId);

            // Deletar todas as simulações e suas evoluções em lote
            await _historicoSimulacaoRepo.DeleteAllByPlanejamentoIdAsync(planejamentoId);

            // Deletar o Planejamento
            await _planejamentoRepo.DeleteAsync(planejamentoId);
            _locks.TryRemove(planejamentoId, out _);
        }
    }
}
