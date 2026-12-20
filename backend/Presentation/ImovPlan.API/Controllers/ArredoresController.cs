using System.Collections.Generic;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using ImovPlan.Application.Services.Interfaces;
using ImovPlan.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.RateLimiting;
using System.Linq;
using System;

namespace ImovPlan.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class ArredoresController : ControllerBase
    {
        private static readonly HashSet<string> CategoriasPermitidas = new(StringComparer.OrdinalIgnoreCase)
        {
            "mercado",
            "farmacia",
            "escola",
            "padaria",
            "parque",
            "hospital"
        };

        private readonly IPontoInteresseService _pontoInteresseService;

        public ArredoresController(IPontoInteresseService pontoInteresseService)
        {
            _pontoInteresseService = pontoInteresseService;
        }

        [HttpGet("pontos-interesse")]
        public async Task<ActionResult<IEnumerable<PontoInteresse>>> GetPontosInteresse(
            [FromQuery] double? lat,
            [FromQuery] double? lng,
            [FromQuery] double raio = 2000,
            [FromQuery] string categorias = "mercado,farmacia,escola,padaria,parque,hospital")
        {
            if (!lat.HasValue || !lng.HasValue)
            {
                return BadRequest("Latitude e Longitude são obrigatórios.");
            }

            if (double.IsNaN(lat.Value) || double.IsInfinity(lat.Value) || lat.Value < -90 || lat.Value > 90)
            {
                return BadRequest("Latitude inválida. Deve estar entre -90 e 90.");
            }

            if (double.IsNaN(lng.Value) || double.IsInfinity(lng.Value) || lng.Value < -180 || lng.Value > 180)
            {
                return BadRequest("Longitude inválida. Deve estar entre -180 e 180.");
            }

            if (double.IsNaN(raio) || double.IsInfinity(raio) || raio <= 0 || raio > 50000)
            {
                return BadRequest("O raio deve estar entre 1 e 50000 metros.");
            }

            if ((categorias ?? string.Empty).Length > 200)
                return BadRequest("Categorias deve ter no máximo 200 caracteres.");

            var cats = (categorias ?? string.Empty).Split(',', System.StringSplitOptions.RemoveEmptyEntries | System.StringSplitOptions.TrimEntries);
            if (cats.Length == 0 || cats.Any(c => !CategoriasPermitidas.Contains(c)))
                return BadRequest("Categorias inválidas. Use mercado, farmacia, escola, padaria, parque ou hospital.");

            var resultados = await _pontoInteresseService.BuscarPontosInteresseAsync(lat.Value, lng.Value, raio, cats);

            return Ok(resultados);
        }

        [HttpPost("avaliar-regiao")]
        [EnableRateLimiting("ia")]
        public async Task<ActionResult<string>> AvaliarRegiao(
            [FromServices] IAiConsultingService aiService,
            [FromBody] ImovPlan.Application.DTOs.AvaliacaoRegiaoRequestDto dto)
        {
            var locaisSanitizados = (dto.PrincipaisLocais ?? new List<string>())
                .Where(loc => !string.IsNullOrWhiteSpace(loc))
                .Take(10)
                .Select(loc =>
                {
                    var limpo = System.Text.RegularExpressions.Regex.Replace(loc, @"[\r\n\t]", " ");
                    return limpo.Length > 60 ? limpo.Substring(0, 60) : limpo;
                })
                .ToList();

            var prompt = $@"Você é um consultor imobiliário especialista no Brasil.
Eu estou analisando uma rua para possivelmente comprar uma casa ou apartamento. Num raio de 2km, encontrei:
- {dto.QuantidadeMercados} mercados
- {dto.QuantidadeFarmacias} farmácias
- {dto.QuantidadeEscolas} escolas
- {dto.QuantidadeHospitais} hospitais/clínicas
- {dto.QuantidadeParques} parques

Alguns dos principais locais encontrados são: {string.Join(", ", locaisSanitizados)}.

Com base nisso, escreva uma avaliação rápida (em 1 parágrafo animado e direto) sobre a infraestrutura e conveniência dessa região para um casal morar. Destaque se é bem servida ou se falta algo.";

            var respostaAi = await aiService.GetAvaliacaoRegiaoAsync(prompt);
            return Ok(new { avaliacao = respostaAi });
        }
    }
}
