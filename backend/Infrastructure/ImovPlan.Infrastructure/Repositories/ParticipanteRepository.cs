using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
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
    public class ParticipanteRepository : IParticipanteRepository
    {
        private readonly AppDbContext _context;
        private readonly IMongoClient? _mongoClient;
        private readonly MongoDbSettings? _mongoSettings;
        private readonly ILogger<ParticipanteRepository> _logger;

        public ParticipanteRepository(
            AppDbContext context,
            IMongoClient? mongoClient = null,
            MongoDbSettings? mongoSettings = null,
            ILogger<ParticipanteRepository>? logger = null)
        {
            _context = context;
            _mongoClient = mongoClient;
            _mongoSettings = mongoSettings;
            _logger = logger ?? Microsoft.Extensions.Logging.Abstractions.NullLogger<ParticipanteRepository>.Instance;
        }

        public async Task<Participante?> GetByIdAsync(string id)
        {
            if (string.IsNullOrEmpty(id) || !ObjectId.TryParse(id, out _))
                return null;

            if (_mongoClient != null && _mongoSettings != null)
            {
                return await MongoDbRepositoryHelper.FindByIdAsync<Participante>(
                    _mongoClient,
                    _mongoSettings,
                    _logger,
                    "participantes",
                    id);
            }

            return await _context.Participantes.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id);
        }

        public async Task<IEnumerable<Participante>> GetByPlanejamentoIdAsync(string planejamentoId)
        {
            if (string.IsNullOrEmpty(planejamentoId) || !ObjectId.TryParse(planejamentoId, out _))
                return Enumerable.Empty<Participante>();

            if (_mongoClient != null && _mongoSettings != null)
            {
                return await MongoDbRepositoryHelper.FindByPlanejamentoIdAsync<Participante>(
                    _mongoClient,
                    _mongoSettings,
                    _logger,
                    "participantes",
                    planejamentoId);
            }

            return await _context.Participantes
                .AsNoTracking()
                .Where(p => p.PlanejamentoId == planejamentoId)
                .ToListAsync();
        }

        public async Task<Participante> CreateAsync(Participante participante)
        {
            _context.Participantes.Add(participante);
            await _context.SaveChangesAsync();
            return participante;
        }

        public async Task UpdateAsync(string id, Participante participante)
        {
            if (string.IsNullOrEmpty(id) || !ObjectId.TryParse(id, out _))
                return;

            var existing = await _context.Participantes.FirstOrDefaultAsync(p => p.Id == id);
            if (existing != null)
            {
                existing.Nome = participante.Nome;
                existing.RendaMensal = participante.RendaMensal;
                existing.RendaComplementar = participante.RendaComplementar;
                existing.GastosMensais = participante.GastosMensais;
                existing.UsarGastosDetalhados = participante.UsarGastosDetalhados;
                existing.SobraMensal = participante.SobraMensal;
                existing.AporteMensal = participante.AporteMensal;
                existing.MetaIndividual = participante.MetaIndividual;
                existing.DiaAporte = participante.DiaAporte;
                existing.ValorAtual = participante.ValorAtual;
                existing.DataValorAtual = participante.DataValorAtual;

                if (participante.PatrimonioInicial != null)
                {
                    if (existing.PatrimonioInicial != null)
                    {
                        existing.PatrimonioInicial.Valor = participante.PatrimonioInicial.Valor;
                        existing.PatrimonioInicial.Fonte = participante.PatrimonioInicial.Fonte;
                        existing.PatrimonioInicial.TipoInvestimento = participante.PatrimonioInicial.TipoInvestimento;
                        existing.PatrimonioInicial.RegistradoEm = participante.PatrimonioInicial.RegistradoEm;
                    }
                    else
                    {
                        existing.PatrimonioInicial = new PatrimonioInicial
                        {
                            Valor = participante.PatrimonioInicial.Valor,
                            Fonte = participante.PatrimonioInicial.Fonte,
                            TipoInvestimento = participante.PatrimonioInicial.TipoInvestimento,
                            RegistradoEm = participante.PatrimonioInicial.RegistradoEm
                        };
                    }
                }
                else
                {
                    existing.PatrimonioInicial = null;
                }

                if (_context.Entry(existing).State == EntityState.Detached)
                {
                    _context.Participantes.Update(existing);
                }
                await _context.SaveChangesAsync();
            }
        }

        public async Task DeleteAsync(string id)
        {
            if (string.IsNullOrEmpty(id) || !ObjectId.TryParse(id, out _))
                return;

            var existing = await _context.Participantes.FirstOrDefaultAsync(p => p.Id == id);
            if (existing != null)
            {
                _context.Participantes.Remove(existing);
                await _context.SaveChangesAsync();
            }
        }
    }
}
