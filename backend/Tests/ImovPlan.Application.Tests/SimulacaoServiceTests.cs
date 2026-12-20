using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ImovPlan.Application.DTOs;
using ImovPlan.Application.Services;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using Moq;
using Xunit;

namespace ImovPlan.Application.Tests
{
    public class SimulacaoServiceTests
    {
        private readonly SimulacaoService _service;
        private readonly Mock<IHistoricoSimulacaoRepository> _historicoRepoMock;
        private readonly Mock<IParticipanteRepository> _participanteRepoMock;
        private readonly Mock<IParametrosFinanceirosRepository> _parametrosRepoMock;

        public SimulacaoServiceTests()
        {
            _historicoRepoMock = new Mock<IHistoricoSimulacaoRepository>();
            _participanteRepoMock = new Mock<IParticipanteRepository>();
            _parametrosRepoMock = new Mock<IParametrosFinanceirosRepository>();

            var parametros = new ParametrosFinanceiros
            {
                PrazoFinanciamentoPadraoMeses = 360,
                PercentualCdiPadrao = 100m,
                AliquotasIr = new List<AliquotaIrParametro>
                {
                    new AliquotaIrParametro { AteDias = 180, Aliquota = 0.225m },
                    new AliquotaIrParametro { AteDias = 360, Aliquota = 0.20m },
                    new AliquotaIrParametro { AteDias = 720, Aliquota = 0.175m },
                    new AliquotaIrParametro { AteDias = null, Aliquota = 0.15m }
                }
            };
            _parametrosRepoMock.Setup(r => r.GetAtivoAsync()).ReturnsAsync(parametros);

            _historicoRepoMock.Setup(r => r.GetAllByPlanejamentoIdAsync(It.IsAny<string>()))
                .ReturnsAsync(new List<HistoricoSimulacao>());

            _service = new SimulacaoService(
                _historicoRepoMock.Object,
                _participanteRepoMock.Object,
                _parametrosRepoMock.Object
            );
        }

        private SimulacaoRequestDto CreateRequest(decimal aporte)
        {
            return new SimulacaoRequestDto
            {
                PercentualCdi = 100,
                TaxaCDI = 10,
                AportesMensais = new List<AporteMensalDto> { new AporteMensalDto { Valor = aporte, PessoaId = "p1" } },
                AportesExtras = new List<AporteExtraDto>()
            };
        }

        [Fact]
        public async Task ExecutarSimulacao_PrazoDeSetembroAJulho_MetaAtingidaAntes_DeveIncluirJulhoComoUltimoMes()
        {
            var planejamento = new Planejamento
            {
                Id = "plan1",
                PrazoMaxMeses = 10,
                ParticipantesIds = new List<string> { "p1" },
                DataInicio = new DateTime(2026, 9, 1)
            };
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p1")).ReturnsAsync(new Participante { Id = "p1", PlanejamentoId = "plan1", Nome = "Test" });

            var resultado = await _service.ExecutarSimulacaoAsync(CreateRequest(50000m), planejamento, 150000m);
            var ultimoMes = resultado.DetalhesMensais[^1].DataReferencia;

            Assert.Equal(3, resultado.MesesParaAtingir);
            Assert.Equal(11, resultado.DetalhesMensais.Count);
            Assert.Equal(new DateTime(2027, 7, 1), ultimoMes);
        }

        [Fact]
        public async Task ExecutarSimulacao_MetaAtingidaNoPrazo_NaoDeveAdicionarMesesExtras()
        {
            var planejamento = new Planejamento
            {
                Id = "plan1",
                PrazoMaxMeses = 10,
                ParticipantesIds = new List<string> { "p1" },
                DataInicio = new DateTime(2026, 9, 1)
            };
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p1")).ReturnsAsync(
                new Participante { Id = "p1", PlanejamentoId = "plan1", Nome = "Test" });

            var request = CreateRequest(10000m);
            request.TaxaCDI = 0m;

            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, 100000m);

