using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ImovPlan.Application.Services.Interfaces;
using ImovPlan.Application.DTOs;
using ImovPlan.Domain.Interfaces;

namespace ImovPlan.Application.Services
{
    public class FinanciamentoService : IFinanciamentoService
    {
        private readonly IParametrosFinanceirosRepository _parametrosRepo;

        public FinanciamentoService(IParametrosFinanceirosRepository parametrosRepo)
        {
            _parametrosRepo = parametrosRepo;
        }

        public object SimularSAC(decimal pv, decimal taxaAnual, int prazoMeses)
        {
            if (prazoMeses <= 0)
                throw new ArgumentOutOfRangeException(nameof(prazoMeses), "O prazo deve ser maior que zero.");

            var i = ConverterTaxaAnualParaMensal(taxaAnual);
            var amortizacaoFixa = pv / prazoMeses;
            var saldoDevedor = pv;
            var parcelas = new List<object>();

            for (int k = 1; k <= prazoMeses; k++)
            {
                var juros = saldoDevedor * i;
                var parcela = amortizacaoFixa + juros;
                saldoDevedor -= amortizacaoFixa;

                // Correção de precisão no último mês
                if (k == prazoMeses) saldoDevedor = 0;

                parcelas.Add(new
                {
                    Mes = k,
                    Amortizacao = Math.Round(amortizacaoFixa, 2),
                    Juros = Math.Round(juros, 2),
                    Parcela = Math.Round(parcela, 2),
                    SaldoDevedor = Math.Round(saldoDevedor, 2)
                });
            }

            return new { Sistema = "SAC", Parcelas = parcelas };
        }

        public object SimularPrice(decimal pv, decimal taxaAnual, int prazoMeses)
        {
            if (prazoMeses <= 0)
                throw new ArgumentOutOfRangeException(nameof(prazoMeses), "O prazo deve ser maior que zero.");

            var i = ConverterTaxaAnualParaMensal(taxaAnual);
            decimal pmt;
            if (i <= 0m)
            {
                pmt = pv / prazoMeses;
            }
            else
            {
                // Fórmula equivalente sem overflow: PMT = PV * i / (1 - (1 + i)^(-n))
                var iDouble = (double)i;
                var denom = 1.0 - Math.Pow(1.0 + iDouble, -prazoMeses);
                if (double.IsNaN(denom) || double.IsInfinity(denom) || denom <= 1e-15)
                {
                    pmt = pv / prazoMeses;
                }
                else
                {
                    var pmtDouble = (double)pv * iDouble / denom;
                    if (double.IsNaN(pmtDouble) || double.IsInfinity(pmtDouble) || pmtDouble > (double)decimal.MaxValue)
                        throw new ArgumentOutOfRangeException(nameof(taxaAnual), "Os parâmetros informados excedem o limite numérico do cálculo.");

                    pmt = (decimal)pmtDouble;
                }
            }

            var saldoDevedor = pv;
            var parcelas = new List<object>();

            for (int k = 1; k <= prazoMeses; k++)
            {
                var juros = saldoDevedor * i;
                var amortizacao = pmt - juros;
                saldoDevedor -= amortizacao;

                if (k == prazoMeses) saldoDevedor = 0;

                parcelas.Add(new
                {
                    Mes = k,
                    Amortizacao = Math.Round(amortizacao, 2),
                    Juros = Math.Round(juros, 2),
                    Parcela = Math.Round(pmt, 2),
                    SaldoDevedor = Math.Round(saldoDevedor, 2)
                });
            }

            return new { Sistema = "PRICE", Parcelas = parcelas };
        }

        public object CompararSistemas(decimal pv, decimal taxaAnual, int prazoMeses)
        {
            return new
            {
                SAC = SimularSAC(pv, taxaAnual, prazoMeses),
                PRICE = SimularPrice(pv, taxaAnual, prazoMeses)
            };
        }

