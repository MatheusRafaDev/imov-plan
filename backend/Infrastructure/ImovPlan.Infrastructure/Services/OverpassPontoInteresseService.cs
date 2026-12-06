using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using ImovPlan.Application.Services.Interfaces;
using ImovPlan.Domain.Entities;
using Microsoft.Extensions.Logging;

namespace ImovPlan.Infrastructure.Services
{
    public class OverpassPontoInteresseService : IPontoInteresseProvider
    {
        private readonly HttpClient _httpClient;
        private readonly ILogger<OverpassPontoInteresseService> _logger;

        public OverpassPontoInteresseService(HttpClient httpClient, ILogger<OverpassPontoInteresseService> logger)
        {
            _httpClient = httpClient;
            _logger = logger;
            _httpClient.DefaultRequestHeaders.Add("User-Agent", "CasalPlanner/1.0 (Contact: matheusrafadev@github)");
        }

        public async Task<IEnumerable<PontoInteresse>> FetchAsync(double latitude, double longitude, double raioMetros, IEnumerable<string> categorias, System.Threading.CancellationToken cancellationToken = default)
        {
            var categoriasList = categorias.ToList();
            categoriasList.Sort();

            _logger.LogInformation("Buscando pontos de interesse na Overpass API para lat:{Lat} lon:{Lon}", latitude, longitude);
            
            var query = BuildOverpassQuery(latitude, longitude, raioMetros, categoriasList);
            var content = new StringContent(query, Encoding.UTF8, "application/x-www-form-urlencoded");

            using var response = await _httpClient.PostAsync("https://overpass-api.de/api/interpreter", content, cancellationToken);
            
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Falha ao buscar Overpass API: {Status}", response.StatusCode);
                throw new HttpRequestException($"Overpass API retornou status {(int)response.StatusCode}.");
            }

            OverpassResponse? overpassData = null;
            try 
            {
                var jsonResponse = await response.Content.ReadAsStringAsync(cancellationToken);
                overpassData = JsonSerializer.Deserialize<OverpassResponse>(jsonResponse, new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Erro ao deserializar resposta da Overpass API.");
                throw;
            }

            var resultados = new List<PontoInteresse>();
            if (overpassData?.Elements != null)
            {
                foreach (var element in overpassData.Elements)
                {
                    var tagNome = element.Tags?.GetValueOrDefault("name") ?? "Desconhecido";
                    var categoriaEncontrada = DeterminarCategoria(element.Tags, categoriasList);

                    if (categoriaEncontrada != null)
                    {
                        var elemLat = element.Type == "node" ? element.Lat : (element.Center?.Lat ?? 0);
                        var elemLon = element.Type == "node" ? element.Lon : (element.Center?.Lon ?? 0);

                        if (elemLat != 0 && elemLon != 0)
                        {
                            var dist = HaversineDistance(latitude, longitude, elemLat, elemLon);
                            var tags = element.Tags ?? new Dictionary<string, string>();
                            tags["source"] = "osm";
                            
                            resultados.Add(new PontoInteresse
                            {
                                IdOsm = element.Id.ToString(),
                                Nome = tagNome,
                                Categoria = categoriaEncontrada,
                                Latitude = elemLat,
                                Longitude = elemLon,
                                DistanciaMetros = dist,
                                Tags = tags
                            });
                        }
                    }
                }
            }

            return resultados.OrderBy(r => r.DistanciaMetros).ToList();
        }

