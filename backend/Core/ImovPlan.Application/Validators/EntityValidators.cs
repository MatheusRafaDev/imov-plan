using FluentValidation;
using ImovPlan.Domain.Entities;

namespace ImovPlan.Application.Validators
{
    public class PlanejamentoValidator : AbstractValidator<Planejamento>
    {
        public PlanejamentoValidator()
        {
            RuleFor(x => x.NomePlano).MaximumLength(120);
            RuleFor(x => x.ValorImovel).InclusiveBetween(0, ValidationLimits.MaxMoney)
                .When(x => x.ValorImovel.HasValue);
            RuleFor(x => x.PercentualEntrada).InclusiveBetween(0, ValidationLimits.MaxRate)
                .When(x => x.PercentualEntrada.HasValue);
            RuleFor(x => x.PercentualCustosExtras).InclusiveBetween(0, ValidationLimits.MaxRate)
                .When(x => x.PercentualCustosExtras.HasValue);
            RuleFor(x => x.ValorJaGuardado).InclusiveBetween(0, ValidationLimits.MaxMoney)
                .When(x => x.ValorJaGuardado.HasValue);
            RuleFor(x => x.PrazoMaxMeses).InclusiveBetween(0, ValidationLimits.MaxMonths)
                .When(x => x.PrazoMaxMeses.HasValue);
            RuleFor(x => x.TaxaCdiAnual).InclusiveBetween(0, ValidationLimits.MaxRate)
                .When(x => x.TaxaCdiAnual.HasValue);
            RuleFor(x => x.PercentualCdi).InclusiveBetween(0, ValidationLimits.MaxCdiPercentage)
                .When(x => x.PercentualCdi.HasValue);
            RuleFor(x => x.BancoEscolhidoTaxa).InclusiveBetween(0, ValidationLimits.MaxRate)
                .When(x => x.BancoEscolhidoTaxa.HasValue);
            RuleFor(x => x.TipoInvestimento)
                .Must(x => x != null && ValidationLimits.AllowedInvestmentTypes.Contains(x))
                .When(x => !string.IsNullOrWhiteSpace(x.TipoInvestimento));
            RuleFor(x => x.Estado).MaximumLength(2);
            RuleFor(x => x.Cidade).MaximumLength(ValidationLimits.MaxNameLength);
            RuleFor(x => x.Status).Must(x => x is "Draft" or "Completed");
            RuleFor(x => x.SessionId).MaximumLength(ValidationLimits.MaxIdLength);
            RuleFor(x => x.ParticipantesIds)
                .Must(x => x == null || x.Count <= 100)
                .WithMessage("A lista de participantes excede o limite permitido.");
            RuleFor(x => x.MesesConcluidos)
                .Must(x => x == null || x.Count <= ValidationLimits.MaxMonths);
            RuleFor(x => x.CustosCompra).SetValidator((IValidator<CustosCompra?>)new CustosCompraValidator())
                .When(x => x.CustosCompra != null);
        }
    }

