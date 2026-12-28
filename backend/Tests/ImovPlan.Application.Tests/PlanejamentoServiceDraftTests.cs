using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ImovPlan.Application.DTOs;
using ImovPlan.Application.Services;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using ImovPlan.Infrastructure.Data;
using ImovPlan.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using MongoDB.Bson;
using Moq;
using Xunit;

namespace ImovPlan.Application.Tests
{
    public class PlanejamentoServiceDraftTests
    {
        [Fact]
        public async Task ExportarDadosUsuarioAsync_DeveIncluirRascunhoESimulacoesDoUsuario()
        {
            var options = new DbContextOptionsBuilder<AppDbContext>()
                .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
                .Options;

            using var context = new AppDbContext(options);
            var planRepo = new PlanejamentoRepository(context);
            var partRepo = new ParticipanteRepository(context);
            var extraRepo = new AporteExtraRepository(context);
            var histRepo = new HistoricoAporteRepository(context);
            var gastoRepo = new GastoDetalhadoRepository(context);
            var paramRepo = new Mock<IParametrosFinanceirosRepository>();
            paramRepo.Setup(r => r.GetAtivoAsync()).ReturnsAsync((ParametrosFinanceiros)null!);
            var simRepo = new HistoricoSimulacaoRepository(context);
            var userId = ObjectId.GenerateNewId().ToString();
            var planId = ObjectId.GenerateNewId().ToString();

            context.Planejamentos.Add(new Planejamento
            {
                Id = planId,
                UsuarioId = userId,
                NomePlano = "Plano completo",
                ValorImovel = 500000m,
            });
            context.Participantes.Add(new Participante
            {
                Id = ObjectId.GenerateNewId().ToString(),
                PlanejamentoId = planId,
                Nome = "Matheus",
                AporteMensal = 1200m,
                MetaIndividual = 45000m,
            });
            context.HistoricosSimulacao.Add(new HistoricoSimulacao
            {
                Id = ObjectId.GenerateNewId().ToString(),
                PlanejamentoId = planId,
                TotalAcumulado = 50000m,
            });
            context.HistoricosAportes.Add(new HistoricoAporte
            {
                PlanejamentoId = planId,
                Mes = 3,
                ValorEditado = 1500m,
            });
            await context.SaveChangesAsync();

            var service = new PlanejamentoService(
                planRepo, partRepo, extraRepo, histRepo, gastoRepo, paramRepo.Object, simRepo,
                NullLogger<PlanejamentoService>.Instance);

            var exportacao = await service.ExportarDadosUsuarioAsync(userId);

            Assert.Equal(userId, exportacao.UsuarioId);
            var plano = Assert.Single(exportacao.Planos);
            Assert.Equal("Plano completo", plano.Planejamento.NomePlano);
            Assert.Equal("Matheus", Assert.Single(plano.Rascunho!.Pessoas!).Nome);
            Assert.Equal(45000m, Assert.Single(plano.Rascunho.Pessoas!).Meta_individual);
            Assert.Equal(1500m, Assert.Single(plano.HistoricoAportes).ValorEditado);
            Assert.Equal(50000m, Assert.Single(plano.Simulacoes).TotalAcumulado);
        }