            Assert.Equal(10, resultado.MesesParaAtingir);
            Assert.Equal(11, resultado.DetalhesMensais.Count);
            Assert.Equal(10, resultado.DetalhesMensais[^1].Mes);
            var mesAtingiu = resultado.DetalhesMensais.Single(d => d.Mes == 10);
            Assert.Equal(mesAtingiu.TotalAcumulado, resultado.TotalAcumulado);
            Assert.Equal(100000m, resultado.TotalInvestido);
            Assert.Equal(mesAtingiu.TotalAcumulado - 100000m, resultado.LucroLiquido);
        }

        [Fact]
        public async Task ExecutarSimulacao_PrazoMaxMesesDefinidoEMaiorQueZero_DeveRespeitarOLimite()
        {
            // Arrange
            var planejamento = new Planejamento
            {
                Id = "plan1",
                PrazoMaxMeses = 24, // Limite explícito
                ParticipantesIds = new List<string>(),
                DataInicio = new DateTime(2025, 1, 1)
            };
            // Meta inatingível com esses valores (aporte 0)
            var request = CreateRequest(0);

            // Act
            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, 1000000m);

            // Assert
            // Como nunca atingirá a meta de 1.000.000, deve rodar exatamente até o PrazoMaxMeses definido (24)
            Assert.Equal(24, resultado.MesesParaAtingir); // MesesParaAtingir fallback é o total de meses rodados
            Assert.Equal(25, resultado.DetalhesMensais.Count);
        }

        [Fact]
        public async Task ExecutarSimulacao_PrazoMaxMesesNullOuZero_DeveUsarFallbackDosParametros()
        {
            // Arrange
            var planejamento = new Planejamento
            {
                Id = "plan1",
                PrazoMaxMeses = null,
                ParticipantesIds = new List<string>(),
                DataInicio = new DateTime(2025, 1, 1)
            };
            var request = CreateRequest(0); // Aporte 0 não atinge meta

            // Act
            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, 1000000m);

            // Assert
            // O fallback em ParametrosFinanceiros.PrazoFinanciamentoPadraoMeses é 360 (definido no setup)
            Assert.Equal(361, resultado.DetalhesMensais.Count);
            Assert.Equal(360, resultado.MesesParaAtingir);
        }

        [Fact]
        public async Task ExecutarSimulacao_AtingeMetaAntesDoPrazo_DeveManterPrazoDefinido()
        {
            // Arrange
            var planejamento = new Planejamento
            {
                Id = "plan1",
                PrazoMaxMeses = 120,
                ParticipantesIds = new List<string> { "p1" },
                DataInicio = new DateTime(2025, 1, 1)
            };
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p1")).ReturnsAsync(new Participante { Id = "p1", PlanejamentoId = "plan1", Nome = "Test" });

            // Aporte alto para atingir a meta rápido
            var request = CreateRequest(50000m);
            decimal totalNecessario = 200000m;
            // 50k por mês atinge em cerca de 4 meses

            // Act
            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, totalNecessario);

            // Assert
            // MesesParaAtingir deve ser o mês exato (4 meses)
            Assert.Equal(4, resultado.MesesParaAtingir);

            // Mesmo atingindo a meta no mês 4, o prazo definido de 120 meses deve ser mantido.
            Assert.Equal(121, resultado.DetalhesMensais.Count);

            // Verifica o AtingiuMeta passado pro repositório, mas como aqui temos o DTO podemos testar saldo >= totalNecessario
            Assert.True(resultado.TotalAcumulado >= totalNecessario);
        }

        [Fact]
        public async Task ExecutarSimulacao_SaldoGlobalSemTitular_DeveRatearEntreParticipantesParaManterInvariante()
        {
            // Arrange
            var planejamento = new Planejamento
            {
                Id = "plan1",
                ValorJaGuardado = 1000m,
                PrazoMaxMeses = 1,
                ParticipantesIds = new List<string> { "p1", "p2" },
                DataInicio = new DateTime(2025, 1, 1)
            };
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p1")).ReturnsAsync(new Participante { Id = "p1", PlanejamentoId = "plan1", Nome = "Ana" });
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p2")).ReturnsAsync(new Participante { Id = "p2", PlanejamentoId = "plan1", Nome = "Bruno" });

            var request = new SimulacaoRequestDto
            {
                PercentualCdi = 100m,
                TaxaCDI = 0m,
                AportesMensais = new List<AporteMensalDto>
                {
                    new() { PessoaId = "p1", Valor = 0m },
                    new() { PessoaId = "p2", Valor = 0m },
                }
            };

            // Act
            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, 100000m);

            // Assert
            Assert.Equal(1000m, resultado.DetalhesMensais[0].TotalAcumulado);
            Assert.All(resultado.DetalhesMensais[0].Participantes, p => Assert.Equal(500m, p.Saldo));
            Assert.Equal(resultado.DetalhesMensais[0].TotalAcumulado, resultado.DetalhesMensais[0].Participantes.Sum(p => p.Saldo));
        }

        [Fact]
        public async Task ExecutarSimulacao_RetiradaEmMesPosterior_DeveDescontarDoParticipante()
        {
            var planejamento = new Planejamento
            {
                Id = "plan1",
                PrazoMaxMeses = 2,
                ParticipantesIds = new List<string> { "p1", "p2" },
                DataInicio = new DateTime(2025, 1, 1)
            };
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p1"))
                .ReturnsAsync(new Participante { Id = "p1", PlanejamentoId = "plan1", Nome = "Ana", PatrimonioInicial = new PatrimonioInicial { Valor = 10000m } });
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p2"))
                .ReturnsAsync(new Participante { Id = "p2", PlanejamentoId = "plan1", Nome = "Bruno", PatrimonioInicial = new PatrimonioInicial { Valor = 10000m } });

            var request = new SimulacaoRequestDto
            {
                TaxaCDI = 0m,
                PercentualCdi = 100m,
                AportesMensais = new List<AporteMensalDto>
                {
                    new() { PessoaId = "p1", Valor = 1000m },
                    new() { PessoaId = "p2", Valor = 1000m }
                },
                AportesExtras = new List<AporteExtraDto>
                {
                    new() { PessoaId = "p1", Data = new DateTime(2025, 2, 10), Valor = 4000m, Tipo = "retirada", Origem = "Emergência" }
                }
            };

            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, 100000m);

            var mes1 = resultado.DetalhesMensais[1];
            var anaMes1 = mes1.Participantes.Single(p => p.ParticipanteId == "p1");
            var brunoMes1 = mes1.Participantes.Single(p => p.ParticipanteId == "p2");

            // A taxa default Ã© aplicada quando o request traz 0; a retirada continua individual.
            Assert.True(anaMes1.Saldo < brunoMes1.Saldo);
            Assert.Equal(mes1.TotalAcumulado, anaMes1.Saldo + brunoMes1.Saldo);
        }

        [Fact]
        public async Task ExecutarSimulacao_SobreRetirada_NaoDeveGerarLucroLiquidoFalso()
        {
            var planejamento = new Planejamento
            {
                Id = "plan1",
                PrazoMaxMeses = 1,
                ParticipantesIds = new List<string> { "p1" },
                DataInicio = new DateTime(2025, 1, 1)
            };
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p1"))
                .ReturnsAsync(new Participante { Id = "p1", PlanejamentoId = "plan1", Nome = "Ana", PatrimonioInicial = new PatrimonioInicial { Valor = 1000m } });

            var request = new SimulacaoRequestDto
            {
                TaxaCDI = 0m,
                PercentualCdi = 100m,
                AportesMensais = new List<AporteMensalDto> { new() { PessoaId = "p1", Valor = 0m } },
                AportesExtras = new List<AporteExtraDto>
                {
                    new() { PessoaId = "p1", Data = new DateTime(2025, 2, 10), Valor = 5000m, Tipo = "retirada", Origem = "Resgate" }
                }
            };

            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, 50000m);

            Assert.Equal(0m, resultado.TotalAcumulado);
            Assert.Equal(0m, resultado.LucroLiquido);
        }

        [Fact]
        public async Task ExecutarSimulacao_RetiradaMes0_DeveSomarSomenteValorEfetivo()
        {
            var planejamento = new Planejamento
            {
                Id = "plan1",
                PrazoMaxMeses = 0,
                ParticipantesIds = new List<string> { "p1" },
                DataInicio = new DateTime(2026, 1, 1)
            };
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p1"))
                .ReturnsAsync(new Participante
                {
                    Id = "p1",
                    PlanejamentoId = "plan1",
                    PatrimonioInicial = new PatrimonioInicial { Valor = 1000m }
                });

            var request = new SimulacaoRequestDto
            {
                TaxaCDI = 0m,
                AportesMensais = new List<AporteMensalDto>
                {
                    new() { PessoaId = "p1", Valor = 0m }
                },
                AportesExtras = new List<AporteExtraDto>
                {
                    new() { PessoaId = "p1", Data = new DateTime(2026, 1, 10), Valor = 5000m, Tipo = "retirada" }
                }
            };

            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, 100_000m);

            Assert.Equal(5000m, resultado.DetalhesMensais[0].Retiradas);
            Assert.Equal(1000m, resultado.TotalRetirado);
            Assert.Equal(0m, resultado.DetalhesMensais[0].TotalAcumulado);
            Assert.Equal(0m, resultado.DetalhesMensais[1].Participantes.Single().Saldo);
        }

        [Fact]
        public async Task ExecutarSimulacao_MetaAtingidaNoMes0_EIsencaoIrPoupanca_EIgnoraParticipanteDeOutroPlano()
        {
            HistoricoSimulacao? savedHistorico = null;
            _historicoRepoMock.Setup(r => r.AddAsync(It.IsAny<HistoricoSimulacao>()))
                .Callback<HistoricoSimulacao>(h => savedHistorico = h)
                .ReturnsAsync((HistoricoSimulacao h) => h);

            var planejamento = new Planejamento
            {
                Id = "plan1",
                PrazoMaxMeses = 2,
                TipoInvestimento = "poupanca",
                ParticipantesIds = new List<string> { "p1", "foreign-p" },
                DataInicio = new DateTime(2025, 1, 1)
            };
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p1"))
                .ReturnsAsync(new Participante { Id = "p1", PlanejamentoId = "plan1", Nome = "Ana", PatrimonioInicial = new PatrimonioInicial { Valor = 50000m } });
            _participanteRepoMock.Setup(r => r.GetByIdAsync("foreign-p"))
                .ReturnsAsync(new Participante { Id = "foreign-p", PlanejamentoId = "other-plan", Nome = "Intruso", PatrimonioInicial = new PatrimonioInicial { Valor = 999999m } });

            var request = new SimulacaoRequestDto
            {
                TaxaCDI = 12m,
                PercentualCdi = 70m,
                AportesMensais = new List<AporteMensalDto> { new() { PessoaId = "p1", Valor = 1000m } }
            };

            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, 40000m);

            Assert.Equal(0, resultado.MesesParaAtingir);
            Assert.Equal(new DateTime(2025, 1, 1), resultado.DataPrevistaAlvo);
            Assert.All(resultado.DetalhesMensais, d => Assert.Equal(0m, d.Imposto));
            Assert.All(resultado.DetalhesMensais, d => Assert.DoesNotContain(d.Participantes, p => p.ParticipanteId == "foreign-p"));
            Assert.NotNull(savedHistorico);
            Assert.True(savedHistorico!.AtingiuMeta);
            Assert.Equal(12m, savedHistorico.TaxaCdiAnual);
        }

        [Fact]
        public async Task ExecutarSimulacao_CheckpointPosteriorAoInicio_SubstituiSaldoNoMesDoCheckpoint()
        {
            var planejamento = new Planejamento
            {
                Id = "plan1",
                PrazoMaxMeses = 11,
                ParticipantesIds = new List<string> { "p1" },
                DataInicio = new DateTime(2026, 1, 1)
            };
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p1"))
                .ReturnsAsync(new Participante
                {
                    Id = "p1",
                    PlanejamentoId = "plan1",
                    Nome = "Ana",
                    PatrimonioInicial = new PatrimonioInicial { Valor = 10_000m }
                });

            var request = new SimulacaoRequestDto
            {
                TaxaCDI = 10m,
                PercentualCdi = 100m,
                AportesMensais = new List<AporteMensalDto>
                {
                    new() { PessoaId = "p1", Valor = 1_000m, ValorAtual = 100_000m, DataValorAtual = "2026-12-01" }
                }
            };

            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, 1_000_000m);
            var checkpoint = resultado.DetalhesMensais.Single(d => d.Mes == 11);

            Assert.Equal(100_000m, checkpoint.TotalAcumulado, 2);
            Assert.Equal(100_000m, checkpoint.Participantes.Single().Saldo, 2);
        }

        [Fact]
        public async Task ExecutarSimulacao_Checkpoints_MantemSomaIndividualIgualAoTotal_EIgnoraDataAnterior()
        {
            var planejamento = new Planejamento { Id = "plan1", PrazoMaxMeses = 2, DataInicio = new DateTime(2026, 1, 1), ParticipantesIds = new List<string> { "p1", "p2" } };
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p1")).ReturnsAsync(new Participante { Id = "p1", PlanejamentoId = "plan1", PatrimonioInicial = new PatrimonioInicial { Valor = 100m } });
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p2")).ReturnsAsync(new Participante { Id = "p2", PlanejamentoId = "plan1", PatrimonioInicial = new PatrimonioInicial { Valor = 200m } });
            var request = new SimulacaoRequestDto
            {
                TaxaCDI = 10m,
                AportesMensais = new List<AporteMensalDto>
            {
                new() { PessoaId = "p1", ValorAtual = 1_000m, DataValorAtual = "2026-01-10" },
                new() { PessoaId = "p2", ValorAtual = 2_000m, DataValorAtual = "2026-02-10" },
                new() { PessoaId = "desconhecido", ValorAtual = 9_999m, DataValorAtual = "2025-12-10" }
            }
            };
            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, 100_000m);
            Assert.Equal(1_200m, resultado.DetalhesMensais[0].TotalAcumulado);
            Assert.Equal(2_000m, resultado.DetalhesMensais[1].Participantes.Single(p => p.ParticipanteId == "p2").Saldo);
            Assert.All(resultado.DetalhesMensais, d => Assert.Equal(d.TotalAcumulado, d.Participantes.Sum(p => p.Saldo)));
        }

        [Theory]
        [InlineData("poupanca", 50d)]
        [InlineData("cdb_120", 94.8879d)]
        [InlineData("conta_corrente", 20.5984d)]
        public async Task ExecutarSimulacao_TipoInvestimento_DeveUsarTaxaDoTipo(string tipoInvestimento, double rendimentoEsperado)
        {
            var planejamento = new Planejamento
            {
                Id = "plan1",
                PrazoMaxMeses = 1,
                ParticipantesIds = new List<string> { "p1" },
                DataInicio = new DateTime(2026, 1, 1),
                TipoInvestimento = tipoInvestimento
            };
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p1"))
                .ReturnsAsync(new Participante
                {
                    Id = "p1",
                    PlanejamentoId = "plan1",
                    PatrimonioInicial = new PatrimonioInicial { Valor = 10_000m }
                });

            var request = new SimulacaoRequestDto
            {
                TaxaCDI = 10m,
                PercentualCdi = 0m,
                TipoInvestimento = tipoInvestimento,
                AportesMensais = new List<AporteMensalDto>
                {
                    new() { PessoaId = "p1", Valor = 0m }
                }
            };

            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, 100_000m);

            Assert.Equal((decimal)rendimentoEsperado, resultado.DetalhesMensais[1].RendimentoBruto, 2);
        }

        [Fact]
        public async Task ExecutarSimulacao_TipoGlobalVazio_DeveUsarTipoUnicoDaPessoa()
        {
            var planejamento = new Planejamento
            {
                Id = "plan1",
                PrazoMaxMeses = 1,
                ParticipantesIds = new List<string> { "p1" },
                DataInicio = new DateTime(2026, 1, 1),
                TipoInvestimento = ""
            };
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p1"))
                .ReturnsAsync(new Participante
                {
                    Id = "p1",
                    PlanejamentoId = "plan1",
                    PatrimonioInicial = new PatrimonioInicial
                    {
                        Valor = 10_000m,
                        TipoInvestimento = "poupanca"
                    }
                });

            var request = new SimulacaoRequestDto
            {
                TaxaCDI = 10m,
                PercentualCdi = 100m,
                AportesMensais = new List<AporteMensalDto>
                {
                    new() { PessoaId = "p1", Valor = 0m }
                }
            };

            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, 100_000m);

            Assert.Equal(50m, resultado.DetalhesMensais[1].RendimentoBruto, 2);
            Assert.Equal(0m, resultado.DetalhesMensais[1].Imposto);
        }

        [Fact]
        public async Task ExecutarSimulacao_PlanoNovoSemTaxa_DeveUsarDefaultsDosParametros()
        {
            var planejamento = new Planejamento
            {
                Id = "plan1",
                PrazoMaxMeses = 1,
                ParticipantesIds = new List<string> { "p1" },
                DataInicio = new DateTime(2026, 1, 1),
                TipoInvestimento = "cdb_100",
                TaxaCdiAnual = 0m,
                PercentualCdi = 0m
            };
            _participanteRepoMock.Setup(r => r.GetByIdAsync("p1"))
                .ReturnsAsync(new Participante
                {
                    Id = "p1",
                    PlanejamentoId = "plan1",
                    PatrimonioInicial = new PatrimonioInicial { Valor = 10_000m }
                });

            var request = new SimulacaoRequestDto
            {
                TaxaCDI = 0m,
                PercentualCdi = 0m,
                TipoInvestimento = "cdb_100",
                AportesMensais = new List<AporteMensalDto>
                {
                    new() { PessoaId = "p1", Valor = 0m }
                }
            };

            var resultado = await _service.ExecutarSimulacaoAsync(request, planejamento, 100_000m);

            Assert.True(resultado.DetalhesMensais[1].RendimentoBruto > 0m);
            Assert.InRange(resultado.DetalhesMensais[1].RendimentoBruto, 83m, 84m);
        }
    }
}