    public class CustosCompraValidator : AbstractValidator<CustosCompra>
    {
        public CustosCompraValidator()
        {
            RuleFor(x => x.ValorEntrada).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.CustoITBI).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.CustoEscritura).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.CustoRegistro).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.TotalNecessario).InclusiveBetween(0, ValidationLimits.MaxMoney);
        }
    }

    public class ParticipanteValidator : AbstractValidator<Participante>
    {
        public ParticipanteValidator()
        {
            RuleFor(x => x.PlanejamentoId).NotEmpty().MaximumLength(ValidationLimits.MaxIdLength);
            RuleFor(x => x.Nome).NotEmpty().MaximumLength(ValidationLimits.MaxNameLength);
            RuleFor(x => x.RendaMensal).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.RendaComplementar).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.GastosMensais).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.SobraMensal).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.AporteMensal).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.DiaAporte).InclusiveBetween(1, 31).When(x => x.DiaAporte.HasValue);
            RuleFor(x => x.PatrimonioInicial).SetValidator((IValidator<PatrimonioInicial?>)new PatrimonioInicialValidator())
                .When(x => x.PatrimonioInicial != null);
            RuleFor(x => x.ValorAtual).InclusiveBetween(0, ValidationLimits.MaxMoney)
                .When(x => x.ValorAtual.HasValue);
        }
    }

    public class PatrimonioInicialValidator : AbstractValidator<PatrimonioInicial>
    {
        public PatrimonioInicialValidator()
        {
            RuleFor(x => x.Valor).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.TipoInvestimento)
                .Must(x => x != null && ValidationLimits.AllowedInvestmentTypes.Contains(x))
                .When(x => !string.IsNullOrWhiteSpace(x.TipoInvestimento));
        }
    }

    public class ParametrosFinanceirosValidator : AbstractValidator<ParametrosFinanceiros>
    {
        public ParametrosFinanceirosValidator()
        {
            RuleFor(x => x.Codigo).NotEmpty().MaximumLength(50);
            RuleFor(x => x.Descricao).MaximumLength(200);
            RuleFor(x => x.TaxaCdiAnualPadrao).InclusiveBetween(0, ValidationLimits.MaxRate);
            RuleFor(x => x.PercentualCdiPadrao).InclusiveBetween(0, ValidationLimits.MaxCdiPercentage);
            RuleFor(x => x.PrazoMaxSimulacaoMeses).InclusiveBetween(0, ValidationLimits.MaxMonths);
            RuleFor(x => x.PrazoFinanciamentoPadraoMeses).InclusiveBetween(0, ValidationLimits.MaxMonths);
            RuleFor(x => x.TaxaFinanciamentoAnualPadrao).InclusiveBetween(0, ValidationLimits.MaxRate);
            RuleFor(x => x.TaxaMcmvAnualPadrao).InclusiveBetween(0, ValidationLimits.MaxRate);
            RuleFor(x => x.TaxaSbpeAnualPadrao).InclusiveBetween(0, ValidationLimits.MaxRate);
            RuleFor(x => x.LimiteComprometimentoRenda).InclusiveBetween(0, 1);
            RuleFor(x => x.FgtsPercentualParcela).InclusiveBetween(0, 1);
            RuleFor(x => x.CustoItbiPadrao).InclusiveBetween(0, 1);
            RuleFor(x => x.CustoEscrituraPadrao).InclusiveBetween(0, 1);
            RuleFor(x => x.CustoRegistroPadrao).InclusiveBetween(0, 1);
            RuleFor(x => x.ItbiIsencaoSp).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.TetoSfh).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.ItbiCheio).InclusiveBetween(0, 1);
            RuleFor(x => x.ItbiSfh).InclusiveBetween(0, 1);
            RuleFor(x => x.CapCustosCompra).InclusiveBetween(0, 1);
            RuleFor(x => x.Investimentos).NotNull().Must(x => x == null || x.Count <= 100);
            RuleForEach(x => x.Investimentos).SetValidator(new InvestimentoParametroValidator());
            RuleFor(x => x.AliquotasIr).NotNull().Must(x => x == null || x.Count <= 100);
            RuleForEach(x => x.AliquotasIr).SetValidator(new AliquotaIrParametroValidator());
            RuleFor(x => x.FaixasCartorio).NotNull().Must(x => x == null || x.Count <= 100);
            RuleForEach(x => x.FaixasCartorio).SetValidator(new FaixaCartorioParametroValidator());
            RuleFor(x => x.BancosFinanciamento).NotNull().Must(x => x == null || x.Count <= 100);
            RuleForEach(x => x.BancosFinanciamento).SetValidator(new BancoFinanciamentoParametroValidator());
        }
    }

    public class InvestimentoParametroValidator : AbstractValidator<InvestimentoParametro>
    {
        public InvestimentoParametroValidator()
        {
            RuleFor(x => x.Tipo).NotEmpty().MaximumLength(50);
            RuleFor(x => x.Nome).NotEmpty().MaximumLength(100);
            RuleFor(x => x.PercentualCdi).InclusiveBetween(0, ValidationLimits.MaxCdiPercentage);
        }
    }

    public class AliquotaIrParametroValidator : AbstractValidator<AliquotaIrParametro>
    {
        public AliquotaIrParametroValidator()
        {
            RuleFor(x => x.AteDias).InclusiveBetween(0, ValidationLimits.MaxMonths).When(x => x.AteDias.HasValue);
            RuleFor(x => x.Aliquota).InclusiveBetween(0, 1);
        }
    }

    public class FaixaCartorioParametroValidator : AbstractValidator<FaixaCartorioParametro>
    {
        public FaixaCartorioParametroValidator()
        {
            RuleFor(x => x.AteValor).InclusiveBetween(0, ValidationLimits.MaxMoney)
                .When(x => x.AteValor.HasValue);
            RuleFor(x => x.ValorFixo).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.Percentual).InclusiveBetween(0, 1);
        }
    }

    public class BancoFinanciamentoParametroValidator : AbstractValidator<BancoFinanciamentoParametro>
    {
        public BancoFinanciamentoParametroValidator()
        {
            RuleFor(x => x.Nome).NotEmpty().MaximumLength(100);
            RuleFor(x => x.TaxaBaseAproximada).InclusiveBetween(0, ValidationLimits.MaxRate);
        }
    }
}
