using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using MongoDB.Driver;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using ImovPlan.Infrastructure.Configurations;
using ImovPlan.Infrastructure.Data;

namespace ImovPlan.Infrastructure.Repositories
{
    public class HistoricoSimulacaoRepository : IHistoricoSimulacaoRepository
    {
        private readonly AppDbContext _context;
        private readonly IMongoCollection<HistoricoSimulacao>? _historicosColl;
        private readonly IMongoCollection<EvolucaoMensalSimulacao>? _evolucoesColl;

        public HistoricoSimulacaoRepository(
            AppDbContext context,
            IMongoClient? mongoClient = null,
            MongoDbSettings? mongoSettings = null,
            IConfiguration? configuration = null)
        {
            _context = context;

            if (mongoClient != null)
            {
                var dbName = configuration?["MONGO_DATABASE_NAME"]
                    ?? mongoSettings?.DatabaseName
                    ?? configuration?["MongoDbSettings:DatabaseName"]
                    ?? "ImovPlanDb";

                var db = mongoClient.GetDatabase(dbName);
                _historicosColl = db.GetCollection<HistoricoSimulacao>("historicoSimulacoes");
                _evolucoesColl = db.GetCollection<EvolucaoMensalSimulacao>("evolucaoMensalSimulacoes");
            }
        }

        public async Task<HistoricoSimulacao?> GetUltimoByPlanejamentoIdAsync(string planejamentoId)
        {
            if (string.IsNullOrEmpty(planejamentoId) || !MongoDB.Bson.ObjectId.TryParse(planejamentoId, out _))
                return null;

            if (_historicosColl != null)
            {
                var filter = Builders<HistoricoSimulacao>.Filter.Eq(s => s.PlanejamentoId, planejamentoId);
                return await _historicosColl.Find(filter)
                    .SortByDescending(s => s.GeradoEm)
                    .FirstOrDefaultAsync();
            }

            return await _context.HistoricosSimulacao
                .AsNoTracking()
                .Where(s => s.PlanejamentoId == planejamentoId)
                .OrderByDescending(s => s.GeradoEm)
                .FirstOrDefaultAsync();
        }

        public async Task<IEnumerable<HistoricoSimulacao>> GetUltimosByPlanejamentoIdsAsync(IEnumerable<string> planejamentoIds)
        {
            var ids = planejamentoIds
                .Where(id => MongoDB.Bson.ObjectId.TryParse(id, out _))
                .Distinct()
                .ToList();

            if (ids.Count == 0)
                return Enumerable.Empty<HistoricoSimulacao>();

            if (_historicosColl != null)
            {
                var filter = Builders<HistoricoSimulacao>.Filter.In(s => s.PlanejamentoId, ids);
                var registros = await _historicosColl.Find(filter)
                    .SortByDescending(s => s.GeradoEm)
                    .ToListAsync();

                return registros
                    .GroupBy(r => r.PlanejamentoId)
                    .Select(g => g.First());
            }

            var registrosEf = await _context.HistoricosSimulacao
                .AsNoTracking()
                .Where(s => ids.Contains(s.PlanejamentoId))
                .OrderByDescending(s => s.GeradoEm)
                .ToListAsync();

            return registrosEf
                .GroupBy(r => r.PlanejamentoId)
                .Select(g => g.First());
        }

        public async Task<IEnumerable<HistoricoSimulacao>> GetAllByPlanejamentoIdAsync(string planejamentoId)
        {
            if (string.IsNullOrEmpty(planejamentoId) || !MongoDB.Bson.ObjectId.TryParse(planejamentoId, out _))
                return Enumerable.Empty<HistoricoSimulacao>();

            if (_historicosColl != null)
            {
                var filter = Builders<HistoricoSimulacao>.Filter.Eq(s => s.PlanejamentoId, planejamentoId);
                return await _historicosColl.Find(filter)
                    .SortByDescending(s => s.GeradoEm)
                    .ToListAsync();
            }

            return await _context.HistoricosSimulacao
                .AsNoTracking()
                .Where(s => s.PlanejamentoId == planejamentoId)
                .OrderByDescending(s => s.GeradoEm)
                .ToListAsync();
        }

        public async Task<HistoricoSimulacao> AddAsync(HistoricoSimulacao registro)
        {
            if (_historicosColl != null)
            {
                await _historicosColl.InsertOneAsync(registro);
                return registro;
            }

            _context.HistoricosSimulacao.Add(registro);
            await _context.SaveChangesAsync();
            return registro;
        }