        [Fact]
        public async Task UpdateDraftAsync_ReferenciaOrfaUnica_DeveMigrarParaPessoaSemEdicao()
        {
            var options = new DbContextOptionsBuilder<AppDbContext>()
                .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
                .Options;

            using var context = new AppDbContext(options);
            var planRepo = new PlanejamentoRepository(context);
            var partRepo = new ParticipanteRepository(context);
            var extraRepo = new AporteExtraRepository(context);
            var histRepo = new HistoricoAporteRepository(context);
            var gastoRepo = new GastoDetalhadoRepository(context);
            var paramRepo = new Mock<IParametrosFinanceirosRepository>();
            paramRepo.Setup(r => r.GetAtivoAsync()).ReturnsAsync((ParametrosFinanceiros)null!);
            var simRepo = new Mock<IHistoricoSimulacaoRepository>().Object;
            var planId = ObjectId.GenerateNewId().ToString();
            var userId = ObjectId.GenerateNewId().ToString();
            var matheusId = ObjectId.GenerateNewId().ToString();
            var rayaneId = ObjectId.GenerateNewId().ToString();
            var orphanId = ObjectId.GenerateNewId().ToString();

            context.Planejamentos.Add(new Planejamento
            {
                Id = planId,
                UsuarioId = userId,
                ParticipantesIds = new List<string> { matheusId, rayaneId }
            });
            context.Participantes.AddRange(
                new Participante { Id = matheusId, PlanejamentoId = planId, Nome = "Matheus" },
                new Participante { Id = rayaneId, PlanejamentoId = planId, Nome = "Rayane" });
            await context.SaveChangesAsync();

            var service = new PlanejamentoService(
                planRepo, partRepo, extraRepo, histRepo, gastoRepo, paramRepo.Object, simRepo,
                NullLogger<PlanejamentoService>.Instance);
            var draft = new PlanoDraftDto
            {
                Pessoas = new List<PessoaDraftDto>
                {
                    new() { Id = matheusId, Nome = "Matheus" },
                    new() { Id = rayaneId, Nome = "Rayane" }
                },
                AportesRegularesEditadosPorPessoa = new Dictionary<string, Dictionary<int, decimal>>
                {
                    { matheusId, new Dictionary<int, decimal> { { 1, 1900m } } },
                    { orphanId, new Dictionary<int, decimal> { { 3, 200m } } }
                }
            };

            Assert.True(await service.UpdateDraftAsync(planId, draft, userId));

            var loaded = await service.GetDraftAsync(planId, userId);
            Assert.Equal(200m, loaded!.AportesRegularesEditadosPorPessoa![rayaneId][3]);
            Assert.False(loaded.AportesRegularesEditadosPorPessoa.ContainsKey(orphanId));
        }

        [Fact]
        public async Task UpdateDraftAsync_ParametrosComZeros_DeveUsarCustosPadrao()
        {
            var options = new DbContextOptionsBuilder<AppDbContext>()
                .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
                .Options;

            using var context = new AppDbContext(options);
            var planRepo = new PlanejamentoRepository(context);
            var partRepo = new ParticipanteRepository(context);
            var extraRepo = new AporteExtraRepository(context);
            var histRepo = new HistoricoAporteRepository(context);
            var gastoRepo = new GastoDetalhadoRepository(context);
            var paramRepo = new Mock<IParametrosFinanceirosRepository>();
            paramRepo.Setup(r => r.GetAtivoAsync()).ReturnsAsync(new ParametrosFinanceiros
            {
                CustoItbiPadrao = 0m,
                CustoEscrituraPadrao = 0m,
                CustoRegistroPadrao = 0m
            });
            var simRepo = new Mock<IHistoricoSimulacaoRepository>().Object;
            var planId = ObjectId.GenerateNewId().ToString();
            var userId = ObjectId.GenerateNewId().ToString();
            context.Planejamentos.Add(new Planejamento { Id = planId, UsuarioId = userId });
            await context.SaveChangesAsync();

            var service = new PlanejamentoService(
                planRepo, partRepo, extraRepo, histRepo, gastoRepo, paramRepo.Object, simRepo,
                NullLogger<PlanejamentoService>.Instance);
            Assert.True(await service.UpdateDraftAsync(planId, new PlanoDraftDto
            {
                Objetivo = new ObjetivoDraftDto
                {
                    ValorImovel = 500000m,
                    PercentualEntrada = 20m
                }
            }, userId));

            var plano = await planRepo.GetByIdAsync(planId);
            Assert.Equal(10000m, plano!.CustosCompra!.CustoITBI);
            Assert.Equal(5000m, plano.CustosCompra.CustoEscritura);
            Assert.Equal(2500m, plano.CustosCompra.CustoRegistro);
        }

