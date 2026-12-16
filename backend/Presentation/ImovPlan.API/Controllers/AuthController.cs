using System;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using ImovPlan.Application.Services.Interfaces;
using Google.Apis.Auth;


namespace ImovPlan.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [EnableRateLimiting("auth")]
    public class AuthController : ControllerBase
    {
        private readonly IUsuarioRepository _usuarioRepository;
        private readonly ITokenService _tokenService;
        private readonly IConfiguration _configuration;
        private readonly IEmailService _emailService;
        private readonly ILogger<AuthController> _logger;
        private readonly IAuditEventRepository _auditEventRepository;

        public AuthController(
            IUsuarioRepository usuarioRepository,
            ITokenService tokenService,
            IConfiguration configuration,
            IEmailService emailService,
            ILogger<AuthController> logger,
            IAuditEventRepository auditEventRepository)
        {
            _usuarioRepository = usuarioRepository;
            _tokenService = tokenService;
            _configuration = configuration;
            _emailService = emailService;
            _logger = logger;
            _auditEventRepository = auditEventRepository;
        }

        [HttpPost("register")]
        public async Task<IActionResult> Register([FromBody] RegisterRequest request)
        {
            var normalizedEmail = (request.Email ?? string.Empty).Trim().ToLowerInvariant();
            var existing = await _usuarioRepository.GetByEmailAsync(normalizedEmail);
            if (existing != null)
                return BadRequest(new { message = "Nao foi possivel concluir o cadastro. Verifique os dados informados." });

            DateTime? parsedNascimento = null;
            if (!string.IsNullOrWhiteSpace(request.DataNascimento))
            {
                if (DateTime.TryParseExact(request.DataNascimento, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsedExact))
                {
                    parsedNascimento = parsedExact;
                }
                else if (DateTime.TryParse(request.DataNascimento, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var parsed))
                {
                    parsedNascimento = parsed.Date;
                }
            }

            var user = new Usuario
            {
                Nome = (request.Name ?? string.Empty).Trim(),
                Email = normalizedEmail,
                PasswordHash = HashPassword(request.Password),
                DataNascimento = parsedNascimento,
                Role = "User",
                Provider = "local"
            };

            await _usuarioRepository.CreateAsync(user);
            await RecordAuditAsync("login.register", user.Id, normalizedEmail, true, "Conta criada.");

            var isMobile = IsMobileDevice();
            var token = _tokenService.GenerateJwtToken(user.Id, user.Role ?? "User", isMobile);
            SetTokenCookie(token, isMobile);
            await RecordAuditAsync("login.success", user.Id, normalizedEmail, true, "Login local realizado.");

            return Ok(new
            {
                user = MapUserResponse(user)
            });
        }

        [HttpPost("login")]
        public async Task<IActionResult> Login([FromBody] LoginRequest request)
        {
            var normalizedEmail = (request.Email ?? string.Empty).Trim().ToLowerInvariant();
            var user = await _usuarioRepository.GetByEmailAsync(normalizedEmail);
            if (user == null)
            {
                await RecordAuditAsync("login.failure", null, normalizedEmail, false, "Email ou senha invalidos.");
                return Unauthorized(new { message = "Email ou senha invalidos." });
            }

            var passwordHash = user.PasswordHash ?? string.Empty;
            bool senhaValida = false;

            if (!string.IsNullOrEmpty(passwordHash))
            {
                if (passwordHash.StartsWith("$2")) // hash bcrypt
                {
                    senhaValida = VerifyPassword(request.Password, passwordHash);
                }
                else
                {
                    // Hash legado (SHA-256 + salt fixo) - valida e migra para bcrypt.
                    senhaValida = passwordHash == LegacyHashPassword(request.Password);
                    if (senhaValida)
                    {
                        user.PasswordHash = HashPassword(request.Password);
                        await _usuarioRepository.UpdateAsync(user.Id, user);
                    }
                }
            }

            if (!senhaValida)
            {
                await RecordAuditAsync("login.failure", user.Id, normalizedEmail, false, "Senha invalida.");
                return Unauthorized(new { message = "Email ou senha invalidos." });
            }

            var isMobile = IsMobileDevice();
            var token = _tokenService.GenerateJwtToken(user.Id, user.Role ?? "User", isMobile);
            SetTokenCookie(token, isMobile);
            await RecordAuditAsync("login.success", user.Id, normalizedEmail, true, "Login local realizado.");

            return Ok(new
            {
                user = MapUserResponse(user)
            });
        }

        [HttpPost("logout")]
        public IActionResult Logout()
        {
            Response.Cookies.Delete("token", CreateTokenCookieOptions());
            return Ok(new { message = "Logout com sucesso." });
        }

        [HttpPost("google")]
        [EnableRateLimiting("google-auth")]
        public async Task<IActionResult> GoogleLogin([FromBody] GoogleAuthRequest request)
        {
            try
            {
                var clientId = _configuration["GOOGLE_CLIENT_ID"] ?? _configuration["Google:ClientId"];
                if (string.IsNullOrWhiteSpace(clientId))
                {
                    return StatusCode(500, new { message = "Google Client ID nao configurado no servidor." });
                }

                var settings = new GoogleJsonWebSignature.ValidationSettings()
                {
                    Audience = new[] { clientId }
                };

                GoogleJsonWebSignature.Payload payload;
                try
                {
                    payload = await GoogleJsonWebSignature.ValidateAsync(request.Token, settings);
                }
                catch (InvalidJwtException)
                {
                    return Unauthorized(new { message = "Token do Google invalido." });
                }

                if (!payload.EmailVerified)
                {
                    return Unauthorized(new { message = "E-mail do Google nao verificado." });
                }

                var normalizedGoogleEmail = (payload.Email ?? string.Empty).Trim().ToLowerInvariant();
                var user = await _usuarioRepository.GetByEmailAsync(normalizedGoogleEmail);

                if (user == null)
                {
                    // Novo usuario via Google - provider exclusivamente Google
                    user = new Usuario
                    {
                        Nome = payload.Name ?? "Usuario Google",
                        Email = normalizedGoogleEmail,
                        PasswordHash = "", // Sem senha para login social
                        Role = "User",
                        Provider = "google"
                    };

                    var birthDate = payload.GetType().GetProperty("birthdate")?.GetValue(payload)?.ToString();
                    if (!string.IsNullOrEmpty(birthDate) && DateTime.TryParse(birthDate, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var parsedBirthDate))
                    {
                        user.DataNascimento = parsedBirthDate.Date;
                    }

                    await _usuarioRepository.CreateAsync(user);
                }
                else if (user.Provider == "local" || string.IsNullOrEmpty(user.Provider))
                {
                    // Evitar pré-sequestro de conta: quem prova o email é o Google, descartamos a senha possivelmente maliciosa
                    user.PasswordHash = "";
                    user.Provider = "google";
                    await _usuarioRepository.UpdateAsync(user.Id, user);
                }
                // Se provider == "google" ou "both", apenas autentica sem alterar

                var isMobile = IsMobileDevice();
                var token = _tokenService.GenerateJwtToken(user.Id, user.Role ?? "User", isMobile);
                SetTokenCookie(token, isMobile);

                return Ok(new
                {
                    user = MapUserResponse(user)
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Erro interno ao validar login com Google.");
                return StatusCode(500, new { message = "Erro interno ao processar a solicitacao." });
            }
        }

        /// <summary>
        /// Solicita recuperacao de senha. Gera token seguro e envia link por email.
        /// Retorna 404 se o email nao existir. Contas Google tambem podem criar uma senha local.
        /// </summary>
        [HttpPost("forgot-password")]
        public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest request)
        {
            var normalizedEmail = (request.Email ?? string.Empty).Trim().ToLowerInvariant();
            var user = await _usuarioRepository.GetByEmailAsync(normalizedEmail);

            if (user == null)
            {
                return NotFound(new { message = "Nao encontramos nenhuma conta vinculada a esse e-mail. Verifique o endereco informado." });
            }

            // Gerar token bruto criptograficamente seguro (32 bytes = 256 bits de entropia)
            var tokenBytes = new byte[32];
            RandomNumberGenerator.Fill(tokenBytes);
            var rawToken = Convert.ToBase64String(tokenBytes)
                .Replace("+", "-").Replace("/", "_").Replace("=", ""); // URL-safe Base64

            // Persistir apenas o hash SHA-256 do token (nunca o token bruto)
            var tokenHash = ComputeSha256Hash(rawToken);

            // Invalidar qualquer token anterior e salvar o novo (so um token valido por vez)
            user.ResetPasswordToken = tokenHash;
            user.ResetPasswordExpiry = DateTime.UtcNow.AddMinutes(30);
            user.ResetPasswordTokenUsed = null; // null == false == nao usado
            await _usuarioRepository.UpdateAsync(user.Id, user);

            var frontendUrl = _configuration["FRONTEND_URL"] ?? "http://localhost:3000";
            frontendUrl = frontendUrl.TrimEnd('/');
            var resetLink = $"{frontendUrl}/auth/reset-password?token={Uri.EscapeDataString(rawToken)}";

            var subject = "Redefinicao de Senha - ImovPlan";
            var body = $@"
                <div style='font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #f9f9f9;'>
                    <div style='background: #fff; border-radius: 8px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.07);'>
                        <h2 style='color: #E63946; margin-top: 0;'>Redefinicao de Senha</h2>
                        <p>Ola, <strong>{System.Net.WebUtility.HtmlEncode(user.Nome)}</strong>!</p>
                        <p>Recebemos uma solicitacao para redefinir a senha da sua conta no <strong>ImovPlan</strong>.</p>
                        <p>Clique no botao abaixo para criar uma nova senha. O link e valido por <strong>30 minutos</strong> e so pode ser usado uma vez.</p>
                        <div style='margin: 32px 0; text-align: center;'>
                            <a href='{resetLink}' style='background-color: #E63946; color: #fff; padding: 14px 28px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px;'>Redefinir minha senha</a>
                        </div>
                        <p style='color: #666; font-size: 13px;'>Se voce nao solicitou a redefinicao de senha, ignore este e-mail. Sua senha permanece a mesma.</p>
                        <hr style='border: none; border-top: 1px solid #eee; margin: 24px 0;'>
                        <p style='color: #999; font-size: 12px;'>Se o botao nao funcionar, copie e cole o link abaixo no seu navegador:<br>
                        <a href='{resetLink}' style='color: #E63946; word-break: break-all;'>{resetLink}</a></p>
                    </div>
                </div>";

            try
            {
                await _emailService.SendEmailAsync(user.Email, subject, body, true);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Falha ao enviar email de recuperacao para {Email}", user.Email);
                return StatusCode(500, new { message = "Nao foi possivel enviar o e-mail de recuperacao. Tente novamente em instantes." });
            }

            return Ok(new { message = "Link de recuperacao enviado com sucesso. Verifique sua caixa de entrada (e a pasta de spam)." });
        }

        /// <summary>
        /// Valida se um token de reset ainda e valido (nao expirado, nao usado).
        /// Usado pelo frontend antes de exibir o formulario de nova senha.
        /// </summary>
        [HttpGet("validate-reset-token")]
        public async Task<IActionResult> ValidateResetToken([FromQuery] string token)
        {
            if (string.IsNullOrWhiteSpace(token))
                return BadRequest(new { message = "Token invalido." });

            var tokenHash = ComputeSha256Hash(token);
            var user = await _usuarioRepository.GetByResetTokenHashAsync(tokenHash);

            if (user == null)
                return BadRequest(new { message = "Link de recuperacao invalido ou ja utilizado." });

            // null == nao usado (compatibilidade com documentos existentes)
            if (user.ResetPasswordTokenUsed == true)
                return BadRequest(new { message = "Este link ja foi utilizado. Solicite um novo link de recuperacao." });

            if (user.ResetPasswordExpiry == null || user.ResetPasswordExpiry < DateTime.UtcNow)
                return BadRequest(new { message = "Este link expirou. Solicite um novo link de recuperacao." });

            return Ok(new { message = "Token valido.", email = user.Email });
        }

        /// <summary>
        /// Redefine a senha usando o token recebido por email.
        /// O token identifica o usuario - email nao e necessario na requisicao.
        /// </summary>
        [HttpPost("reset-password")]
        public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest request)
        {
            var tokenHash = ComputeSha256Hash(request.Token);
            var user = await _usuarioRepository.GetByResetTokenHashAsync(tokenHash);

            if (user == null)
                return BadRequest(new { message = "Link de recuperacao invalido ou ja utilizado." });

            // null == nao usado (compatibilidade com documentos existentes)
            if (user.ResetPasswordTokenUsed == true)
                return BadRequest(new { message = "Este link ja foi utilizado. Solicite um novo link de recuperacao." });

            if (user.ResetPasswordExpiry == null || user.ResetPasswordExpiry < DateTime.UtcNow)
                return BadRequest(new { message = "Este link expirou. Solicite um novo link de recuperacao." });

            // Atualizar hash da senha com BCrypt
            user.PasswordHash = HashPassword(request.NewPassword);

            // Se a conta era somente Google e agora define senha local, torna-se hibrida
            if (user.Provider == "google")
                user.Provider = "both";

            // Invalidar token de uso unico (marcar como usado e limpar)
            user.ResetPasswordTokenUsed = true;
            user.ResetPasswordToken = null;
            user.ResetPasswordExpiry = null;

            await _usuarioRepository.UpdateAsync(user.Id, user);

            _logger.LogInformation("Senha redefinida com sucesso para usuario {UserId}", user.Id);
            await RecordAuditAsync("password.reset", user.Id, user.Email, true, "Senha redefinida por link unico.");

            return Ok(new { message = "Senha redefinida com sucesso! Voce ja pode fazer login com a nova senha." });
        }

        // -- Helpers -----------------------------------------------------------------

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

        private bool IsMobileDevice()
        {
            var userAgent = Request.Headers["User-Agent"].ToString().ToLowerInvariant();
            return userAgent.Contains("mobi") || userAgent.Contains("android") || userAgent.Contains("iphone") || userAgent.Contains("ipad");
        }

        private void SetTokenCookie(string token, bool isMobile = false)
        {
            var cookieOptions = CreateTokenCookieOptions();
            cookieOptions.Expires = isMobile ? DateTime.UtcNow.AddDays(30) : DateTime.UtcNow.AddDays(7);
            Response.Cookies.Append("token", token, cookieOptions);
        }

        private Microsoft.AspNetCore.Http.CookieOptions CreateTokenCookieOptions()
        {
            var configuredSecure = _configuration.GetValue<bool?>("Auth:CookieSecure");
            if (!Request.IsHttps &&
                string.Equals(_configuration["ASPNETCORE_ENVIRONMENT"], "Production", StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("Auth cookies cannot be insecure in production.");
            }

            return new Microsoft.AspNetCore.Http.CookieOptions
            {
                HttpOnly = true,
                Secure = configuredSecure ?? Request.IsHttps,
                SameSite = Microsoft.AspNetCore.Http.SameSiteMode.Lax,
                Path = "/"
            };
        }

        private static object MapUserResponse(Usuario user)
        {
            return new
            {
                id = user.Id,
                email = user.Email,
                name = user.Nome,
                dataNascimento = user.DataNascimento?.ToString("yyyy-MM-dd")
            };
        }

        private static string HashPassword(string password) => BCrypt.Net.BCrypt.HashPassword(password, workFactor: 12);

        private static bool VerifyPassword(string password, string hash) => BCrypt.Net.BCrypt.Verify(password, hash);

        // Mantido apenas para migracao de hashes legados
        private static string LegacyHashPassword(string password)
        {
            using var sha256 = SHA256.Create();
            var bytes = Encoding.UTF8.GetBytes(password + "ImovPlanSalt2026");
            return Convert.ToBase64String(sha256.ComputeHash(bytes));
        }

        /// <summary>
        /// Computa hash SHA-256 do token bruto para armazenamento seguro no banco.
        /// O token bruto nunca e persistido.
        /// </summary>
        private static string ComputeSha256Hash(string rawToken)
        {
            using var sha256 = SHA256.Create();
            var bytes = Encoding.UTF8.GetBytes(rawToken);
            return Convert.ToBase64String(sha256.ComputeHash(bytes));
        }

    }

    public class RegisterRequest
    {
        public string Email { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public string? DataNascimento { get; set; }
    }

    public class LoginRequest
    {
        public string Email { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
    }

    public class ForgotPasswordRequest
    {
        public string Email { get; set; } = string.Empty;
    }

    public class ResetPasswordRequest
    {
        public string Token { get; set; } = string.Empty;
        public string NewPassword { get; set; } = string.Empty;
    }

    public class GoogleAuthRequest
    {
        public string Token { get; set; } = string.Empty;
    }
}
