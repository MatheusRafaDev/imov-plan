using System.Threading.Tasks;
using System.Net.Http;
using System.Text.RegularExpressions;
using ImovPlan.Application.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace ImovPlan.API.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class LocationController : ControllerBase
    {
        private readonly ILocationProvider _locationProvider;
        private readonly IHttpClientFactory _httpClientFactory;

        public LocationController(ILocationProvider locationProvider, IHttpClientFactory httpClientFactory)
        {
            _locationProvider = locationProvider;
            _httpClientFactory = httpClientFactory;
        }

        [HttpGet("cep/{cep}")]
        [EnableRateLimiting("geocode")]
        public async Task<IActionResult> GetAddressByCep(string cep)
        {
            var normalizedCep = cep ?? string.Empty;
            if (!Regex.IsMatch(normalizedCep, @"^\d{8}$"))
            {
                return BadRequest(new { message = "CEP inválido. Informe 8 dígitos." });
            }

            var address = await _locationProvider.GetAddressByCepAsync(normalizedCep);
            
            if (address == null)
            {
                return NotFound(new { Message = "CEP não encontrado." });
            }

            return Ok(address);
        }

        [HttpGet("search")]
        [EnableRateLimiting("geocode")]
        public async Task<IActionResult> Search([FromQuery] string q)
        {
            if (string.IsNullOrWhiteSpace(q)) return BadRequest("Query is required");
            if (q.Length > 200) return BadRequest("Query deve ter no máximo 200 caracteres.");

            var httpClient = _httpClientFactory.CreateClient("Nominatim");
            try
            {
                var url = $"https://nominatim.openstreetmap.org/search?format=json&q={System.Uri.EscapeDataString(q)}&addressdetails=1&limit=5";
                using var cts = new System.Threading.CancellationTokenSource(System.TimeSpan.FromSeconds(8));
                var response = await httpClient.GetAsync(url, cts.Token);
                if (!response.IsSuccessStatusCode)
                    return StatusCode(503, new { message = "Busca geográfica temporariamente indisponível." });

                var content = await response.Content.ReadAsStringAsync(cts.Token);
                return Content(content, "application/json");
            }
            catch (System.Exception)
            {
                return StatusCode(503, new { message = "Busca geográfica temporariamente indisponível." });
            }
        }

        [HttpGet("reverse")]
        [EnableRateLimiting("geocode")]
        public async Task<IActionResult> Reverse([FromQuery] double lat, [FromQuery] double lon)
        {
            if (double.IsNaN(lat) || double.IsInfinity(lat) || lat < -90 || lat > 90)
                return BadRequest("Latitude inválida. Deve estar entre -90 e 90.");

            if (double.IsNaN(lon) || double.IsInfinity(lon) || lon < -180 || lon > 180)
                return BadRequest("Longitude inválida. Deve estar entre -180 e 180.");

            var httpClient = _httpClientFactory.CreateClient("Nominatim");
            try
            {
                var url = $"https://nominatim.openstreetmap.org/reverse?format=json&lat={lat.ToString(System.Globalization.CultureInfo.InvariantCulture)}&lon={lon.ToString(System.Globalization.CultureInfo.InvariantCulture)}";
                using var cts = new System.Threading.CancellationTokenSource(System.TimeSpan.FromSeconds(8));
                var response = await httpClient.GetAsync(url, cts.Token);
                if (!response.IsSuccessStatusCode)
                    return StatusCode(503, new { message = "Busca geográfica temporariamente indisponível." });

                var content = await response.Content.ReadAsStringAsync(cts.Token);
                return Content(content, "application/json");
            }
            catch (System.Exception)
            {
                return StatusCode(503, new { message = "Busca geográfica temporariamente indisponível." });
            }
        }
    }
}
