using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;
using ImovPlan.Application.Services.Interfaces;

namespace ImovPlan.API.Services
{
    public class JwtTokenService : ITokenService
    {
        private readonly IConfiguration _configuration;

        public JwtTokenService(IConfiguration configuration)
        {
            _configuration = configuration;
        }

        public string GenerateJwtToken(string userId, string role, bool isMobile = false)
        {
            var jwtKey = (_configuration["JWT_SECRET"] ?? _configuration["JWT:Key"])!; // Validado no startup
            var jwtIssuer = _configuration["JWT_ISSUER"] ?? _configuration["JWT:Issuer"] ?? "ImovPlanAPI";
            var jwtAudience = _configuration["JWT_AUDIENCE"] ?? _configuration["JWT:Audience"] ?? "ImovPlanClient";

            var securityKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));
            var credentials = new SigningCredentials(securityKey, SecurityAlgorithms.HmacSha256);

            var claims = new[]
            {
                new Claim(JwtRegisteredClaimNames.Sub, userId),
                new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
                new Claim(ClaimTypes.NameIdentifier, userId),
                new Claim(ClaimTypes.Role, role)
            };

            // Limite máximo de 30 dias (720h) para mobile e 7 dias (168h) padrão para desktop
            var defaultHours = _configuration.GetValue<int?>("Jwt:ExpirationInHours") ?? 168;
            var mobileHours = Math.Clamp(_configuration.GetValue<int?>("Jwt:MobileExpirationInHours") ?? 720, 24, 720);
            var expirationHours = isMobile ? mobileHours : Math.Clamp(defaultHours, 1, 720);

            var token = new JwtSecurityToken(
                issuer: jwtIssuer,
                audience: jwtAudience,
                claims: claims,
                expires: DateTime.UtcNow.AddHours(expirationHours),
                signingCredentials: credentials
            );

            return new JwtSecurityTokenHandler().WriteToken(token);
        }
    }
}