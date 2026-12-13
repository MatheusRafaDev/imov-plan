using ImovPlan.API.Controllers;
using ImovPlan.API.Validators;
using ImovPlan.Application.DTOs;
using ImovPlan.Application.Validators;
using ImovPlan.Domain.Entities;

namespace ImovPlan.Application.Tests;

public class ValidatorTests
{
    [Fact]
    public void SimulacaoRequestValidator_ExecutaValidacaoAninhadaDosAportesExtras()
    {
        var request = CreateValidSimulacaoRequest();
        request.AportesExtras.Add(new AporteExtraDto
        {
            Data = new DateTime(2026, 1, 1),
            Valor = 0,
            Origem = "Teste",
            Tipo = "Aporte"
        });

        var result = new SimulacaoRequestDtoValidator().Validate(request);

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "AportesExtras[0].Valor");
    }

    [Fact]
    public void SimulacaoRequestValidator_RejeitaAporteMensalNegativo()
    {
        var request = CreateValidSimulacaoRequest();
        request.AportesMensais[0].Valor = -1;

        var result = new SimulacaoRequestDtoValidator().Validate(request);

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "AportesMensais[0].Valor");
    }

    [Theory]
    [InlineData("inválido", "cdb_100", "2026-01-01")]
    [InlineData("realista", "inválido", "2026-01-01")]
    [InlineData("realista", "cdb_100", "01/01/2026")]
    public void SimulacaoRequestValidator_RejeitaEnumeracoesEDataInvalidos(
        string cenario,
        string tipoInvestimento,
        string dataInicio)
    {
        var request = CreateValidSimulacaoRequest();
        request.Cenario = cenario;
        request.TipoInvestimento = tipoInvestimento;
        request.DataInicio = dataInicio;

        var result = new SimulacaoRequestDtoValidator().Validate(request);

        Assert.False(result.IsValid);
    }

    [Fact]
    public void PlanejamentoValidator_RejeitaValoresNegativosEPercentualInvalido()
    {
        var planejamento = new Planejamento
        {
            ValorImovel = -1,
            PercentualEntrada = 101,
            ValorJaGuardado = -1
        };

        var result = new PlanejamentoValidator().Validate(planejamento);

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "ValorImovel");
        Assert.Contains(result.Errors, e => e.PropertyName == "PercentualEntrada");
        Assert.Contains(result.Errors, e => e.PropertyName == "ValorJaGuardado");
    }

    [Fact]
    public void ParticipanteValidator_RejeitaRendaNegativa()
    {
        var participante = new Participante
        {
            PlanejamentoId = "planejamento",
            Nome = "Pessoa",
            RendaMensal = -1
        };

        var result = new ParticipanteValidator().Validate(participante);

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "RendaMensal");
    }

    [Fact]
    public void ParametrosFinanceirosValidator_RejeitaTaxaNegativa()
    {
        var parametros = ParametrosFinanceiros.Default();
        parametros.TaxaCdiAnualPadrao = -1;

        var result = new ParametrosFinanceirosValidator().Validate(parametros);

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "TaxaCdiAnualPadrao");
    }

    [Fact]
    public void AvaliacaoRegiaoValidator_RejeitaContagemNegativaEListaGrande()
    {
        var dto = new AvaliacaoRegiaoRequestDto
        {
            QuantidadeMercados = -1,
            PrincipaisLocais = Enumerable.Repeat("Local", 11).ToList()
        };

        var result = new AvaliacaoRegiaoRequestDtoValidator().Validate(dto);

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "QuantidadeMercados");
        Assert.Contains(result.Errors, e => e.PropertyName == "PrincipaisLocais");
    }

    [Fact]
    public void ConsultoriaValidator_RejeitaMaisDeDezPessoas()
    {
        var request = new ConsultoriaRequestDto
        {
            Pessoas = Enumerable.Range(1, 11).Select(i => new PessoaConsultoriaDto
            {
                Nome = $"Pessoa {i}",
                Renda_Mensal = 1000,
                Gastos_Totais_Calculados = 500
            }).ToList()
        };

        var result = new ConsultoriaRequestDtoValidator().Validate(request);

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "Pessoas");
    }

    [Fact]
    public void ChangePasswordValidator_RejeitaSenhaAcimaDe72Bytes()
    {
        var request = new ChangePasswordRequest
        {
            SenhaAtual = "senhaAtual1",
            NovaSenha = new string('é', 36) + "1"
        };

        var result = new ChangePasswordRequestValidator().Validate(request);

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "NovaSenha");
    }

    [Fact]
    public void ChangePasswordValidator_AceitaSenhaCom72Bytes()
    {
        var request = new ChangePasswordRequest
        {
            SenhaAtual = "senhaAtual1",
            NovaSenha = new string('a', 71) + "1"
        };

        var result = new ChangePasswordRequestValidator().Validate(request);

        Assert.True(result.IsValid);
    }

    private static SimulacaoRequestDto CreateValidSimulacaoRequest()
    {
        return new SimulacaoRequestDto
        {
            ObjetivoId = "objetivo",
            Cenario = "realista",
            TipoInvestimento = "cdb_100",
            DataInicio = "2026-01-01",
            AportesMensais =
            [
                new AporteMensalDto
                {
                    PessoaId = "pessoa",
                    Valor = 1000
                }
            ]
        };
    }
}