        private string BuildOverpassQuery(double lat, double lon, double radius, List<string> categorias)
        {
            var sb = new StringBuilder();
            sb.AppendLine("[out:json][timeout:25];");
            sb.AppendLine("(");

            var radiusStr = radius.ToString(System.Globalization.CultureInfo.InvariantCulture);
            var latStr = lat.ToString(System.Globalization.CultureInfo.InvariantCulture);
            var lonStr = lon.ToString(System.Globalization.CultureInfo.InvariantCulture);

            foreach (var cat in categorias)
            {
                switch (cat.Trim().ToLowerInvariant())
                {
                    case "mercado":
                        sb.AppendLine($"  nwr[\"shop\"~\"supermarket|convenience\"](around:{radiusStr},{latStr},{lonStr});");
                        break;
                    case "farmacia":
                        sb.AppendLine($"  nwr[\"amenity\"=\"pharmacy\"](around:{radiusStr},{latStr},{lonStr});");
                        break;
                    case "escola":
                        sb.AppendLine($"  nwr[\"amenity\"~\"school|kindergarten|university\"](around:{radiusStr},{latStr},{lonStr});");
                        break;
                    case "padaria":
                        sb.AppendLine($"  nwr[\"shop\"=\"bakery\"](around:{radiusStr},{latStr},{lonStr});");
                        break;
                    case "parque":
                        sb.AppendLine($"  nwr[\"leisure\"=\"park\"](around:{radiusStr},{latStr},{lonStr});");
                        break;
                    case "hospital":
                        sb.AppendLine($"  nwr[\"amenity\"~\"hospital|clinic\"](around:{radiusStr},{latStr},{lonStr});");
                        break;
                }
            }

            sb.AppendLine(");");
            sb.AppendLine("out center;");
            return sb.ToString();
        }

        public static string? DeterminarCategoria(Dictionary<string, string>? tags, List<string> categoriasBuscadas)
        {
            if (tags == null || categoriasBuscadas == null) return null;

            var categoriasNormalizadas = categoriasBuscadas
                .Where(c => !string.IsNullOrWhiteSpace(c))
                .Select(c => c.Trim().ToLowerInvariant())
                .ToHashSet();

            bool HasValue(string key, params string[] values)
            {
                if (!tags.TryGetValue(key, out var tagValue)) return false;
                var splitValues = tagValue.Split(';');
                return splitValues.Any(v => values.Contains(v.Trim()));
            }

            if (categoriasNormalizadas.Contains("mercado") && HasValue("shop", "supermarket", "convenience"))
                return "mercado";
            if (categoriasNormalizadas.Contains("farmacia") && HasValue("amenity", "pharmacy"))
                return "farmacia";
            if (categoriasNormalizadas.Contains("escola") && HasValue("amenity", "school", "kindergarten", "university"))
                return "escola";
            if (categoriasNormalizadas.Contains("padaria") && HasValue("shop", "bakery"))
                return "padaria";
            if (categoriasNormalizadas.Contains("parque") && HasValue("leisure", "park"))
                return "parque";
            if (categoriasNormalizadas.Contains("hospital") && HasValue("amenity", "hospital", "clinic"))
                return "hospital";

            return null;
        }

        private double HaversineDistance(double lat1, double lon1, double lat2, double lon2)
        {
            var R = 6371e3; // Metros
            var p1 = lat1 * Math.PI / 180;
            var p2 = lat2 * Math.PI / 180;
            var dp = (lat2 - lat1) * Math.PI / 180;
            var dl = (lon2 - lon1) * Math.PI / 180;

            var a = Math.Sin(dp / 2) * Math.Sin(dp / 2) +
                    Math.Cos(p1) * Math.Cos(p2) *
                    Math.Sin(dl / 2) * Math.Sin(dl / 2);
            a = Math.Min(1.0, Math.Max(0.0, a));
            var c = 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));

            return R * c;
        }

        private class OverpassResponse
        {
            public List<OverpassElement> Elements { get; set; } = new();
        }

        private class OverpassElement
        {
            public string Type { get; set; } = string.Empty;
            public long Id { get; set; }
            public double Lat { get; set; }
            public double Lon { get; set; }
            public Dictionary<string, string> Tags { get; set; } = new();
            public OverpassCenter? Center { get; set; }
        }

        private class OverpassCenter
        {
            public double Lat { get; set; }
            public double Lon { get; set; }
        }
    }
}
