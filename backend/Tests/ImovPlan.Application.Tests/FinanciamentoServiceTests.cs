using System;
using System.Linq;
using System.Text.Json;
using ImovPlan.Application.Services;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using Moq;
using Xunit;

namespace ImovPlan.Application.Tests
{
    public class FinanciamentoServiceTests
    {
        private readonly FinanciamentoService _service;
        private readonly Mock<IParametrosFinanceirosRepository> _parametrosRepoMock;

        public FinanciamentoServiceTests()
        {
            _parametrosRepoMock = new Mock<IParametrosFinanceirosRepository>();
            // Setup mock para não quebrar se for chamado
            _parametrosRepoMock.Setup(repo => repo.GetAtivoAsync())
                .ReturnsAsync(new ParametrosFinanceiros());

            _service = new FinanciamentoService(_parametrosRepoMock.Object);
        }

        [Fact]
        public void SimularSAC_DeveRetornarSomaAmortizacoesIgualPV_EZerarSaldoNoFinal()
        {
            decimal pv = 300000m;
            decimal taxaAnual = 10.5m;
            int prazo = 360;

            var resultado = _service.SimularSAC(pv, taxaAnual, prazo);

            // Serializa e converte para JsonDocument para testar objeto anônimo
            var json = JsonSerializer.Serialize(resultado);
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;

            Assert.Equal("SAC", root.GetProperty("Sistema").GetString());

            var parcelas = root.GetProperty("Parcelas").EnumerateArray().ToList();
            Assert.Equal(360, parcelas.Count);

            decimal somaAmortizacao = 0;
            foreach (var p in parcelas)
            {
                somaAmortizacao += p.GetProperty("Amortizacao").GetDecimal();
            }

            // Pode ter pequena diferença de arredondamento na soma total de amortização (ex: 833.33 * 360 = 299998.80)
            // No código original a amortizacaoFixa é inserida no array com Math.Round.
            // Para SAC exato de 300000 / 360, 833.33 * 360 = 299998.8. Aceitando erro < 2
            Assert.True(Math.Abs(pv - somaAmortizacao) < 2m, "Soma das amortizações difere muito do PV (arredondamento esperado)");

            var ultimaParcela = parcelas.Last();
            Assert.Equal(0m, ultimaParcela.GetProperty("SaldoDevedor").GetDecimal());
            Assert.Equal(360, ultimaParcela.GetProperty("Mes").GetInt32());
        }

        [Fact]
        public void SimularPrice_DeveRetornarSomaAmortizacoesIgualPV_EZerarSaldoNoFinal()
        {
            decimal pv = 300000m;
            decimal taxaAnual = 10.5m;
            int prazo = 360;

            var resultado = _service.SimularPrice(pv, taxaAnual, prazo);

            var json = JsonSerializer.Serialize(resultado);
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;

            Assert.Equal("PRICE", root.GetProperty("Sistema").GetString());

            var parcelas = root.GetProperty("Parcelas").EnumerateArray().ToList();
            Assert.Equal(360, parcelas.Count);

            decimal somaAmortizacao = 0;
            foreach (var p in parcelas)
            {
                somaAmortizacao += p.GetProperty("Amortizacao").GetDecimal();
            }

            Assert.True(Math.Abs(pv - somaAmortizacao) < 2m, "Soma das amortizações difere muito do PV");

            var ultimaParcela = parcelas.Last();
            Assert.Equal(0m, ultimaParcela.GetProperty("SaldoDevedor").GetDecimal());
            Assert.Equal(360, ultimaParcela.GetProperty("Mes").GetInt32());
        }

