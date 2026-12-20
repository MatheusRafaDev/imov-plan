using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using System.Linq;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Caching.Memory;
using ImovPlan.API.Extensions;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using ImovPlan.Application.Services.Interfaces;

namespace ImovPlan.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class PlanejamentoController : ControllerBase
    {
        private readonly IPlanejamentoRepository _planejamentoRepository;
        private readonly ICalculoFinanceiroService _calculoService;
        private readonly IParticipanteRepository _participanteRepository;
        private readonly IAporteExtraRepository _aporteExtraRepository;
        private readonly IParametrosFinanceirosRepository _parametrosRepo;
        private readonly IMemoryCache _cache;

        public PlanejamentoController(
            IPlanejamentoRepository planejamentoRepository,
            ICalculoFinanceiroService calculoService,
            IParticipanteRepository participanteRepository,
            IAporteExtraRepository aporteExtraRepository,
            IParametrosFinanceirosRepository parametrosRepo,
            IMemoryCache cache)
        {
            _planejamentoRepository = planejamentoRepository;
            _calculoService = calculoService;
            _participanteRepository = participanteRepository;
            _aporteExtraRepository = aporteExtraRepository;
            _parametrosRepo = parametrosRepo;
            _cache = cache;
        }

        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            var usuarioId = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioId))
                return Unauthorized(new { message = "Não autorizado." });

            var planejamentos = await _planejamentoRepository.GetAllByUsuarioIdAsync(usuarioId);
            return Ok(planejamentos);
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetById(string id)
        {
            var usuarioId = User.GetUsuarioId();
            var planejamento = await _planejamentoRepository.GetByIdAsync(id);
            if (planejamento == null || string.IsNullOrEmpty(usuarioId) || planejamento.UsuarioId != usuarioId)
                return NotFound(new { message = "Não encontrado." });

            return Ok(planejamento);
        }

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] Planejamento planejamento)
        {
            var usuarioId = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioId))
                return BadRequest(new { message = "Usuário autenticado inválido." });

            planejamento.UsuarioId = usuarioId;
            planejamento.SessionId = null;
            planejamento.Status = planejamento.Status ?? "Draft";
            // Nunca confiar em ParticipantesIds fornecidos pelo cliente (previne IDOR/Mass Assignment)
            planejamento.ParticipantesIds = new List<string>();

            var created = await _planejamentoRepository.CreateAsync(planejamento);

            var parametros = await _parametrosRepo.GetAtivoAsync();
            var valorImovel = created.ValorImovel ?? 0m;
            var percentualEntrada = created.PercentualEntrada ?? 0m;
            var percentualCustosExtras = created.PercentualCustosExtras ?? 0m;
            var valorEntrada = _calculoService.CalcularEntrada(valorImovel, percentualEntrada);
            var totalNecessario = created.MetaGeral.GetValueOrDefault() > 0m
                ? created.MetaGeral!.Value
                : valorEntrada + (valorImovel * percentualCustosExtras / 100m);

            created.CustosCompra = new CustosCompra
            {
                ValorEntrada = valorEntrada,
                TotalNecessario = totalNecessario,
                CustoITBI = valorImovel * parametros.CustoItbiPadrao,
                CustoEscritura = valorImovel * parametros.CustoEscrituraPadrao,
                CustoRegistro = valorImovel * parametros.CustoRegistroPadrao,
                CalculadoEm = System.DateTime.UtcNow,
            };

            await _planejamentoRepository.UpdateAsync(created.Id, created);
            _cache.Remove(PlanoController.GetPlanosCacheKey(usuarioId));
            _cache.Remove(SimulacaoController.GetUltimasSimulacoesCacheKey(usuarioId));

            return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> Update(string id, [FromBody] Planejamento planejamento)
        {
            var usuarioId = User.GetUsuarioId();
            var existing = await _planejamentoRepository.GetByIdAsync(id);
            if (existing == null || string.IsNullOrEmpty(usuarioId) || existing.UsuarioId != usuarioId)
                return NotFound(new { message = "Não encontrado." });

            // Preserve proprietário e participantes reais do plano (previne IDOR/Mass Assignment)
            planejamento.UsuarioId = existing.UsuarioId;
            planejamento.SessionId = existing.SessionId;
            planejamento.ParticipantesIds = existing.ParticipantesIds ?? new List<string>();

            var parametros = await _parametrosRepo.GetAtivoAsync();
            var valorImovel = planejamento.ValorImovel ?? 0m;
            var percentualEntrada = planejamento.PercentualEntrada ?? 0m;
            var percentualCustosExtras = planejamento.PercentualCustosExtras ?? 0m;
            var valorEntrada = _calculoService.CalcularEntrada(valorImovel, percentualEntrada);
            var totalNecessario = planejamento.MetaGeral.GetValueOrDefault() > 0m
                ? planejamento.MetaGeral!.Value
                : valorEntrada + (valorImovel * percentualCustosExtras / 100m);

            planejamento.CustosCompra = new CustosCompra
            {
                ValorEntrada = valorEntrada,
                TotalNecessario = totalNecessario,
                CustoITBI = valorImovel * parametros.CustoItbiPadrao,
                CustoEscritura = valorImovel * parametros.CustoEscrituraPadrao,
                CustoRegistro = valorImovel * parametros.CustoRegistroPadrao,
                CalculadoEm = System.DateTime.UtcNow,
            };

            await _planejamentoRepository.UpdateAsync(id, planejamento);
            _cache.Remove(PlanoController.GetPlanosCacheKey(usuarioId));
            _cache.Remove(SimulacaoController.GetUltimasSimulacoesCacheKey(usuarioId));
            _cache.Remove(SimulacaoController.GetUltimaSimulacaoCacheKey(usuarioId, id));

            return NoContent();
        }

        [HttpGet("{id}/diagnostico")]
        public async Task<IActionResult> GetDiagnostico(string id)
        {
            var usuarioId = User.GetUsuarioId();
            var planejamento = await _planejamentoRepository.GetByIdAsync(id);
            if (planejamento == null || string.IsNullOrEmpty(usuarioId) || planejamento.UsuarioId != usuarioId)
                return NotFound(new { message = "Não encontrado." });

            var participantes = (await _participanteRepository.ResolverDoPlanoAsync(planejamento)).ToList();

            // Get totalNecessario from CustosCompra subdocument
            var totalNecessario = planejamento.CustosCompra?.TotalNecessario ?? 0m;

            // Calculate ValorJaGuardado from Participante.PatrimonioInicial
            var valorJaGuardado = participantes.Sum(p => p.PatrimonioInicial?.Valor ?? 0);

            // Fetch AportesExtras líquidos (exclui revertidos e subtrai retiradas)
            var aportesExtras = await _aporteExtraRepository.GetByPlanejamentoIdAsync(id);
            var aportesExtrasLiquido = aportesExtras
                .Where(a => a.Revertido != true)
                .Sum(a => string.Equals(a.Tipo, "retirada", StringComparison.OrdinalIgnoreCase) ? -a.Valor : a.Valor);
            var aportesExtrasTotal = Math.Max(0m, valorJaGuardado + aportesExtrasLiquido);

            var diagnostico = _calculoService.CalcularDiagnostico(participantes, totalNecessario, aportesExtrasTotal);
            return Ok(diagnostico);
        }

        [HttpPost("{id}/aportes-extras")]
        public async Task<IActionResult> AddAporteExtra(string id, [FromBody] AporteExtra aporte)
        {
            var usuarioId = User.GetUsuarioId();
            var planejamento = await _planejamentoRepository.GetByIdAsync(id);
            if (planejamento == null || string.IsNullOrEmpty(usuarioId) || planejamento.UsuarioId != usuarioId)
                return NotFound(new { message = "Não encontrado." });

            aporte.PlanejamentoId = id;
            var created = await _aporteExtraRepository.AddAsync(aporte);
            _cache.Remove(SimulacaoController.GetUltimasSimulacoesCacheKey(usuarioId));
            _cache.Remove(SimulacaoController.GetUltimaSimulacaoCacheKey(usuarioId, id));
            return Ok(created);
        }
    }
}