        [Fact]
        public async Task UpdateDraftAsync_SemParametros_DeveUsarFallbacksAlinhados()
        {
            var options = new DbContextOptionsBuilder<AppDbContext>()
                .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
                .Options;

            using var context = new AppDbContext(options);
            var planRepo = new PlanejamentoRepository(context);
            var partRepo = new ParticipanteRepository(context);
            var extraRepo = new AporteExtraRepository(context);
            var histRepo = new HistoricoAporteRepository(context);
            var gastoRepo = new GastoDetalhadoRepository(context);
            var paramRepo = new Mock<IParametrosFinanceirosRepository>();
            paramRepo.Setup(r => r.GetAtivoAsync()).ReturnsAsync((ParametrosFinanceiros)null!);
            var simRepo = new Mock<IHistoricoSimulacaoRepository>().Object;

            var planId = ObjectId.GenerateNewId().ToString();
            var userId = ObjectId.GenerateNewId().ToString();
            context.Planejamentos.Add(new Planejamento
            {
                Id = planId,
                UsuarioId = userId,
                NomePlano = "Plano"
            });
            await context.SaveChangesAsync();

            var service = new PlanejamentoService(
                planRepo,
                partRepo,
                extraRepo,
                histRepo,
                gastoRepo,
                paramRepo.Object,
                simRepo,
                NullLogger<PlanejamentoService>.Instance
            );

            var draft = new PlanoDraftDto
            {
                Objetivo = new ObjetivoDraftDto
                {
                    ValorImovel = 500000m,
                    PercentualEntrada = 20m,
                    PercentualCustosExtras = 4m,
                    MetaGeral = 150000m
                }
            };

            Assert.True(await service.UpdateDraftAsync(planId, draft, userId));
            var plano = await planRepo.GetByIdAsync(planId);
            Assert.NotNull(plano?.CustosCompra);
            Assert.Equal(10000m, plano!.CustosCompra!.CustoITBI);
            Assert.Equal(5000m, plano.CustosCompra.CustoEscritura);
            Assert.Equal(2500m, plano.CustosCompra.CustoRegistro);
            Assert.Equal(150000m, plano.CustosCompra.TotalNecessario);
        }

        [Fact]
        public async Task UpdateDraftAsync_WithExistingPlanAndPeople_SucceedsWithoutException()
        {
            var options = new DbContextOptionsBuilder<AppDbContext>()
                .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
                .Options;

            using var context = new AppDbContext(options);
            var cache = new MemoryCache(new MemoryCacheOptions());

            var planRepo = new PlanejamentoRepository(context);
            var partRepo = new ParticipanteRepository(context);
            var extraRepo = new AporteExtraRepository(context);
            var histRepo = new HistoricoAporteRepository(context);
            var gastoRepo = new GastoDetalhadoRepository(context);
            var paramRepo = new ParametrosFinanceirosRepository(context, cache);
            var simRepo = new Mock<IHistoricoSimulacaoRepository>().Object;

            var planId = ObjectId.GenerateNewId().ToString();
            var userId = ObjectId.GenerateNewId().ToString();
            var pessoaId = ObjectId.GenerateNewId().ToString();

            // Seed initial data
            var plan = new Planejamento
            {
                Id = planId,
                UsuarioId = userId,
                NomePlano = "Plano Teste",
                ParticipantesIds = new List<string> { pessoaId }
            };
            context.Planejamentos.Add(plan);

            var part = new Participante
            {
                Id = pessoaId,
                PlanejamentoId = planId,
                Nome = "Rafael",
                RendaMensal = 5000,
                PatrimonioInicial = new PatrimonioInicial
                {
                    Valor = 10000,
                    TipoInvestimento = "cdb_100"
                }
            };
            context.Participantes.Add(part);
            await context.SaveChangesAsync();

            var service = new PlanejamentoService(
                planRepo,
                partRepo,
                extraRepo,
                histRepo,
                gastoRepo,
                paramRepo,
                simRepo,
                NullLogger<PlanejamentoService>.Instance
            );

            var draftDto = new PlanoDraftDto
            {
                Objetivo = new ObjetivoDraftDto
                {
                    NomePlano = "Novo Nome",
                    ValorImovel = 500000,
                    PercentualEntrada = 20,
                    PercentualCustosExtras = 5,
                    ValorJaGuardado = 20000,
                    TaxaCdiAnual = 10.5m,
                    PercentualCdi = 100,
                    PrazoMaxMeses = 120,
                    TipoInvestimento = "cdb_100"
                },
                Pessoas = new List<PessoaDraftDto>
                {
                    new PessoaDraftDto
                    {
                        Id = pessoaId,
                        Nome = "Rafael Atualizado",
                        Renda_mensal = 6000,
                        ValorInicial = 20000,
                        TipoInvestimento = "cdb_100"
                    }
                },
                AportesExtras = new List<AporteExtraDraftDto>
                {
                    new AporteExtraDraftDto
                    {
                        Data = DateTime.UtcNow.ToString("yyyy-MM-dd"),
                        Valor = 5000,
                        Origem = "13º Salário",
                        PessoaId = pessoaId
                    }
                }
            };

            var result = await service.UpdateDraftAsync(planId, draftDto, userId);
            Assert.True(result);

            // Second save (simulates autosave debounce firing again on user typing)
            draftDto.Objetivo.ValorImovel = 550000;
            var result2 = await service.UpdateDraftAsync(planId, draftDto, userId);
            Assert.True(result2);
        }

