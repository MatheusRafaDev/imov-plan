using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using ImovPlan.API.Extensions;
using ImovPlan.Application.DTOs;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using ImovPlan.Application.Services.Interfaces;

namespace ImovPlan.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class UsuarioController : ControllerBase
    {
        private readonly IUsuarioRepository _usuarioRepository;
        private readonly IPlanoService _planoService;
        private readonly IConfiguration _configuration;
        private readonly IAuditEventRepository _auditEventRepository;
        private readonly ILogger<UsuarioController> _logger;
        private readonly IWebHostEnvironment _environment;

        public UsuarioController(
            IUsuarioRepository usuarioRepository,
            IPlanoService planoService,
            IConfiguration configuration,
            IAuditEventRepository auditEventRepository,
            ILogger<UsuarioController> logger,
            IWebHostEnvironment environment)
        {
            _usuarioRepository = usuarioRepository;
            _planoService = planoService;
            _configuration = configuration;
            _auditEventRepository = auditEventRepository;
            _logger = logger;
            _environment = environment;
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetById(string id)
        {
            var usuarioId = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioId) || usuarioId != id)
                return NotFound(new { message = "Usuário não encontrado." });

            var user = await _usuarioRepository.GetByIdAsync(id);
            if (user == null)
                return NotFound(new { message = "Usuário não encontrado." });

            return Ok(new
            {
                id = user.Id,
                email = user.Email,
                name = user.Nome,
                dataNascimento = user.DataNascimento?.ToString("yyyy-MM-dd"),
                createdAt = user.CreatedAt
            });
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> Update(string id, [FromBody] UpdateUsuarioRequest request)
        {
            var usuarioId = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioId) || usuarioId != id)
                return NotFound(new { message = "Usuário não encontrado." });

            var existing = await _usuarioRepository.GetByIdAsync(id);
            if (existing == null)
                return NotFound(new { message = "Usuário não encontrado." });

            if (request.Name != null)
            {
                if (string.IsNullOrWhiteSpace(request.Name))
                    return BadRequest(new { message = "O nome é obrigatório." });

                existing.Nome = request.Name.Trim();
            }

            if (request.DataNascimento != null)
            {
                if (string.IsNullOrWhiteSpace(request.DataNascimento))
                {
                    existing.DataNascimento = null;
                }
                else if (DateTime.TryParseExact(
                    request.DataNascimento,
                    "yyyy-MM-dd",
                    CultureInfo.InvariantCulture,
                    DateTimeStyles.None,
                    out var parsed))
                {
                    existing.DataNascimento = parsed;
                }
                else if (DateTime.TryParse(
                    request.DataNascimento,
                    CultureInfo.InvariantCulture,
                    DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal,
                    out var parsedIso))
                {
                    existing.DataNascimento = parsedIso.Date;
                }
                else
                {
                    return BadRequest(new { message = "Data de nascimento inválida." });
                }
            }

            await _usuarioRepository.UpdateAsync(id, existing);

            return Ok(new
            {
                id = existing.Id,
                email = existing.Email,
                name = existing.Nome,
                dataNascimento = existing.DataNascimento?.ToString("yyyy-MM-dd"),
                createdAt = existing.CreatedAt
            });
        }

        [HttpPatch("{id}/senha")]
        public async Task<IActionResult> ChangePassword(string id, [FromBody] ChangePasswordRequest request)
        {
            var usuarioId = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioId) || usuarioId != id)
                return NotFound(new { message = "Usuário não encontrado." });

            if (string.IsNullOrWhiteSpace(request.SenhaAtual) || string.IsNullOrWhiteSpace(request.NovaSenha))
                return BadRequest(new { message = "Informe a senha atual e a nova senha." });

            var existing = await _usuarioRepository.GetByIdAsync(id);
            if (existing == null)
                return NotFound(new { message = "Usuário não encontrado." });

            if (string.IsNullOrEmpty(existing.PasswordHash) || !VerifyPassword(request.SenhaAtual, existing.PasswordHash))
                return BadRequest(new { message = "A senha atual está incorreta ou esta conta não possui senha local." });

            existing.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NovaSenha, workFactor: 12);
            await _usuarioRepository.UpdateAsync(id, existing);
            await RecordAuditAsync("password.change", id, existing.Email, true, "Senha alterada pelo usuario autenticado.");

            return NoContent();
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> Delete(string id)
        {
            var usuarioId = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioId) || usuarioId != id)
                return NotFound(new { message = "Usuário não encontrado." });

            var existing = await _usuarioRepository.GetByIdAsync(id);
            if (existing == null)
                return NotFound(new { message = "Usuário não encontrado." });

            await _planoService.DeleteAllUserDataAsync(id);
            await _usuarioRepository.DeleteAsync(id);
            await RecordAuditAsync("account.delete", id, existing.Email, true, "Conta e dados associados excluidos.");

            var configuredSecure = _configuration.GetValue<bool?>("Auth:CookieSecure");
            Response.Cookies.Delete("token", new CookieOptions
            {
                HttpOnly = true,
                Secure = configuredSecure ?? (_environment.IsProduction() || Request.IsHttps),
                SameSite = SameSiteMode.Lax,
                Path = "/"
            });

            return NoContent();
        }

        [HttpGet("exportar")]
        public async Task<IActionResult> ExportData()
        {
            var usuarioId = User.GetUsuarioId();
            if (string.IsNullOrEmpty(usuarioId))
                return Unauthorized(new { message = "Não autorizado." });

            var user = await _usuarioRepository.GetByIdAsync(usuarioId);
            if (user == null)
                return NotFound(new { message = "Usuário não encontrado." });

            var resumos = await _planoService.GetTodosResumosByUsuarioIdAsync(usuarioId);
            var planejamentos = new List<PlanoDraftDto>();
            foreach (var resumo in resumos)
            {
                var draft = await _planoService.GetDraftAsync(resumo.Id, usuarioId);
                if (draft != null)
                {
                    planejamentos.Add(draft);
                }
            }

            if (planejamentos.Count == 0)
            {
                var planoUnico = await _planoService.GetDraftByUsuarioIdAsync(usuarioId);
                if (planoUnico != null)
                {
                    planejamentos.Add(planoUnico);
                }
            }

            var exportData = new
            {
                Usuario = new
                {
                    user.Id,
                    user.Nome,
                    user.Email,
                    user.DataNascimento,
                    user.Provider,
                    user.Role,
                    user.CreatedAt
                },
                Planejamento = planejamentos.FirstOrDefault(),
                Planejamentos = planejamentos
            };

            var json = System.Text.Json.JsonSerializer.Serialize(exportData, new System.Text.Json.JsonSerializerOptions { WriteIndented = true });
            var bytes = System.Text.Encoding.UTF8.GetBytes(json);
            return File(bytes, "application/json", $"exportacao_dados_{usuarioId}.json");
        }

        private async Task RecordAuditAsync(string eventType, string? userId, string? email, bool success, string details)
        {
            try
            {
                var emailHash = string.IsNullOrWhiteSpace(email)
                    ? null
                    : Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(email.Trim().ToLowerInvariant()))).ToLowerInvariant();

                await _auditEventRepository.AddAsync(new AuditEvent
                {
                    EventType = eventType,
                    UserId = userId,
                    EmailHash = emailHash,
                    IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString(),
                    UserAgent = Request.Headers.UserAgent.ToString(),
                    Success = success,
                    Details = details,
                    CorrelationId = HttpContext.TraceIdentifier
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Falha ao registrar evento de auditoria {EventType}", eventType);
            }
        }

        private static bool VerifyPassword(string password, string passwordHash)
        {
            if (passwordHash.StartsWith("$2", StringComparison.Ordinal))
                return BCrypt.Net.BCrypt.Verify(password, passwordHash);

            // Compatibilidade com hashes SHA-256 antigos; o hash novo será salvo como BCrypt.
            using var sha256 = SHA256.Create();
            var bytes = Encoding.UTF8.GetBytes(password + "ImovPlanSalt2026");
            var legacyHash = Convert.ToBase64String(sha256.ComputeHash(bytes));
            return string.Equals(passwordHash, legacyHash, StringComparison.Ordinal);
        }

    }


    public class UpdateUsuarioRequest
    {
        public string? Name { get; set; }
        public string? DataNascimento { get; set; }
    }

    public class ChangePasswordRequest
    {
        public string SenhaAtual { get; set; } = string.Empty;
        public string NovaSenha { get; set; } = string.Empty;
    }

}
