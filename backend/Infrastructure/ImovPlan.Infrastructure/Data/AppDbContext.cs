using Microsoft.EntityFrameworkCore;
using MongoDB.EntityFrameworkCore.Extensions;
using ImovPlan.Domain.Entities;

namespace ImovPlan.Infrastructure.Data
{
    public class AppDbContext : DbContext
    {
        // Core collections
        public virtual DbSet<Participante> Participantes { get; init; }
        public virtual DbSet<Planejamento> Planejamentos { get; init; }
        public virtual DbSet<Usuario> Usuarios { get; init; }

        // Related collections
        public virtual DbSet<AporteExtra> AportesExtras { get; init; }
        public virtual DbSet<GastoDetalhado> GastosDetalhados { get; init; }
        public virtual DbSet<HistoricoAporte> HistoricosAportes { get; init; }
        public virtual DbSet<HistoricoSimulacao> HistoricosSimulacao { get; init; }
        public virtual DbSet<EvolucaoMensalSimulacao> EvolucoesMensaisSimulacao { get; init; }
        public virtual DbSet<ParametrosFinanceiros> ParametrosFinanceiros { get; init; }
        public virtual DbSet<PontoInteresseCache> PontosInteresseCache { get; init; }
        public virtual DbSet<AuditEvent> AuditEvents { get; init; }

        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
        {
            if (Database != null)
            {
                Database.AutoTransactionBehavior = AutoTransactionBehavior.Never;
            }
        }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            if (Database.ProviderName != "Microsoft.EntityFrameworkCore.InMemory")
            {
                // Core collection mappings
                modelBuilder.Entity<Participante>().ToCollection("participantes");
                modelBuilder.Entity<Planejamento>().ToCollection("planejamentos");
                modelBuilder.Entity<Usuario>().ToCollection("usuarios");

                // Related collection mappings
                modelBuilder.Entity<AporteExtra>().ToCollection("aportesExtras");
                modelBuilder.Entity<GastoDetalhado>().ToCollection("gastosDetalhados");
                modelBuilder.Entity<HistoricoAporte>().ToCollection("historicoAportes");
                modelBuilder.Entity<HistoricoSimulacao>().ToCollection("historicoSimulacoes");
                modelBuilder.Entity<EvolucaoMensalSimulacao>().ToCollection("evolucaoMensalSimulacoes");
                modelBuilder.Entity<ParametrosFinanceiros>().ToCollection("parametrosFinanceiros");
                modelBuilder.Entity<PontoInteresseCache>().ToCollection("pontosInteresseCache");
                modelBuilder.Entity<AuditEvent>().ToCollection("auditEvents");
            }

            // Owned entity mappings
            modelBuilder.Entity<Planejamento>().OwnsOne(p => p.CustosCompra);
            modelBuilder.Entity<Participante>().OwnsOne(p => p.PatrimonioInicial);
            modelBuilder.Entity<HistoricoSimulacao>().OwnsMany(h => h.ParticipantesSnapshot);
            modelBuilder.Entity<EvolucaoMensalSimulacao>().OwnsMany(e => e.Participantes);
            modelBuilder.Entity<ParametrosFinanceiros>().OwnsMany(p => p.AliquotasIr);
            modelBuilder.Entity<ParametrosFinanceiros>().OwnsMany(p => p.FaixasCartorio);
            modelBuilder.Entity<ParametrosFinanceiros>().OwnsMany(p => p.BancosFinanciamento);
            modelBuilder.Entity<ParametrosFinanceiros>().OwnsMany(p => p.Investimentos);
            // These fields were added after the first configuration document was
            // already in production. They must remain optional at the storage
            // level so legacy documents can be read and backfilled.
            modelBuilder.Entity<ParametrosFinanceiros>().Property(p => p.TaxaSelicAnualPadrao).IsRequired(false);
            modelBuilder.Entity<ParametrosFinanceiros>().Property(p => p.TaxaTrMensalPoupanca).IsRequired(false);
            modelBuilder.Entity<Participante>().Property(p => p.MetaIndividual).IsRequired(false);
            modelBuilder.Entity<PontoInteresseCache>().OwnsMany(c => c.Resultados, r =>
            {
                if (Database.ProviderName == "Microsoft.EntityFrameworkCore.InMemory")
                {
                    r.Ignore(p => p.Tags);
                }
            });

            // Indexes for frequently queried collections
            modelBuilder.Entity<Participante>()
                .HasIndex(p => p.PlanejamentoId);

            modelBuilder.Entity<AporteExtra>(entity =>
            {
                entity.Property(a => a.Revertido).IsRequired(false);
                entity.Property(a => a.Tipo).IsRequired(false);
                entity.Property(a => a.Motivo).IsRequired(false);
                entity.Property(a => a.RevertidoEm).IsRequired(false);
                entity.Property(a => a.CreatedAt).IsRequired(false);
            });

            modelBuilder.Entity<AporteExtra>()
                .HasIndex(a => a.PlanejamentoId);

            modelBuilder.Entity<HistoricoAporte>()
                .HasIndex(a => new { a.PlanejamentoId, a.ParticipanteId, a.Mes });

            modelBuilder.Entity<Planejamento>()
                .HasIndex(o => o.SessionId);

            modelBuilder.Entity<Planejamento>()
                .HasIndex(o => o.UsuarioId);

            modelBuilder.Entity<HistoricoSimulacao>()
                .HasIndex(s => s.PlanejamentoId);

            modelBuilder.Entity<EvolucaoMensalSimulacao>()
                .HasIndex(e => e.SimulacaoId);

            modelBuilder.Entity<ParametrosFinanceiros>()
                .HasIndex(p => p.Codigo);
        }
    }
}