        [Fact]
        public async Task GetAtivoAsync_ComCamposFinanceirosLegadosAusentes_DevePreencherEPersistirPadroes()
        {
            var options = new DbContextOptionsBuilder<AppDbContext>()
                .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
                .Options;

            using var context = new AppDbContext(options);
            using var cache = new MemoryCache(new MemoryCacheOptions());
            context.ParametrosFinanceiros.Add(new ParametrosFinanceiros
            {
                TaxaSelicAnualPadrao = null,
                TaxaTrMensalPoupanca = null
            });
            await context.SaveChangesAsync();

            var repository = new ParametrosFinanceirosRepository(context, cache);
            var parametros = await repository.GetAtivoAsync();

            Assert.Equal(13.75m, parametros.TaxaSelicAnualPadrao);
            Assert.Equal(0m, parametros.TaxaTrMensalPoupanca);

            var persisted = await context.ParametrosFinanceiros.AsNoTracking().SingleAsync();
            Assert.Equal(13.75m, persisted.TaxaSelicAnualPadrao);
            Assert.Equal(0m, persisted.TaxaTrMensalPoupanca);
        }

        [Fact]
        public async Task GetDraftAsync_And_UpdateDraftAsync_WithLegacyAporteExtraNullFields_SucceedsAndMapsDefaults()
        {
            var options = new DbContextOptionsBuilder<AppDbContext>()
                .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
                .Options;

            using var context = new AppDbContext(options);
            var cache = new MemoryCache(new MemoryCacheOptions());

            var planRepo = new PlanejamentoRepository(context);
            var partRepo = new ParticipanteRepository(context);
            var extraRepo = new AporteExtraRepository(context);
            var histRepo = new HistoricoAporteRepository(context);
            var gastoRepo = new GastoDetalhadoRepository(context);
            var paramRepo = new ParametrosFinanceirosRepository(context, cache);
            var simRepo = new Mock<IHistoricoSimulacaoRepository>().Object;

            var planId = ObjectId.GenerateNewId().ToString();
            var userId = ObjectId.GenerateNewId().ToString();

            var plan = new Planejamento
            {
                Id = planId,
                UsuarioId = userId,
                NomePlano = "Plano Legado",
                ParticipantesIds = new List<string>()
            };
            context.Planejamentos.Add(plan);

            // Legacy aporte extra without revertido, tipo, or createdAt (null)
            var legacyAporte = new AporteExtra
            {
                Id = ObjectId.GenerateNewId().ToString(),
                PlanejamentoId = planId,
                Valor = 1500,
                Data = DateTime.UtcNow,
                Origem = "Bônus",
                Tipo = null,
                Revertido = null,
                CreatedAt = null
            };
            context.AportesExtras.Add(legacyAporte);
            await context.SaveChangesAsync();

            var service = new PlanejamentoService(
                planRepo,
                partRepo,
                extraRepo,
                histRepo,
                gastoRepo,
                paramRepo,
                simRepo,
                NullLogger<PlanejamentoService>.Instance
            );

            // Fetch draft and assert safe fallback mapping
            var draft = await service.GetDraftAsync(planId, userId);
            Assert.NotNull(draft);
            Assert.NotNull(draft.AportesExtras);
            Assert.Single(draft.AportesExtras);
            Assert.False(draft.AportesExtras[0].Revertido);
            Assert.Equal("Aporte", draft.AportesExtras[0].Tipo);

            // Update draft (deletes existing and adds new)
            Assert.NotNull(draft.Objetivo);
            draft.Objetivo.NomePlano = "Plano Atualizado";
            var updated = await service.UpdateDraftAsync(planId, draft, userId);
            Assert.True(updated);
        }

