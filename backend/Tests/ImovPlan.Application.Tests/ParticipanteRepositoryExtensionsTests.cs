using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using Moq;

namespace ImovPlan.Application.Tests;

public class ParticipanteRepositoryExtensionsTests
{
    [Fact]
    public async Task ResolverDoPlanoAsync_ListaVazia_RetornaParticipantesPorPlanejamentoId()
    {
        var plano = Plano();
        var resultado = await Resolver(plano, PorPlano("a", "b"));
        Assert.Equal(new[] { "a", "b" }, resultado.Select(p => p.Id));
    }

    [Fact]
    public async Task ResolverDoPlanoAsync_ListaComUmDeDois_RetornaUniaoNaOrdemDaLista()
    {
        var plano = Plano("b");
        var resultado = await Resolver(plano, PorPlano("a", "b"));
        Assert.Equal(new[] { "b", "a" }, resultado.Select(p => p.Id));
    }

    [Fact]
    public async Task ResolverDoPlanoAsync_IgnoraIdsDeOutroPlano()
    {
        var plano = Plano("valido", "estranho");
        var resultado = await Resolver(plano,
            new Participante { Id = "valido", PlanejamentoId = plano.Id },
            new Participante { Id = "estranho", PlanejamentoId = "outro" });
        Assert.Equal(new[] { "valido" }, resultado.Select(p => p.Id));
    }

    [Fact]
    public async Task ResolverDoPlanoAsync_RemoveDuplicadosEPreservaOrdem()
    {
        var plano = Plano("b", "a", "b");
        var resultado = await Resolver(plano, PorPlano("a", "b", "c"));
        Assert.Equal(new[] { "b", "a", "c" }, resultado.Select(p => p.Id));
    }

    private static Planejamento Plano(params string[] ids) => new() { Id = "plano", ParticipantesIds = ids.ToList() };

    private static Participante[] PorPlano(params string[] ids) => ids.Select((id, index) => new Participante
    {
        Id = id,
        PlanejamentoId = "plano",
        CreatedAt = new DateTime(2026, 1, 1).AddMinutes(index)
    }).ToArray();

    private static async Task<IReadOnlyList<Participante>> Resolver(Planejamento plano, params Participante[] participantes)
    {
        var repo = new Mock<IParticipanteRepository>();
        repo.Setup(r => r.GetByPlanejamentoIdAsync(plano.Id)).ReturnsAsync(participantes);
        foreach (var participante in participantes)
            repo.Setup(r => r.GetByIdAsync(participante.Id)).ReturnsAsync(participante);
        return await repo.Object.ResolverDoPlanoAsync(plano);
    }
}