        public decimal CalcularCET(decimal pv, decimal taxaAnual, int prazoMeses, decimal taxaMip, decimal taxaDfi, decimal taxaAdmin)
        {
            if (prazoMeses <= 0 || pv <= 0)
                return 0m;

            var i = ConverterTaxaAnualParaMensal(taxaAnual);
            var amortizacao = pv / prazoMeses;
            var fluxosDeCaixa = new double[prazoMeses + 1];
            fluxosDeCaixa[0] = -(double)pv;
            var saldoDevedor = pv;

            for (int k = 1; k <= prazoMeses; k++)
            {
                var juros = saldoDevedor * i;
                var parcela = amortizacao + juros;
                var seguroMip = saldoDevedor * taxaMip;
                var seguroDfi = pv * taxaDfi;
                var custoMensal = parcela + seguroMip + seguroDfi + taxaAdmin;

                fluxosDeCaixa[k] = (double)custoMensal;
                saldoDevedor -= amortizacao;
            }

            // Newton-Raphson para TIR (IRR) com proteções numéricas
            double tirMensal = Math.Max(-0.99, (double)i);
            for (int iter = 0; iter < 100; iter++)
            {
                double npv = 0;
                double dNpv = 0;
                double baseVal = 1.0 + tirMensal;
                if (baseVal <= 1e-9) break;

                bool overflow = false;
                for (int k = 0; k <= prazoMeses; k++)
                {
                    double factor = Math.Pow(baseVal, k);
                    if (double.IsNaN(factor) || double.IsInfinity(factor) || factor == 0.0)
                    {
                        overflow = true;
                        break;
                    }

                    npv += fluxosDeCaixa[k] / factor;
                    if (k > 0)
                    {
                        dNpv -= k * fluxosDeCaixa[k] / (factor * baseVal);
                    }
                }

                if (overflow || double.IsNaN(npv) || double.IsInfinity(npv)) break;
                if (Math.Abs(npv) < 1e-6) break;
                if (Math.Abs(dNpv) < 1e-12 || double.IsNaN(dNpv) || double.IsInfinity(dNpv)) break;

                double nextTir = tirMensal - npv / dNpv;
                if (double.IsNaN(nextTir) || double.IsInfinity(nextTir)) break;
                if (nextTir <= -0.99) nextTir = -0.99;

                if (Math.Abs(nextTir - tirMensal) < 1e-7)
                {
                    tirMensal = nextTir;
                    break;
                }
                tirMensal = nextTir;
            }

            var cetAnualDouble = Math.Pow(1.0 + tirMensal, 12) - 1.0;
            if (double.IsNaN(cetAnualDouble) || double.IsInfinity(cetAnualDouble))
                return Math.Round(taxaAnual, 2);

            var cetPercent = cetAnualDouble * 100.0;
            if (Math.Abs(cetPercent) > (double)decimal.MaxValue / 2.0)
                return Math.Round(taxaAnual, 2);

            return Math.Round((decimal)cetPercent, 2);
        }

        public async Task<bool> VerificarComprometimentoRendaAsync(decimal rendaBrutaFamiliar, decimal parcelaCalculada)
        {
            var parametros = await _parametrosRepo.GetAtivoAsync();
            var limite = rendaBrutaFamiliar * parametros.LimiteComprometimentoRenda;
            return parcelaCalculada <= limite;
        }

        public async Task<object> SimularFGTSAsync(decimal saldoDevedor, decimal saldoFgts, int modalidade, decimal parcelaAtual, int prazoRestante)
        {
            if (modalidade == 1) // Entrada/Abatimento SD
            {
                var novoSaldo = saldoDevedor - saldoFgts;
                return new { NovoSaldo = novoSaldo > 0 ? novoSaldo : 0m };
            }
            if (modalidade == 3) // Até 80% da Parcela por até 12 meses, respeitando saldo FGTS e prazo restante
            {
                var parametros = await _parametrosRepo.GetAtivoAsync();
                var descontoMaximo = parcelaAtual * parametros.FgtsPercentualParcela;

                if (saldoFgts <= 0m || prazoRestante <= 0 || descontoMaximo <= 0m)
                {
                    return new
                    {
                        ParcelaPagaPeloCliente = Math.Round(parcelaAtual, 2),
                        DescontoMensal = 0m,
                        DuracaoMeses = 0
                    };
                }

                var mesesLimite = Math.Min(12, prazoRestante);
                var mesesComDescontoCheio = (int)Math.Floor(saldoFgts / descontoMaximo);
                int duracaoMeses;
                decimal descontoEfetivo;

                if (mesesComDescontoCheio >= mesesLimite)
                {
                    duracaoMeses = mesesLimite;
                    descontoEfetivo = descontoMaximo;
                }
                else if (mesesComDescontoCheio > 0)
                {
                    duracaoMeses = mesesComDescontoCheio;
                    descontoEfetivo = descontoMaximo;
                }
                else
                {
                    duracaoMeses = 1;
                    descontoEfetivo = Math.Min(saldoFgts, descontoMaximo);
                }

                var parcelaPagaPeloCliente = Math.Max(0m, parcelaAtual - descontoEfetivo);
                return new
                {
                    ParcelaPagaPeloCliente = Math.Round(parcelaPagaPeloCliente, 2),
                    DescontoMensal = Math.Round(descontoEfetivo, 2),
                    DuracaoMeses = duracaoMeses
                };
            }
            if (modalidade == 2) // Redução de prazo mantendo a parcela
            {
                return new { Erro = "Modalidade 2 (Redução de prazo) ainda não suportada." };
            }
            return new { Erro = "Modalidade inválida" };
        }

        private decimal ConverterTaxaAnualParaMensal(decimal taxaAnualPercentual)
        {
            if (taxaAnualPercentual <= 0m) return 0m;
            var taxaDecimal = taxaAnualPercentual / 100m;
            return (decimal)Math.Pow((double)(1m + taxaDecimal), 1.0 / 12.0) - 1m;
        }
    }
}
