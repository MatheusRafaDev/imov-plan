using FluentValidation;
using ImovPlan.Application.DTOs;
using ImovPlan.Domain.Entities;

namespace ImovPlan.Application.Validators
{
    public class AporteExtraDtoValidator : AbstractValidator<AporteExtraDto>
    {
        public AporteExtraDtoValidator()
        {
            RuleFor(x => x.Data).NotEmpty().WithMessage("A data do aporte extra é obrigatória.");
            RuleFor(x => x.Valor)
                .InclusiveBetween(-ValidationLimits.MaxMoney, ValidationLimits.MaxMoney)
                .WithMessage("O valor do aporte extra deve estar entre -R$ 100 milhões e R$ 100 milhões.")
                .NotEqual(0).WithMessage("O valor do aporte extra não pode ser zero.");
            RuleFor(x => x.Origem)
                .NotEmpty().WithMessage("A origem do aporte extra é obrigatória.")
                .MaximumLength(ValidationLimits.MaxStringLength)
                .WithMessage("A origem do aporte extra deve ter no máximo 200 caracteres.");
            RuleFor(x => x.PessoaId).MaximumLength(ValidationLimits.MaxIdLength);
            RuleFor(x => x.PessoaNome).MaximumLength(ValidationLimits.MaxNameLength);
            RuleFor(x => x.Tipo).NotEmpty().Must(ValidationLimits.AllowedExtraTypes.Contains)
                .WithMessage("O tipo do aporte extra deve ser Aporte ou Retirada.");
            RuleFor(x => x.Motivo).MaximumLength(ValidationLimits.MaxStringLength);
        }
    }

    public class AporteMensalDtoValidator : AbstractValidator<AporteMensalDto>
    {
        public AporteMensalDtoValidator()
        {
            RuleFor(x => x.PessoaId).NotEmpty().MaximumLength(ValidationLimits.MaxIdLength);
            RuleFor(x => x.PessoaNome).MaximumLength(ValidationLimits.MaxNameLength);
            RuleFor(x => x.Valor)
                .InclusiveBetween(0, ValidationLimits.MaxMoney)
                .WithMessage("O aporte mensal deve estar entre zero e R$ 100 milhões.");
            RuleFor(x => x.ValorAtual)
                .InclusiveBetween(0, ValidationLimits.MaxMoney)
                .WithMessage("O valor atual deve estar entre zero e R$ 100 milhões.")
                .When(x => x.ValorAtual.HasValue);
            RuleFor(x => x.DataValorAtual)
                .Must(ValidationLimits.IsValidDate)
                .WithMessage("A data do valor atual deve usar o formato yyyy-MM-dd.")
                .When(x => !string.IsNullOrWhiteSpace(x.DataValorAtual));
        }
    }

    public class ConsultoriaRequestDtoValidator : AbstractValidator<ConsultoriaRequestDto>
    {
        public ConsultoriaRequestDtoValidator()
        {
            RuleFor(x => x.Pessoas)
                .NotEmpty().WithMessage("É necessário informar ao menos uma pessoa.")
                .Must(x => x == null || x.Count <= ValidationLimits.MaxPeople)
                .WithMessage("A consultoria aceita no máximo 10 pessoas.");
            RuleForEach(x => x.Pessoas).SetValidator(new PessoaConsultoriaDtoValidator());
            RuleFor(x => x.Renda_Total_Bruta)
                .InclusiveBetween(0, ValidationLimits.MaxMoney)
                .WithMessage("A renda total bruta deve estar entre zero e R$ 100 milhões.");
            RuleFor(x => x.Imovel).SetValidator((IValidator<Planejamento?>)new PlanejamentoValidator())
                .When(x => x.Imovel != null);
        }
    }