        public async Task<IEnumerable<EvolucaoMensalSimulacao>> GetEvolucaoBySimulacaoIdAsync(string simulacaoId)
        {
            if (string.IsNullOrEmpty(simulacaoId) || !MongoDB.Bson.ObjectId.TryParse(simulacaoId, out _))
                return new List<EvolucaoMensalSimulacao>();

            if (_evolucoesColl != null)
            {
                var filter = Builders<EvolucaoMensalSimulacao>.Filter.Eq(e => e.SimulacaoId, simulacaoId);
                return await _evolucoesColl.Find(filter).SortBy(e => e.Mes).ToListAsync();
            }

            return await _context.EvolucoesMensaisSimulacao
                .AsNoTracking()
                .Where(e => e.SimulacaoId == simulacaoId)
                .OrderBy(e => e.Mes)
                .ToListAsync();
        }

        public async Task<IEnumerable<EvolucaoMensalSimulacao>> GetEvolucaoBySimulacaoIdsAsync(IEnumerable<string> simulacaoIds)
        {
            var ids = simulacaoIds
                .Where(id => MongoDB.Bson.ObjectId.TryParse(id, out _))
                .Distinct()
                .ToList();

            if (ids.Count == 0)
                return Enumerable.Empty<EvolucaoMensalSimulacao>();

            if (_evolucoesColl != null)
            {
                var filter = Builders<EvolucaoMensalSimulacao>.Filter.In(e => e.SimulacaoId, ids);
                return await _evolucoesColl.Find(filter)
                    .SortBy(e => e.Mes)
                    .ToListAsync();
            }

            return await _context.EvolucoesMensaisSimulacao
                .AsNoTracking()
                .Where(e => ids.Contains(e.SimulacaoId))
                .OrderBy(e => e.Mes)
                .ToListAsync();
        }

        public async Task DeleteAsync(string id)
        {
            if (string.IsNullOrEmpty(id) || !MongoDB.Bson.ObjectId.TryParse(id, out _))
                return;

            if (_evolucoesColl != null && _historicosColl != null)
            {
                var filterEvolucoes = Builders<EvolucaoMensalSimulacao>.Filter.Eq(e => e.SimulacaoId, id);
                await _evolucoesColl.DeleteManyAsync(filterEvolucoes);

                var filterHistorico = Builders<HistoricoSimulacao>.Filter.Eq(s => s.Id, id);
                await _historicosColl.DeleteOneAsync(filterHistorico);
            }
            else
            {
                var evolucoes = await _context.EvolucoesMensaisSimulacao
                    .Where(e => e.SimulacaoId == id)
                    .ToListAsync();
                if (evolucoes.Any())
                    _context.EvolucoesMensaisSimulacao.RemoveRange(evolucoes);

                var existing = await _context.HistoricosSimulacao.FirstOrDefaultAsync(s => s.Id == id);
                if (existing != null)
                    _context.HistoricosSimulacao.Remove(existing);

                if (evolucoes.Any() || existing != null)
                    await _context.SaveChangesAsync();
            }

            _context.ChangeTracker.Clear();
        }

        public async Task DeleteAllByPlanejamentoIdAsync(string planejamentoId)
        {
            if (string.IsNullOrEmpty(planejamentoId) || !MongoDB.Bson.ObjectId.TryParse(planejamentoId, out _))
                return;

            if (_historicosColl != null && _evolucoesColl != null)
            {
                var filterHistoricos = Builders<HistoricoSimulacao>.Filter.Eq(s => s.PlanejamentoId, planejamentoId);
                var projection = Builders<HistoricoSimulacao>.Projection.Expression(s => s.Id);
                var simIds = await _historicosColl.Find(filterHistoricos).Project(projection).ToListAsync();

                if (!simIds.Any()) return;

                var filterEvolucoes = Builders<EvolucaoMensalSimulacao>.Filter.In(e => e.SimulacaoId, simIds);
                await _evolucoesColl.DeleteManyAsync(filterEvolucoes);
                await _historicosColl.DeleteManyAsync(filterHistoricos);
            }
            else
            {
                var historicos = await _context.HistoricosSimulacao
                    .Where(s => s.PlanejamentoId == planejamentoId)
                    .ToListAsync();
                if (!historicos.Any()) return;

                var simIds = historicos.Select(h => h.Id).ToList();
                var evolucoes = await _context.EvolucoesMensaisSimulacao
                    .Where(e => simIds.Contains(e.SimulacaoId))
                    .ToListAsync();

                if (evolucoes.Any())
                    _context.EvolucoesMensaisSimulacao.RemoveRange(evolucoes);
                _context.HistoricosSimulacao.RemoveRange(historicos);
                await _context.SaveChangesAsync();
            }

            _context.ChangeTracker.Clear();
        }

        public async Task AddEvolucaoAsync(IEnumerable<EvolucaoMensalSimulacao> evolucao)
        {
            var list = evolucao?.ToList();
            if (list == null || list.Count == 0) return;

            if (_evolucoesColl != null)
            {
                await _evolucoesColl.InsertManyAsync(list);
            }
            else
            {
                _context.EvolucoesMensaisSimulacao.AddRange(list);
                await _context.SaveChangesAsync();
            }

            _context.ChangeTracker.Clear();
        }
    }
}
