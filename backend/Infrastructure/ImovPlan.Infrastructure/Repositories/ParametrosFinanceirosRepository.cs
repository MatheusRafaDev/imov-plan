using System;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MongoDB.Driver;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using ImovPlan.Infrastructure.Configurations;
using ImovPlan.Infrastructure.Data;

namespace ImovPlan.Infrastructure.Repositories
{
    public class ParametrosFinanceirosRepository : IParametrosFinanceirosRepository
    {
        private readonly AppDbContext _context;
        private readonly IMemoryCache _cache;
        private readonly IMongoCollection<BsonDocument>? _collection;
        private const string CacheKey = "ParametrosFinanceiros_Ativo";

        public ParametrosFinanceirosRepository(
            AppDbContext context,
            IMemoryCache cache,
            IMongoClient? mongoClient = null,
            MongoDbSettings? mongoSettings = null)
        {
            _context = context;
            _cache = cache;

            if (mongoClient != null && !string.IsNullOrWhiteSpace(mongoSettings?.DatabaseName))
            {
                _collection = mongoClient
                    .GetDatabase(mongoSettings.DatabaseName)
                    .GetCollection<BsonDocument>("parametrosFinanceiros");
            }
        }

        public async Task<ParametrosFinanceiros> GetAtivoAsync()
        {
            if (_cache.TryGetValue(CacheKey, out ParametrosFinanceiros? cachedParametros) && cachedParametros != null)
            {
                return cachedParametros;
            }

            if (_collection != null)
            {
                var filter = Builders<BsonDocument>.Filter.Eq("ativo", true)
                    & Builders<BsonDocument>.Filter.Eq("codigo", "default");
                var document = await _collection.Find(filter).FirstOrDefaultAsync();

                if (document != null)
                {
                    var parametrosLegados = BsonSerializer.Deserialize<ParametrosFinanceiros>(document);
                    var camposAusentes = !document.Contains("taxaSelicAnualPadrao")
                        || !document.Contains("taxaTrMensalPoupanca");

                    PreencherCamposAdicionados(parametrosLegados);
                    if (camposAusentes)
                    {
                        var update = Builders<BsonDocument>.Update
                            .Set("taxaSelicAnualPadrao", new Decimal128(parametrosLegados.TaxaSelicAnualPadrao!.Value))
                            .Set("taxaTrMensalPoupanca", new Decimal128(parametrosLegados.TaxaTrMensalPoupanca!.Value));
                        await _collection.UpdateOneAsync(
                            Builders<BsonDocument>.Filter.Eq("_id", document["_id"]),
                            update);
                    }

                    _cache.Set(CacheKey, parametrosLegados, TimeSpan.FromMinutes(30));
                    return parametrosLegados;
                }
            }

            var parametros = await _context.ParametrosFinanceiros
                .FirstOrDefaultAsync(p => p.Ativo && p.Codigo == "default");

            if (parametros != null)
            {
                if (PreencherCamposAdicionados(parametros))
                {
                    await _context.SaveChangesAsync();
                }

                _context.Entry(parametros).State = EntityState.Detached;
                _cache.Set(CacheKey, parametros, TimeSpan.FromMinutes(30));
                return parametros;
            }

            parametros = ParametrosFinanceiros.Default();
            _context.ParametrosFinanceiros.Add(parametros);
            await _context.SaveChangesAsync();
            _context.Entry(parametros).State = EntityState.Detached;
            _cache.Set(CacheKey, parametros, TimeSpan.FromMinutes(30));
            return parametros;
        }

        public async Task<ParametrosFinanceiros> UpsertAsync(ParametrosFinanceiros parametros)
        {
            var codigo = string.IsNullOrWhiteSpace(parametros.Codigo) ? "default" : parametros.Codigo.Trim();
            parametros.Codigo = codigo;
            parametros.Ativo = true;
            parametros.AtualizadoEm = DateTime.UtcNow;
            PreencherCamposAdicionados(parametros);

            var existing = await _context.ParametrosFinanceiros
                .FirstOrDefaultAsync(p => p.Codigo == codigo);

            if (existing == null)
            {
                _context.ParametrosFinanceiros.Add(parametros);
                await _context.SaveChangesAsync();
                _cache.Remove(CacheKey);
                return parametros;
            }

            existing.Descricao = parametros.Descricao;
            existing.TaxaCdiAnualPadrao = parametros.TaxaCdiAnualPadrao;
            existing.TaxaSelicAnualPadrao = parametros.TaxaSelicAnualPadrao;
            existing.TaxaTrMensalPoupanca = parametros.TaxaTrMensalPoupanca;
            existing.PercentualCdiPadrao = parametros.PercentualCdiPadrao;
            existing.PrazoMaxSimulacaoMeses = parametros.PrazoMaxSimulacaoMeses;
            existing.PrazoFinanciamentoPadraoMeses = parametros.PrazoFinanciamentoPadraoMeses;
            existing.TaxaFinanciamentoAnualPadrao = parametros.TaxaFinanciamentoAnualPadrao;
            existing.TaxaMcmvAnualPadrao = parametros.TaxaMcmvAnualPadrao;
            existing.TaxaSbpeAnualPadrao = parametros.TaxaSbpeAnualPadrao;
            existing.LimiteComprometimentoRenda = parametros.LimiteComprometimentoRenda;
            existing.FgtsPercentualParcela = parametros.FgtsPercentualParcela;
            existing.CustoItbiPadrao = parametros.CustoItbiPadrao;
            existing.CustoEscrituraPadrao = parametros.CustoEscrituraPadrao;
            existing.CustoRegistroPadrao = parametros.CustoRegistroPadrao;
            existing.ItbiIsencaoSp = parametros.ItbiIsencaoSp;
            existing.TetoSfh = parametros.TetoSfh;
            existing.ItbiCheio = parametros.ItbiCheio;
            existing.ItbiSfh = parametros.ItbiSfh;
            existing.CapCustosCompra = parametros.CapCustosCompra;
            existing.Investimentos = parametros.Investimentos;
            existing.AliquotasIr = parametros.AliquotasIr;
            existing.FaixasCartorio = parametros.FaixasCartorio;
            existing.BancosFinanciamento = parametros.BancosFinanciamento;
            existing.AtualizadoEm = parametros.AtualizadoEm;

            _context.ParametrosFinanceiros.Update(existing);
            await _context.SaveChangesAsync();
            _cache.Remove(CacheKey);
            return existing;
        }

        private static bool PreencherCamposAdicionados(ParametrosFinanceiros parametros)
        {
            var alterado = false;

            if (!parametros.TaxaSelicAnualPadrao.HasValue)
            {
                parametros.TaxaSelicAnualPadrao = 13.75m;
                alterado = true;
            }

            if (!parametros.TaxaTrMensalPoupanca.HasValue)
            {
                parametros.TaxaTrMensalPoupanca = 0m;
                alterado = true;
            }

            return alterado;
        }
    }
}