        [Fact]
        public void SimularSAC_DeveBaterComCasoConhecido()
        {
            // PV = 300.000, 10.5% aa (~0.8355% am), 360 meses
            // Taxa mensal = (1 + 0.105)^(1/12) - 1 = 0.008355...
            decimal pv = 300000m;
            decimal taxaAnual = 10.5m;
            int prazo = 360;

            var taxaMensal = (decimal)Math.Pow((double)(1 + (taxaAnual / 100m)), 1.0 / 12.0) - 1;

            var resultado = _service.SimularSAC(pv, taxaAnual, prazo);
            var json = JsonSerializer.Serialize(resultado);
            using var doc = JsonDocument.Parse(json);
            var parcelas = doc.RootElement.GetProperty("Parcelas").EnumerateArray().ToList();

            var p1 = parcelas.First();
            var amortizacaoP1 = p1.GetProperty("Amortizacao").GetDecimal();
            var jurosP1 = p1.GetProperty("Juros").GetDecimal();
            var parcelaP1 = p1.GetProperty("Parcela").GetDecimal();
            var saldoDevedorP1 = p1.GetProperty("SaldoDevedor").GetDecimal();

            var amortizacaoEsperada = Math.Round(pv / prazo, 2);
            var jurosEsperado = Math.Round(pv * taxaMensal, 2);
            var parcelaEsperada = Math.Round(amortizacaoEsperada + (pv * taxaMensal), 2);
            var saldoEsperado = Math.Round(pv - (pv / prazo), 2);

            Assert.Equal(amortizacaoEsperada, amortizacaoP1);
            Assert.Equal(jurosEsperado, jurosP1);
            Assert.Equal(parcelaEsperada, parcelaP1);
            Assert.Equal(saldoEsperado, saldoDevedorP1);
        }

        [Fact]
        public void SimularPrice_ComTaxaZeroOuExtrema_NaoDeveLancarExcecao()
        {
            var resZero = _service.SimularPrice(120000m, 0m, 120);
            using (var docZero = JsonDocument.Parse(JsonSerializer.Serialize(resZero)))
            {
                var p1 = docZero.RootElement.GetProperty("Parcelas").EnumerateArray().First();
                Assert.Equal(1000m, p1.GetProperty("Parcela").GetDecimal());
            }

            var resExtremo = _service.SimularPrice(100000m, 100m, 1200);
            using var docExt = JsonDocument.Parse(JsonSerializer.Serialize(resExtremo));
            Assert.Equal(1200, docExt.RootElement.GetProperty("Parcelas").GetArrayLength());
        }

        [Fact]
        public void CalcularCET_ComEntradasValidasEExtremas_DeveRetornarValorFinito()
        {
            var cetNormal = _service.CalcularCET(300000m, 10.5m, 360, 0.0003m, 0.0001m, 25m);
            Assert.True(cetNormal >= 10.5m && cetNormal < 20m);

            var cetExtremo = _service.CalcularCET(100000m, 50m, 1200, 0m, 0m, 0m);
            Assert.True(cetExtremo >= 0m);
        }

        [Fact]
        public async System.Threading.Tasks.Task SimularFGTSAsync_Modalidade3_DeveRespeitarSaldoEPrazoRestante()
        {
            // Parcela = 2000, desconto máximo 80% = 1600/mês. Saldo FGTS = 4800 => 3 meses (não 12!)
            var res = await _service.SimularFGTSAsync(200000m, 4800m, 3, 2000m, 24);
            using (var doc = JsonDocument.Parse(JsonSerializer.Serialize(res)))
            {
                Assert.Equal(400m, doc.RootElement.GetProperty("ParcelaPagaPeloCliente").GetDecimal());
                Assert.Equal(3, doc.RootElement.GetProperty("DuracaoMeses").GetInt32());
            }

            // Saldo FGTS = 0 => 0 meses, sem desconto
            var resZero = await _service.SimularFGTSAsync(200000m, 0m, 3, 2000m, 24);
            using var docZero = JsonDocument.Parse(JsonSerializer.Serialize(resZero));
            Assert.Equal(2000m, docZero.RootElement.GetProperty("ParcelaPagaPeloCliente").GetDecimal());
            Assert.Equal(0, docZero.RootElement.GetProperty("DuracaoMeses").GetInt32());
        }
    }
}
