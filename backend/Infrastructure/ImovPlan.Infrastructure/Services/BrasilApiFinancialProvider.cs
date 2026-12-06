using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using ImovPlan.Application.Services.Interfaces;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;

namespace ImovPlan.Infrastructure.Services
{
    public class BrasilApiFinancialProvider : IFinancialRatesProvider
    {
        private readonly HttpClient _httpClient;
        private readonly IMemoryCache _cache;
        private readonly ILogger<BrasilApiFinancialProvider> _logger;
        private static readonly SemaphoreSlim _fetchLock = new(1, 1);
        private const string CacheKey = "BrasilApi_Taxas_v1";

        public BrasilApiFinancialProvider(
            HttpClient httpClient,
            IMemoryCache cache,
            ILogger<BrasilApiFinancialProvider> logger)
        {
            _httpClient = httpClient;
            _httpClient.BaseAddress = new Uri("https://brasilapi.com.br/api/");
            _cache = cache;
            _logger = logger;
        }

        private async Task<List<TaxaBrasilApiDto>> GetTaxasCachedAsync()
        {
            if (_cache.TryGetValue(CacheKey, out List<TaxaBrasilApiDto>? cached) && cached != null)
            {
                return cached;
            }

            await _fetchLock.WaitAsync();
            try
            {
                if (_cache.TryGetValue(CacheKey, out cached) && cached != null)
                {
                    return cached;
                }

                using var response = await _httpClient.GetAsync("taxas/v1");
                response.EnsureSuccessStatusCode();

                var content = await response.Content.ReadAsStringAsync();
                var options = new JsonSerializerOptions { PropertyNameCaseInsensitive = true };
                var taxas = JsonSerializer.Deserialize<List<TaxaBrasilApiDto>>(content, options) ?? new List<TaxaBrasilApiDto>();

                if (taxas.Count > 0)
                {
                    _cache.Set(CacheKey, taxas, TimeSpan.FromMinutes(30));
                }

                return taxas;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Erro ao buscar taxas da Brasil API");
                return new List<TaxaBrasilApiDto>();
            }
            finally
            {
                _fetchLock.Release();
            }
        }

        private async Task<decimal> GetTaxaAsync(string nome)
        {
            var taxas = await GetTaxasCachedAsync();
            var taxa = taxas.FirstOrDefault(t => string.Equals(t.Nome, nome, StringComparison.OrdinalIgnoreCase));
            return taxa?.Valor ?? 0m;
        }

        public Task<decimal> GetCurrentSelicAsync() => GetTaxaAsync("Selic");

        public Task<decimal> GetCurrentCdiAsync() => GetTaxaAsync("CDI");

        public Task<decimal> GetCurrentIpcaAsync() => GetTaxaAsync("IPCA");
    }

    public class TaxaBrasilApiDto
    {
        public string Nome { get; set; } = string.Empty;
        public decimal Valor { get; set; }
    }
}
