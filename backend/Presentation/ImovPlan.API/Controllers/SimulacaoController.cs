using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Caching.Memory;
using ImovPlan.API.Extensions;
using ImovPlan.Application.DTOs;
using ImovPlan.Domain.Interfaces;
using ImovPlan.Application.Services.Interfaces;
using ImovPlan.Domain.Entities;

namespace ImovPlan.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class SimulacaoController : ControllerBase
    {
        private readonly ISimulacaoService _simulacaoService;
        private readonly IPlanejamentoRepository _planejamentoRepository;
        private readonly IHistoricoSimulacaoRepository _historicoRepository;
        private readonly IMemoryCache _cache;
        private readonly Microsoft.Extensions.Logging.ILogger<SimulacaoController> _logger;

        public static string GetUltimaSimulacaoCacheKey(string usuarioId, string planoId) =>
            $"ultima_simulacao_{usuarioId}_{planoId}";

        public SimulacaoController(
            ISimulacaoService simulacaoService,
            IPlanejamentoRepository planejamentoRepository,
            IHistoricoSimulacaoRepository historicoRepository,
            IMemoryCache cache,
            Microsoft.Extensions.Logging.ILogger<SimulacaoController> logger)
        {
            _simulacaoService = simulacaoService;
            _planejamentoRepository = planejamentoRepository;
            _historicoRepository = historicoRepository;
            _cache = cache;
            _logger = logger;
        }

        /// <summary>
        /// GET /api/simulacao/{planoId}/ultima — Retorna a última simulação salva no banco com evolução mensal
        /// </summary>
        [HttpGet("{planoId}/ultima")]
        public async Task<IActionResult> GetUltimaSimulacao(string planoId)
        {
            try
            {
                var usuarioId = User.GetUsuarioId();
                if (string.IsNullOrEmpty(usuarioId))
                    return Unauthorized(new { message = "Não autorizado." });

                // SEMPRE valida propriedade do plano ANTES de consultar o cache (evita IDOR)
                var planejamento = await _planejamentoRepository.GetByIdAsync(planoId);
                if (planejamento == null || planejamento.UsuarioId != usuarioId)
                    return NotFound(new { message = "Planejamento não encontrado" });

                var cacheKey = GetUltimaSimulacaoCacheKey(usuarioId, planoId);
                if (_cache.TryGetValue(cacheKey, out SimulacaoResultDto? cachedDto) && cachedDto != null)
                {
                    return Ok(cachedDto);
                }

                var ultimoRegistro = await _historicoRepository.GetUltimoByPlanejamentoIdAsync(planoId);
                if (ultimoRegistro == null)
                    return NoContent();

                var evolucao = await _historicoRepository.GetEvolucaoBySimulacaoIdAsync(ultimoRegistro.Id);

                var result = MapToDto(ultimoRegistro, evolucao);
                _cache.Set(cacheKey, result, TimeSpan.FromMinutes(5));
                return Ok(result);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Erro ao recuperar última simulação do plano {PlanoId}", planoId);
                return StatusCode(500, new { message = "Erro ao recuperar última simulação." });
            }
        }

        /// <summary>
        /// POST /api/simulacao/{planoId}/calcular — Recalcula do zero e retorna + salva
        /// </summary>
        [HttpPost("{planoId}/calcular")]
        public async Task<IActionResult> CalcularSimulacao(string planoId, [FromBody] SimulacaoRequestDto request)
        {
            try
            {
                var usuarioId = User.GetUsuarioId();
                var planejamento = await _planejamentoRepository.GetByIdAsync(planoId);
                if (planejamento == null || string.IsNullOrEmpty(usuarioId) || planejamento.UsuarioId != usuarioId)
                    return NotFound(new { message = "Planejamento não encontrado" });

                // Clona o planejamento para aplicar overrides temporários sem risco de mutação no banco
                var simPlanejamento = new Planejamento
                {
                    Id = planejamento.Id,
                    NomePlano = planejamento.NomePlano,
                    ValorImovel = planejamento.ValorImovel,
                    PercentualEntrada = planejamento.PercentualEntrada,
                    PercentualCustosExtras = planejamento.PercentualCustosExtras,
                    ValorJaGuardado = planejamento.ValorJaGuardado,
                    PrazoMaxMeses = planejamento.PrazoMaxMeses,
                    TaxaCdiAnual = planejamento.TaxaCdiAnual,
                    PercentualCdi = planejamento.PercentualCdi,
                    DataInicio = planejamento.DataInicio,
                    TipoInvestimento = planejamento.TipoInvestimento,
                    ParticipantesIds = planejamento.ParticipantesIds != null ? new List<string>(planejamento.ParticipantesIds) : new List<string>(),
                    UsuarioId = planejamento.UsuarioId,
                    CustosCompra = planejamento.CustosCompra
                };

                if (request.ValorJaGuardado.HasValue && request.ValorJaGuardado.Value >= 0m)
                    simPlanejamento.ValorJaGuardado = request.ValorJaGuardado.Value;

                if (request.ValorImovel.HasValue && request.ValorImovel.Value > 0m)
                    simPlanejamento.ValorImovel = request.ValorImovel.Value;

                if (request.PercentualEntrada.HasValue && request.PercentualEntrada.Value >= 0m)
                    simPlanejamento.PercentualEntrada = request.PercentualEntrada.Value;

                if (request.PercentualCustosExtras.HasValue && request.PercentualCustosExtras.Value >= 0m)
                    simPlanejamento.PercentualCustosExtras = request.PercentualCustosExtras.Value;

                if (request.PrazoMaxMeses.HasValue && request.PrazoMaxMeses.Value > 0)
                    simPlanejamento.PrazoMaxMeses = request.PrazoMaxMeses.Value;

                if (!string.IsNullOrWhiteSpace(request.TipoInvestimento))
                    simPlanejamento.TipoInvestimento = request.TipoInvestimento.Trim();

                if (!string.IsNullOrEmpty(request.DataInicio))
                {
                    if (DateTime.TryParseExact(request.DataInicio, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var dtExact))
                        simPlanejamento.DataInicio = dtExact;
                    else if (DateTime.TryParse(request.DataInicio, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var dtInicio))
                        simPlanejamento.DataInicio = dtInicio;
                }

                var totalNecessario = simPlanejamento.CustosCompra?.TotalNecessario ?? 0m;
                if (simPlanejamento.ValorImovel.HasValue && (simPlanejamento.PercentualEntrada.HasValue || simPlanejamento.PercentualCustosExtras.HasValue))
                {
                    var entrada = (simPlanejamento.ValorImovel.Value * (simPlanejamento.PercentualEntrada ?? 20m)) / 100m;
                    var extras = (simPlanejamento.ValorImovel.Value * (simPlanejamento.PercentualCustosExtras ?? 0m)) / 100m;
                    totalNecessario = entrada + extras;
                }

                await _simulacaoService.ExecutarSimulacaoAsync(
                    request,
                    simPlanejamento,
                    totalNecessario,
                    origem: "manual");

                // Buscar o registro completo que foi salvo
                var ultimoRegistro = await _historicoRepository.GetUltimoByPlanejamentoIdAsync(planoId);
                if (ultimoRegistro == null)
                    return StatusCode(500, new { message = "Erro ao salvar simulação" });

                var evolucao = await _historicoRepository.GetEvolucaoBySimulacaoIdAsync(ultimoRegistro.Id);
                var result = MapToDto(ultimoRegistro, evolucao);

                // Atualiza o cache da última simulação escopado por usuário + plano
                _cache.Set(GetUltimaSimulacaoCacheKey(usuarioId, planoId), result, TimeSpan.FromMinutes(5));

                return Ok(result);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Erro inesperado ao calcular simulacao do plano {PlanoId}. Excecao completa: {ExceptionDetails}", planoId, ex.ToString());
                return StatusCode(500, new { message = "Erro ao calcular simulacao." });
            }
        }

        private static SimulacaoResultDto MapToDto(HistoricoSimulacao h, IEnumerable<EvolucaoMensalSimulacao> evolucao)
        {
            return new SimulacaoResultDto
            {
                Id = h.Id,
                PlanejamentoId = h.PlanejamentoId,
                GeradoEm = h.GeradoEm,
                Origem = h.Origem,
                Versao = h.Versao,
                ValorImovel = h.ValorImovel,
                TotalNecessario = h.TotalNecessario,
                ValorJaGuardado = h.ValorJaGuardado,
                AporteMensalTotal = h.AporteMensalTotal,
                TaxaCdiAnual = h.TaxaCdiAnual,
                PercentualCdi = h.PercentualCdi,
                TipoInvestimento = h.TipoInvestimento,
                MesesParaAtingir = h.MesesParaAtingir,
                DataPrevistaAlvo = h.DataPrevistaAlvo,
                TotalInvestido = h.TotalInvestido,
                TotalRetirado = h.TotalRetirado,
                TotalAcumulado = h.TotalAcumulado,
                LucroLiquido = h.LucroLiquido,
                AtingiuMeta = h.AtingiuMeta,
                Falta = h.Falta,
                DetalhesMensais = evolucao?.Select(e => new DetalheMensalDto
                {
                    Mes = e.Mes,
                    DataReferencia = e.DataReferencia,
                    AporteMensal = e.AporteMensal,
                    AportesExtras = e.AportesExtras,
                    Retiradas = e.Retiradas,
                    RendimentoBruto = e.RendimentoBruto,
                    Imposto = e.Imposto,
                    RendimentoLiquido = e.RendimentoLiquido,
                    TotalAcumulado = e.TotalAcumulado,
                    Participantes = e.Participantes?.Select(p => new EvolucaoMensalParticipanteDto
                    {
                        ParticipanteId = p.ParticipanteId,
                        Nome = p.Nome ?? string.Empty,
                        AporteMensal = p.AporteMensal,
                        AportesExtras = p.AportesExtras,
                        RendimentoLiquido = p.RendimentoLiquido,
                        Saldo = p.Saldo
                    }).ToList() ?? new List<EvolucaoMensalParticipanteDto>()
                }).ToList() ?? new List<DetalheMensalDto>(),
                ParticipantesSnapshot = h.ParticipantesSnapshot?.Select(p => new ParticipanteSnapshotDto
                {
                    ParticipanteId = p.ParticipanteId,
                    Nome = p.Nome ?? string.Empty,
                    AporteMensal = p.AporteMensal,
                    ValorInicial = p.ValorInicial,
                    SobraMensal = p.SobraMensal,
                    DiaAporte = p.DiaAporte,
                }).ToList() ?? new List<ParticipanteSnapshotDto>(),
                AportesExtrasSnapshot = h.AportesExtrasSnapshot?.Select(a => new AporteExtraSnapshotDto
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
                }).ToList() ?? new List<AporteExtraSnapshotDto>(),
            };
        }
    }
}
