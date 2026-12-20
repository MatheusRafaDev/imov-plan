using System.Collections.Generic;
using System.Threading.Tasks;
using System.Linq;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using MongoDB.Bson;
using MongoDB.Driver;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using ImovPlan.Infrastructure.Configurations;
using ImovPlan.Infrastructure.Data;

namespace ImovPlan.Infrastructure.Repositories
{
    public class AporteExtraRepository : IAporteExtraRepository
    {
        private readonly AppDbContext _context;
        private readonly IMongoClient? _mongoClient;
        private readonly MongoDbSettings? _mongoSettings;
        private readonly ILogger<AporteExtraRepository> _logger;

        public AporteExtraRepository(
            AppDbContext context,
            IMongoClient? mongoClient = null,
            MongoDbSettings? mongoSettings = null,
            ILogger<AporteExtraRepository>? logger = null)
        {
            _context = context;
            _mongoClient = mongoClient;
            _mongoSettings = mongoSettings;
            _logger = logger ?? Microsoft.Extensions.Logging.Abstractions.NullLogger<AporteExtraRepository>.Instance;
        }

        public async Task<IEnumerable<AporteExtra>> GetByPlanejamentoIdAsync(string planejamentoId)
        {
            if (string.IsNullOrEmpty(planejamentoId) || !ObjectId.TryParse(planejamentoId, out _))
                return Enumerable.Empty<AporteExtra>();

            if (_mongoClient != null && _mongoSettings != null)
            {
                return await MongoDbRepositoryHelper.FindByPlanejamentoIdAsync<AporteExtra>(
                    _mongoClient,
                    _mongoSettings,
                    _logger,
                    "aportesExtras",
                    planejamentoId);
            }

            return await _context.AportesExtras
                .Where(a => a.PlanejamentoId == planejamentoId)
                .ToListAsync();
        }

        public async Task<IEnumerable<AporteExtra>> GetByParticipanteIdAsync(string participanteId)
        {
            if (string.IsNullOrEmpty(participanteId))
                return Enumerable.Empty<AporteExtra>();

            return await _context.AportesExtras
                .Where(a => a.ParticipanteId != null && a.ParticipanteId == participanteId)
                .ToListAsync();
        }

        public async Task<AporteExtra> AddAsync(AporteExtra aporte)
        {
            _context.AportesExtras.Add(aporte);
            await _context.SaveChangesAsync();
            return aporte;
        }

        public async Task AddRangeAsync(IEnumerable<AporteExtra> aportes)
        {
            var list = aportes.ToList();
            if (list.Count == 0) return;
            _context.AportesExtras.AddRange(list);
            await _context.SaveChangesAsync();
        }

        public async Task DeleteByPlanejamentoIdAsync(string planejamentoId)
        {
            if (string.IsNullOrEmpty(planejamentoId) || !ObjectId.TryParse(planejamentoId, out _))
                return;

            if (_mongoClient != null && _mongoSettings != null)
            {
                await MongoDbRepositoryHelper.DeleteByPlanejamentoIdAsync(
                    _mongoClient,
                    _mongoSettings,
                    "aportesExtras",
                    planejamentoId);
                return;
            }

            var aportes = await _context.AportesExtras
                .Where(a => a.PlanejamentoId == planejamentoId)
                .ToListAsync();
                
            if (aportes.Any())
            {
                _context.AportesExtras.RemoveRange(aportes);
                await _context.SaveChangesAsync();
            }
        }
    }
}
