using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Caching.Memory;
using ImovPlan.API.Extensions;
using ImovPlan.Application.DTOs;
using ImovPlan.Application.Services.Interfaces;

namespace ImovPlan.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class PlanoController : ControllerBase
    {
        private readonly IPlanoService _planoService;
        private readonly IMemoryCache _cache;
        private readonly ILogger<PlanoController> _logger;
        private static readonly TimeSpan PlanosCacheDuration = TimeSpan.FromMinutes(30);

        public static string GetPlanosCacheKey(string usuarioId) =>
            $"planos_{usuarioId}";

        public PlanoController(IPlanoService planoService, IMemoryCache cache, ILogger<PlanoController> logger)
        {
            _planoService = planoService;
            _cache = cache;
            _logger = logger;
        }



        [HttpGet("user/{usuarioId}")]
        public async Task<IActionResult> GetDraftByUsuario(string usuarioId)
        {
            var usuarioIdClaim = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioIdClaim))
                return Unauthorized(new { message = "Não autorizado." });

            // Retorna Forbid (403) em vez de NotFound para mismatch de userId.
            // NotFound induziria o frontend a criar um novo plano quando na verdade
            // é um problema de autorização (IDs não coincidem).
            if (!usuarioIdClaim.Equals(usuarioId, StringComparison.OrdinalIgnoreCase))
                return Forbid();

            var draft = await _planoService.GetDraftByUsuarioIdAsync(usuarioId);
            if (draft == null)
                return NoContent(); // Usuário existe mas ainda não tem plano — frontend trata como "criar novo"

            return Ok(draft);
        }

        [HttpPost("draft-for-user")]
        public async Task<IActionResult> GetOrCreateDraftForUser([FromQuery] string usuarioId)
        {
            var usuarioIdClaim = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioIdClaim))
                return Unauthorized(new { message = "Não autorizado." });

            // Retorna Forbid (403) em vez de NotFound para mismatch de userId.
            if (!usuarioIdClaim.Equals(usuarioId, StringComparison.OrdinalIgnoreCase))
                return Forbid();

            var draft = await _planoService.GetOrCreateDraftForUserAsync(usuarioId);
            if (draft == null)
                return StatusCode(500, new { message = "Erro ao criar plano padrão." });

            return Ok(draft);
        }



        [HttpGet("user/{usuarioId}/todos")]
        public async Task<IActionResult> GetTodosPlanos(string usuarioId)
        {
            var usuarioIdClaim = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioIdClaim) || !usuarioIdClaim.Equals(usuarioId, StringComparison.OrdinalIgnoreCase))
                return NotFound(new { message = "Não encontrado." });

            var cacheKey = GetPlanosCacheKey(usuarioId);
            if (_cache.TryGetValue(cacheKey, out List<PlanoResumoDto>? cachedPlanos) && cachedPlanos != null)
                return Ok(cachedPlanos);

            var planos = await _planoService.GetTodosResumosByUsuarioIdAsync(usuarioId);
            _cache.Set(cacheKey, planos, PlanosCacheDuration);
            return Ok(planos);
        }

        [HttpGet("todos")]
        public async Task<IActionResult> GetTodosPlanosDoUsuarioAutenticado()
        {
            var usuarioIdClaim = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioIdClaim))
                return Unauthorized(new { message = "Não autorizado." });

            var cacheKey = GetPlanosCacheKey(usuarioIdClaim);
            if (_cache.TryGetValue(cacheKey, out List<PlanoResumoDto>? cachedPlanos) && cachedPlanos != null)
                return Ok(cachedPlanos);

            var planos = await _planoService.GetTodosResumosByUsuarioIdAsync(usuarioIdClaim);
            _cache.Set(cacheKey, planos, PlanosCacheDuration);
            return Ok(planos);
        }

        [HttpGet("exportar-dados")]
        public async Task<IActionResult> ExportarDadosUsuario()
        {
            var usuarioId = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioId))
                return Unauthorized(new { message = "Não autorizado." });

            var dados = await _planoService.ExportarDadosUsuarioAsync(usuarioId);
            return Ok(dados);
        }

        [HttpPost("user/{usuarioId}/novo")]
        public async Task<IActionResult> CriarNovoPlano(string usuarioId)
        {
            var usuarioIdClaim = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioIdClaim) || !usuarioIdClaim.Equals(usuarioId, StringComparison.OrdinalIgnoreCase))
                return NotFound(new { message = "Não encontrado." });

            var draft = await _planoService.CreateNewDraftForUserAsync(usuarioId);
            _cache.Remove(GetPlanosCacheKey(usuarioIdClaim));
            _cache.Remove(SimulacaoController.GetUltimasSimulacoesCacheKey(usuarioIdClaim));
            return Ok(draft);
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeletePlano(string id)
        {
            var usuarioIdClaim = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioIdClaim))
                return Unauthorized();

            var success = await _planoService.DeletePlanoAsync(id, usuarioIdClaim);
            if (!success)
                return NotFound(new { message = "Plano não encontrado ou não autorizado." });

            _cache.Remove(GetPlanosCacheKey(usuarioIdClaim));
            _cache.Remove(SimulacaoController.GetUltimasSimulacoesCacheKey(usuarioIdClaim));
            _cache.Remove(SimulacaoController.GetUltimaSimulacaoCacheKey(usuarioIdClaim, id));
            return Ok();
        }

        [HttpPatch("{id}/nome")]
        public async Task<IActionResult> RenomearPlano(string id, [FromBody] string nome)
        {
            var usuarioIdClaim = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioIdClaim))
                return Unauthorized(new { message = "Autenticação é obrigatória." });

            if (string.IsNullOrWhiteSpace(nome))
                return BadRequest(new { message = "O nome do plano é obrigatório." });
            if (nome.Trim().Length > 120)
                return BadRequest(new { message = "O nome do plano deve ter no máximo 120 caracteres." });

            var success = await _planoService.RenomearPlanoAsync(id, nome, usuarioIdClaim);
            if (!success)
                return NotFound(new { message = "Plano não encontrado ou não autorizado." });

            _cache.Remove(GetPlanosCacheKey(usuarioIdClaim));
            return Ok();
        }

        [HttpPost("{id}/link-user")]
        public async Task<IActionResult> LinkUser(string id, [FromQuery] string usuarioId, [FromQuery] string? sessionId = null)
        {
            var usuarioIdClaim = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioIdClaim) || !usuarioIdClaim.Equals(usuarioId, StringComparison.OrdinalIgnoreCase))
                return Unauthorized(new { message = "Autenticação é obrigatória." });

            var success = await _planoService.LinkPlanoToUserAsync(id, usuarioId, sessionId);
            if (!success)
                return NotFound(new { message = "Plano não encontrado ou pertence a outro usuário." });

            _cache.Remove(GetPlanosCacheKey(usuarioId));
            _cache.Remove(SimulacaoController.GetUltimasSimulacoesCacheKey(usuarioId));
            return Ok();
        }

        [HttpGet("draft/{id}")]
        public async Task<IActionResult> GetDraft(string id)
        {
            var usuarioIdClaim = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioIdClaim))
                return Unauthorized();

            var draft = await _planoService.GetDraftAsync(id, usuarioIdClaim);
            if (draft == null)
                return NoContent();

            return Ok(draft);
        }

        [HttpPut("draft/{id}")]
        public async Task<IActionResult> UpdateDraft(string id, [FromBody] PlanoDraftDto draftDto)
        {
            try
            {
                var usuarioIdClaim = User.GetUsuarioId();
                if (string.IsNullOrEmpty(usuarioIdClaim))
                    return Unauthorized(new { message = "Autenticação é obrigatória." });

                if (draftDto == null)
                    return BadRequest(new { message = "Dados do rascunho inválidos." });

                var updated = await _planoService.UpdateDraftAsync(id, draftDto, usuarioIdClaim);
                if (!updated)
                    return NotFound(new { message = "Plano não encontrado ou não autorizado." });

                _cache.Remove(GetPlanosCacheKey(usuarioIdClaim));
                _cache.Remove(SimulacaoController.GetUltimasSimulacoesCacheKey(usuarioIdClaim));
                _cache.Remove(SimulacaoController.GetUltimaSimulacaoCacheKey(usuarioIdClaim, id));
                return NoContent();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Erro inesperado ao atualizar rascunho do plano {PlanoId}. Excecao completa: {ExceptionDetails}", id, ex.ToString());
                return StatusCode(500, new { message = "Erro ao atualizar rascunho." });
            }
        }

        [HttpPost("{id}/concluir")]
        public async Task<IActionResult> ConcluirPlano(string id)
        {
            var usuarioIdClaim = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioIdClaim))
                return Unauthorized();

            var success = await _planoService.ConcluirPlanoAsync(id, usuarioIdClaim);
            if (!success)
                return NotFound("Plano não encontrado ou não autorizado.");

            _cache.Remove(GetPlanosCacheKey(usuarioIdClaim));
            _cache.Remove(SimulacaoController.GetUltimasSimulacoesCacheKey(usuarioIdClaim));
            _cache.Remove(SimulacaoController.GetUltimaSimulacaoCacheKey(usuarioIdClaim, id));
            return Ok();
        }
    }
}
