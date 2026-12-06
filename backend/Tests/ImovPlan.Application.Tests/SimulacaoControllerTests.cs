using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Threading.Tasks;
using ImovPlan.API.Controllers;
using ImovPlan.Application.DTOs;
using ImovPlan.Application.Services.Interfaces;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace ImovPlan.Application.Tests
{
    public class SimulacaoControllerTests
    {
        [Fact]
        public async Task GetUltimaSimulacao_WhenAnotherUserRequestsCachedPlan_ReturnsNotFoundInsteadOfLeakingCache()
        {
            var cache = new MemoryCache(new MemoryCacheOptions());
            var planId = "plan-1";
            var ownerId = "user-owner";
            var attackerId = "user-attacker";

            var planejamentoRepo = new Mock<IPlanejamentoRepository>();
            planejamentoRepo.Setup(r => r.GetByIdAsync(planId))
                .ReturnsAsync(new Planejamento { Id = planId, UsuarioId = ownerId });

            var historicoRepo = new Mock<IHistoricoSimulacaoRepository>();
            historicoRepo.Setup(r => r.GetUltimoByPlanejamentoIdAsync(planId))
                .ReturnsAsync(new HistoricoSimulacao
                {
                    Id = "sim-1",
                    PlanejamentoId = planId,
                    ValorImovel = 500000m,
                    TotalAcumulado = 120000m,
                    AtingiuMeta = true
                });
            historicoRepo.Setup(r => r.GetEvolucaoBySimulacaoIdAsync("sim-1"))
                .ReturnsAsync(new List<EvolucaoMensalSimulacao>());

            var simService = new Mock<ISimulacaoService>();

            // 1. Owner fetches and warms the cache
            var ownerController = CreateController(simService.Object, planejamentoRepo.Object, historicoRepo.Object, cache, ownerId);
            var ownerResult = await ownerController.GetUltimaSimulacao(planId);
            var okResult = Assert.IsType<OkObjectResult>(ownerResult);
            var dto = Assert.IsType<SimulacaoResultDto>(okResult.Value);
            Assert.Equal(500000m, dto.ValorImovel);

            // 2. Another authenticated user tries to access the same planId while it's cached
            var attackerController = CreateController(simService.Object, planejamentoRepo.Object, historicoRepo.Object, cache, attackerId);
            var attackerResult = await attackerController.GetUltimaSimulacao(planId);

            Assert.IsType<NotFoundObjectResult>(attackerResult);
        }

        [Fact]
        public async Task GetUltimaSimulacao_WhenRepositoryThrows_Returns500InsteadOfNoContent()
        {
            var cache = new MemoryCache(new MemoryCacheOptions());
            var planejamentoRepo = new Mock<IPlanejamentoRepository>();
            planejamentoRepo.Setup(r => r.GetByIdAsync("plan-err"))
                .ThrowsAsync(new InvalidOperationException("MongoDB unavailable"));

            var controller = CreateController(
                new Mock<ISimulacaoService>().Object,
                planejamentoRepo.Object,
                new Mock<IHistoricoSimulacaoRepository>().Object,
                cache,
                "user-1");

            var result = await controller.GetUltimaSimulacao("plan-err");

            var statusResult = Assert.IsType<ObjectResult>(result);
            Assert.Equal(500, statusResult.StatusCode);
        }

        private static SimulacaoController CreateController(
            ISimulacaoService simService,
            IPlanejamentoRepository planRepo,
            IHistoricoSimulacaoRepository histRepo,
            IMemoryCache cache,
            string usuarioId)
        {
            var controller = new SimulacaoController(
                simService,
                planRepo,
                histRepo,
                cache,
                NullLogger<SimulacaoController>.Instance);

            controller.ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(
                        new[] { new Claim(ClaimTypes.NameIdentifier, usuarioId) },
                        "test"))
                }
            };

            return controller;
        }
    }
}
