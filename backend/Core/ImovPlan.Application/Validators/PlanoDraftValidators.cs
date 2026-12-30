using FluentValidation;
using ImovPlan.Application.DTOs;

namespace ImovPlan.Application.Validators
{
    public class PlanoDraftDtoValidator : AbstractValidator<PlanoDraftDto>
    {
        public PlanoDraftDtoValidator()
        {
            RuleFor(x => x.Objetivo).SetValidator((IValidator<ObjetivoDraftDto?>)new ObjetivoDraftDtoValidator())
                .When(x => x.Objetivo != null);
            RuleFor(x => x.Pessoas)
                .Must(x => x == null || x.Count <= ValidationLimits.MaxPeople)
                .WithMessage("O plano aceita no máximo 10 pessoas.");
            RuleForEach(x => x.Pessoas).SetValidator(new PessoaDraftDtoValidator());
            RuleFor(x => x.AportesExtras)
                .Must(x => x == null || x.Count <= ValidationLimits.MaxExtraEntries)
                .WithMessage("O plano aceita no máximo 1000 aportes extras.");
            RuleForEach(x => x.AportesExtras).SetValidator(new AporteExtraDraftDtoValidator());
            RuleFor(x => x.BancoEscolhido).SetValidator((IValidator<BancoDraftDto?>)new BancoDraftDtoValidator())
                .When(x => x.BancoEscolhido != null);
            RuleFor(x => x.AportesRegularesEditados)
                .Must(x => x == null || x.Count <= ValidationLimits.MaxMonthlyEntries)
                .WithMessage("A lista de aportes regulares excede o limite permitido.");
            RuleForEach(x => x.AportesRegularesEditados)
                .Must(x => x.Value >= 0 && x.Value <= ValidationLimits.MaxMoney)
                .WithMessage("O valor editado deve estar entre zero e R$ 100 milhões.");
            RuleFor(x => x.AportesRegularesEditadosPorPessoa)
                .Must(x => x == null || x.Count <= ValidationLimits.MaxPeople)
                .WithMessage("A lista de aportes por pessoa excede o limite permitido.");
            RuleForEach(x => x.AportesRegularesEditadosPorPessoa)
                .Must(x => x.Value != null
                    && x.Value.Count <= ValidationLimits.MaxMonthlyEntries
                    && x.Value.Values.All(v => v >= 0 && v <= ValidationLimits.MaxMoney))
                .WithMessage("A lista de aportes por pessoa contém valores inválidos.");
            RuleFor(x => x.MesesConcluidos)
                .Must(x => x == null || x.Count <= ValidationLimits.MaxMonths)
                .WithMessage("A lista de meses concluídos excede o limite permitido.");
        }
    }

    public class ObjetivoDraftDtoValidator : AbstractValidator<ObjetivoDraftDto>
    {
        private static readonly HashSet<string> UfsValidas = new(StringComparer.OrdinalIgnoreCase)
        {
            "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA",
            "MG", "MS", "MT", "PA", "PB", "PE", "PI", "PR", "RJ", "RN",
            "RO", "RR", "RS", "SC", "SE", "SP", "TO"
        };