    public class PessoaConsultoriaDtoValidator : AbstractValidator<PessoaConsultoriaDto>
    {
        public PessoaConsultoriaDtoValidator()
        {
            RuleFor(x => x.Nome).NotEmpty().MaximumLength(ValidationLimits.MaxNameLength);
            RuleFor(x => x.Renda_Mensal).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.Renda_Complementar).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.Gastos_Totais_Calculados).InclusiveBetween(0, ValidationLimits.MaxMoney);
        }
    }

    public class PessoaDtoValidator : AbstractValidator<PessoaDto>
    {
        public PessoaDtoValidator()
        {
            RuleFor(x => x.Nome).NotEmpty().MaximumLength(ValidationLimits.MaxNameLength);
            RuleFor(x => x.RendaMensal).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.GastosMensais).InclusiveBetween(0, ValidationLimits.MaxMoney);
        }
    }

    public class SimInputDtoValidator : AbstractValidator<SimInputDto>
    {
        public SimInputDtoValidator()
        {
            RuleFor(x => x.ValorImovel).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.PercentualEntrada).InclusiveBetween(0, ValidationLimits.MaxRate);
            RuleFor(x => x.AporteMensalTotal).InclusiveBetween(0, ValidationLimits.MaxMoney);
        }
    }

    public class SimulacaoRequestDtoValidator : AbstractValidator<SimulacaoRequestDto>
    {
        public SimulacaoRequestDtoValidator()
        {
            RuleFor(x => x.ObjetivoId).NotEmpty().MaximumLength(ValidationLimits.MaxIdLength);
            RuleFor(x => x.AportesMensais)
                .NotEmpty()
                .Must(x => x == null || x.Count <= ValidationLimits.MaxMonthlyEntries)
                .WithMessage("A lista de aportes mensais excede o limite permitido.");
            RuleForEach(x => x.AportesMensais).SetValidator(new AporteMensalDtoValidator());
            RuleFor(x => x.AportesExtras)
                .Must(x => x == null || x.Count <= ValidationLimits.MaxExtraEntries)
                .WithMessage("A lista de aportes extras excede o limite permitido.");
            RuleForEach(x => x.AportesExtras).SetValidator(new AporteExtraDtoValidator());
            RuleFor(x => x.TaxaCDI).InclusiveBetween(0, ValidationLimits.MaxRate);
            RuleFor(x => x.PercentualCdi).InclusiveBetween(0, ValidationLimits.MaxCdiPercentage);
            RuleFor(x => x.PrazoMaxMeses)
                .InclusiveBetween(0, ValidationLimits.MaxMonths)
                .When(x => x.PrazoMaxMeses.HasValue);
            RuleFor(x => x.ValorImovel)
                .InclusiveBetween(0, ValidationLimits.MaxMoney)
                .When(x => x.ValorImovel.HasValue);
            RuleFor(x => x.ValorJaGuardado)
                .InclusiveBetween(0, ValidationLimits.MaxMoney)
                .When(x => x.ValorJaGuardado.HasValue);
            RuleFor(x => x.PercentualEntrada)
                .InclusiveBetween(0, ValidationLimits.MaxRate)
                .When(x => x.PercentualEntrada.HasValue);
            RuleFor(x => x.PercentualCustosExtras)
                .InclusiveBetween(0, ValidationLimits.MaxRate)
                .When(x => x.PercentualCustosExtras.HasValue);
            RuleFor(x => x.DataInicio)
                .Must(ValidationLimits.IsValidDate)
                .WithMessage("A data de início deve usar o formato yyyy-MM-dd.")
                .When(x => !string.IsNullOrWhiteSpace(x.DataInicio));
            RuleFor(x => x.TipoInvestimento)
                .Must(x => x != null && ValidationLimits.AllowedInvestmentTypes.Contains(x))
                .WithMessage("Tipo de investimento inválido.")
                .When(x => !string.IsNullOrWhiteSpace(x.TipoInvestimento));
            RuleFor(x => x.Cenario)
                .NotEmpty().Must(ValidationLimits.AllowedScenarios.Contains)
                .WithMessage("Cenário inválido. Use pessimista, realista ou otimista.");
            RuleFor(x => x.AportesRegularesEditados)
                .Must(x => x == null || x.Count <= ValidationLimits.MaxMonthlyEntries);
            RuleForEach(x => x.AportesRegularesEditados)
                .Must(x => x.Value >= 0 && x.Value <= ValidationLimits.MaxMoney);
            RuleFor(x => x.AportesRegularesEditadosPorPessoa)
                .Must(x => x == null || x.Count <= ValidationLimits.MaxPeople);
            RuleForEach(x => x.AportesRegularesEditadosPorPessoa)
                .Must(x => x.Value != null
                    && x.Value.Count <= ValidationLimits.MaxMonthlyEntries
                    && x.Value.Values.All(v => v >= 0 && v <= ValidationLimits.MaxMoney));
        }
    }

    public class ObjetivoImovelDtoValidator : AbstractValidator<ObjetivoImovelDto>
    {
        public ObjetivoImovelDtoValidator()
        {
            RuleFor(x => x.ValorImovel).InclusiveBetween(0, ValidationLimits.MaxMoney);
            RuleFor(x => x.PercentualEntrada).InclusiveBetween(0, ValidationLimits.MaxRate);
            RuleFor(x => x.PrazoMeses).InclusiveBetween(1, ValidationLimits.MaxMonths);
        }
    }

    public class AvaliacaoRegiaoRequestDtoValidator : AbstractValidator<AvaliacaoRegiaoRequestDto>
    {
        public AvaliacaoRegiaoRequestDtoValidator()
        {
            RuleFor(x => x.QuantidadeMercados).InclusiveBetween(0, 10_000);
            RuleFor(x => x.QuantidadeFarmacias).InclusiveBetween(0, 10_000);
            RuleFor(x => x.QuantidadeEscolas).InclusiveBetween(0, 10_000);
            RuleFor(x => x.QuantidadeHospitais).InclusiveBetween(0, 10_000);
            RuleFor(x => x.QuantidadeParques).InclusiveBetween(0, 10_000);
            RuleFor(x => x.PrincipaisLocais)
                .Must(x => x == null || x.Count <= 10)
                .WithMessage("A lista de principais locais aceita no máximo 10 itens.");
            RuleForEach(x => x.PrincipaisLocais).MaximumLength(60);
        }
    }
}