        [Fact]
        public async Task UpdateDraftAsync_MapsTemporaryPersonIdsInAportesExtras_AndPreservesSiblingHistoricoAportes()
        {
            var options = new DbContextOptionsBuilder<AppDbContext>()
                .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
                .Options;

            using var context = new AppDbContext(options);
            var cache = new MemoryCache(new MemoryCacheOptions());

            var planRepo = new PlanejamentoRepository(context);
            var partRepo = new ParticipanteRepository(context);
            var extraRepo = new AporteExtraRepository(context);
            var histRepo = new HistoricoAporteRepository(context);
            var gastoRepo = new GastoDetalhadoRepository(context);
            var paramRepo = new ParametrosFinanceirosRepository(context, cache);
            var simRepo = new Mock<IHistoricoSimulacaoRepository>().Object;

            var planId = ObjectId.GenerateNewId().ToString();
            var userId = ObjectId.GenerateNewId().ToString();

            context.Planejamentos.Add(new Planejamento { Id = planId, UsuarioId = userId, NomePlano = "Plano" });
            await context.SaveChangesAsync();

            var service = new PlanejamentoService(
                planRepo, partRepo, extraRepo, histRepo, gastoRepo, paramRepo, simRepo,
                NullLogger<PlanejamentoService>.Instance);

            // 1. Save new person with temporary id "p1", extra referencing "p1", and both global & per-person edits
            var initialDraft = new PlanoDraftDto
            {
                Pessoas = new List<PessoaDraftDto>
                {
                    new() { Id = "p1", Nome = "Ana", Renda_mensal = 5000m, Aporte_mensal = 1000m, Meta_individual = 45000m }
                },
                AportesExtras = new List<AporteExtraDraftDto>
                {
                    new() { PessoaId = "p1", Valor = 2500m, Data = "2026-03-01", Origem = "Bônus" }
                },
                AportesRegularesEditados = new Dictionary<int, decimal> { { 1, 1500m } },
                AportesRegularesEditadosPorPessoa = new Dictionary<string, Dictionary<int, decimal>>
                {
                    { "p1", new Dictionary<int, decimal> { { 2, 1800m } } }
                }
            };

            Assert.True(await service.UpdateDraftAsync(planId, initialDraft, userId));

            var loaded1 = await service.GetDraftAsync(planId, userId);
            Assert.NotNull(loaded1);
            var realPersonId = Assert.Single(loaded1!.Pessoas!).Id;
            Assert.False(string.IsNullOrEmpty(realPersonId));
            Assert.NotEqual("p1", realPersonId);
            Assert.Equal(45000m, Assert.Single(loaded1.Pessoas!).Meta_individual);
            Assert.NotNull(loaded1.AportesExtras);
            Assert.Equal(realPersonId, Assert.Single(loaded1.AportesExtras!).PessoaId);
            Assert.Equal(1500m, loaded1.AportesRegularesEditados![1]);
            Assert.Equal(1800m, loaded1.AportesRegularesEditadosPorPessoa![realPersonId!][2]);

            // 2. Partial update touching ONLY AportesRegularesEditados must NOT wipe AportesRegularesEditadosPorPessoa
            var partialDraft = new PlanoDraftDto
            {
                AportesRegularesEditados = new Dictionary<int, decimal> { { 1, 2000m } },
                AportesRegularesEditadosPorPessoa = null
            };
            Assert.True(await service.UpdateDraftAsync(planId, partialDraft, userId));

            var loaded2 = await service.GetDraftAsync(planId, userId);
            Assert.NotNull(loaded2);
            Assert.Equal(realPersonId, Assert.Single(loaded2!.Pessoas!).Id);
            Assert.Equal(2000m, loaded2.AportesRegularesEditados![1]);
            Assert.Equal(1800m, loaded2.AportesRegularesEditadosPorPessoa![realPersonId!][2]);
        }
    }
}