        public ObjetivoDraftDtoValidator()
        {
            RuleFor(x => x.ValorImovel).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.PercentualEntrada).InclusiveBetween(0, ValidationLimits.MaxRate);
            RuleFor(x => x.PercentualCustosExtras).InclusiveBetween(0, ValidationLimits.MaxRate);
            RuleFor(x => x.ValorJaGuardado).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.TaxaCdiAnual).InclusiveBetween(0, ValidationLimits.MaxRate);
            RuleFor(x => x.PercentualCdi).InclusiveBetween(0, ValidationLimits.MaxCdiPercentage);
            RuleFor(x => x.PrazoMaxMeses).InclusiveBetween(0, ValidationLimits.MaxMonths);
            RuleFor(x => x.DataInicio)
                .Must(ValidationLimits.IsValidDate)
                .WithMessage("A data de início deve usar o formato yyyy-MM-dd.")
                .When(x => !string.IsNullOrWhiteSpace(x.DataInicio));
            RuleFor(x => x.NomePlano).MaximumLength(120);
            RuleFor(x => x.TipoInvestimento)
                .Must(x => x != null && ValidationLimits.AllowedInvestmentTypes.Contains(x))
                .WithMessage("Tipo de investimento inválido.")
                .When(x => !string.IsNullOrWhiteSpace(x.TipoInvestimento));
            RuleFor(x => x.Estado)
                .Must(x => UfsValidas.Contains(x!))
                .WithMessage("Estado inválido. Informe uma UF brasileira válida.")
                .When(x => !string.IsNullOrWhiteSpace(x.Estado));
            RuleFor(x => x.Cidade).MaximumLength(ValidationLimits.MaxNameLength);
        }
    }

    public class PessoaDraftDtoValidator : AbstractValidator<PessoaDraftDto>
    {
        public PessoaDraftDtoValidator()
        {
            RuleFor(x => x.Nome).MaximumLength(ValidationLimits.MaxNameLength);
            RuleFor(x => x.Renda_mensal).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.Renda_complementar).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.Gastos_mensais).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.Aporte_mensal).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.ValorInicial).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.ValorAtual)
                .InclusiveBetween(0, ValidationLimits.MaxMoney)
                .When(x => x.ValorAtual.HasValue);
            RuleFor(x => x.DiaAporte)
                .InclusiveBetween(1, 31)
                .When(x => x.DiaAporte.HasValue);
            RuleFor(x => x.TipoInvestimento)
                .Must(x => x != null && ValidationLimits.AllowedInvestmentTypes.Contains(x))
                .When(x => !string.IsNullOrWhiteSpace(x.TipoInvestimento));
            RuleFor(x => x.DataValorAtual)
                .Must(ValidationLimits.IsValidDate)
                .When(x => !string.IsNullOrWhiteSpace(x.DataValorAtual));
            RuleFor(x => x.Gastos_detalhados)
                .Must(x => x == null || x.Count <= 100)
                .WithMessage("A lista de gastos detalhados excede o limite permitido.");
            RuleForEach(x => x.Gastos_detalhados).SetValidator(new GastoDetalhadoDraftDtoValidator());
        }
    }

    public class GastoDetalhadoDraftDtoValidator : AbstractValidator<GastoDetalhadoDraftDto>
    {
        public GastoDetalhadoDraftDtoValidator()
        {
            RuleFor(x => x.Nome).MaximumLength(ValidationLimits.MaxNameLength);
            RuleFor(x => x.Valor).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.Categoria).MaximumLength(ValidationLimits.MaxNameLength);
        }
    }

    public class AporteExtraDraftDtoValidator : AbstractValidator<AporteExtraDraftDto>
    {
        public AporteExtraDraftDtoValidator()
        {
            RuleFor(x => x.Data)
                .Must(ValidationLimits.IsValidDate)
                .When(x => !string.IsNullOrWhiteSpace(x.Data));
            RuleFor(x => x.Valor)
                .InclusiveBetween(-ValidationLimits.MaxMoney, ValidationLimits.MaxMoney)
                .NotEqual(0);
            RuleFor(x => x.Origem).MaximumLength(ValidationLimits.MaxStringLength);
            RuleFor(x => x.PessoaNome).MaximumLength(ValidationLimits.MaxNameLength);
            RuleFor(x => x.PessoaId).MaximumLength(ValidationLimits.MaxIdLength);
            RuleFor(x => x.Tipo).Must(ValidationLimits.AllowedExtraTypes.Contains);
            RuleFor(x => x.Motivo).MaximumLength(ValidationLimits.MaxStringLength);
            RuleFor(x => x.RevertidoEm)
                .Must(ValidationLimits.IsValidDate)
                .When(x => !string.IsNullOrWhiteSpace(x.RevertidoEm));
        }
    }

    public class BancoDraftDtoValidator : AbstractValidator<BancoDraftDto>
    {
        public BancoDraftDtoValidator()
        {
            RuleFor(x => x.Nome).MaximumLength(ValidationLimits.MaxNameLength);
            RuleFor(x => x.Taxa).InclusiveBetween(0, ValidationLimits.MaxRate);
        }
    }
}
