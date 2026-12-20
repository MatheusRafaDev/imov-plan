using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using MongoDB.Bson;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using ImovPlan.Infrastructure.Data;

namespace ImovPlan.Infrastructure.Repositories
{
    public class PlanejamentoRepository : IPlanejamentoRepository
    {
        private readonly AppDbContext _context;

        public PlanejamentoRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task<Planejamento?> GetByIdAsync(string id)
        {
            if (string.IsNullOrEmpty(id) || !ObjectId.TryParse(id, out _))
                return null;

            return await _context.Planejamentos.AsNoTracking().FirstOrDefaultAsync(o => o.Id == id);
        }

        public async Task<Planejamento?> GetBySessionIdAsync(string sessionId)
        {
            if (string.IsNullOrEmpty(sessionId))
                return null;

            return await _context.Planejamentos.AsNoTracking().FirstOrDefaultAsync(o => o.SessionId == sessionId && o.Status == "Draft");
        }

        public async Task<Planejamento?> GetByUsuarioIdAsync(string usuarioId)
        {
            if (string.IsNullOrEmpty(usuarioId) || !ObjectId.TryParse(usuarioId, out _))
                return null;

            return await _context.Planejamentos
                .AsNoTracking()
                .Where(p => p.UsuarioId == usuarioId)
                .OrderByDescending(p => p.CreatedAt)
                .FirstOrDefaultAsync();
        }

        public async Task<List<Planejamento>> GetAllByUsuarioIdAsync(string usuarioId)
        {
            if (string.IsNullOrEmpty(usuarioId) || !ObjectId.TryParse(usuarioId, out _))
                return new List<Planejamento>();

            return await _context.Planejamentos
                .AsNoTracking()
                .Where(p => p.UsuarioId == usuarioId)
                .OrderByDescending(p => p.CreatedAt)
                .ToListAsync();
        }

        public async Task<Planejamento> CreateAsync(Planejamento planejamento)
        {
            _context.Planejamentos.Add(planejamento);
            await _context.SaveChangesAsync();
            return planejamento;
        }

        public async Task UpdateAsync(string id, Planejamento planejamento)
        {
            if (string.IsNullOrEmpty(id) || !ObjectId.TryParse(id, out _))
                return;

            var existing = await _context.Planejamentos.FirstOrDefaultAsync(o => o.Id == id);
            if (existing != null)
            {
                existing.NomePlano = planejamento.NomePlano;
                existing.ValorImovel = planejamento.ValorImovel;
                existing.PercentualEntrada = planejamento.PercentualEntrada;
                existing.PercentualCustosExtras = planejamento.PercentualCustosExtras;
                existing.MetaGeral = planejamento.MetaGeral;
                existing.ValorJaGuardado = planejamento.ValorJaGuardado;
                existing.PrazoMaxMeses = planejamento.PrazoMaxMeses;
                existing.TaxaCdiAnual = planejamento.TaxaCdiAnual;
                existing.PercentualCdi = planejamento.PercentualCdi;
                existing.DataInicio = planejamento.DataInicio;
                existing.BancoEscolhidoId = planejamento.BancoEscolhidoId;
                existing.BancoEscolhidoNome = planejamento.BancoEscolhidoNome;
                existing.BancoEscolhidoTaxa = planejamento.BancoEscolhidoTaxa;
                existing.ParticipantesIds = planejamento.ParticipantesIds;
                existing.MesesConcluidos = planejamento.MesesConcluidos;
                existing.TipoInvestimento = planejamento.TipoInvestimento;
                existing.Status = planejamento.Status;
                existing.UsuarioId = planejamento.UsuarioId;
                existing.SessionId = planejamento.SessionId;
                existing.Estado = planejamento.Estado;
                existing.Cidade = planejamento.Cidade;

                if (planejamento.CustosCompra != null)
                {
                    if (existing.CustosCompra != null)
                    {
                        existing.CustosCompra.ValorEntrada = planejamento.CustosCompra.ValorEntrada;
                        existing.CustosCompra.TotalNecessario = planejamento.CustosCompra.TotalNecessario;
                        existing.CustosCompra.CustoITBI = planejamento.CustosCompra.CustoITBI;
                        existing.CustosCompra.CustoEscritura = planejamento.CustosCompra.CustoEscritura;
                        existing.CustosCompra.CustoRegistro = planejamento.CustosCompra.CustoRegistro;
                        existing.CustosCompra.CalculadoEm = planejamento.CustosCompra.CalculadoEm;
                    }
                    else
                    {
                        existing.CustosCompra = new CustosCompra
                        {
                            ValorEntrada = planejamento.CustosCompra.ValorEntrada,
                            TotalNecessario = planejamento.CustosCompra.TotalNecessario,
                            CustoITBI = planejamento.CustosCompra.CustoITBI,
                            CustoEscritura = planejamento.CustosCompra.CustoEscritura,
                            CustoRegistro = planejamento.CustosCompra.CustoRegistro,
                            CalculadoEm = planejamento.CustosCompra.CalculadoEm
                        };
                    }
                }
                else
                {
                    existing.CustosCompra = null;
                }

                if (_context.Entry(existing).State == EntityState.Detached)
                {
                    _context.Planejamentos.Update(existing);
                }
                await _context.SaveChangesAsync();
            }
        }

        public async Task DeleteAsync(string id)
        {
            if (string.IsNullOrEmpty(id) || !ObjectId.TryParse(id, out _))
                return;

            var existing = await _context.Planejamentos.FirstOrDefaultAsync(o => o.Id == id);
            if (existing != null)
            {
                _context.Planejamentos.Remove(existing);
                await _context.SaveChangesAsync();
            }
        }
    }
}
