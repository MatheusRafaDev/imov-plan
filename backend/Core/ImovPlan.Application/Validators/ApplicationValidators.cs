using System.Globalization;
using FluentValidation;
using ImovPlan.Application.DTOs;
using ImovPlan.Domain.Entities;

namespace ImovPlan.Application.Validators
{
    public static class ValidationLimits
    {
        public const decimal MaxMoney = 100_000_000m;
        public const decimal MaxRate = 100m;
        public const decimal MaxCdiPercentage = 500m;
        public const int MaxMonths = 1200;
        public const int MaxPeople = 10;
        public const int MaxMonthlyEntries = 1200;
        public const int MaxExtraEntries = 1000;
        public const int MaxStringLength = 200;
        public const int MaxNameLength = 100;
        public const int MaxIdLength = 100;

        public static readonly HashSet<string> AllowedInvestmentTypes = new(StringComparer.OrdinalIgnoreCase)
        {
            "poupanca",
            "conta_corrente",
            "cdb_100",
            "cdb_120",
            "tesouro_selic",
            "lci_lca",
            "fundo_di",
            "fgts",
            "previdencia",
            "cripto"
        };

        public static readonly HashSet<string> AllowedScenarios = new(StringComparer.OrdinalIgnoreCase)
        {
            "pessimista",
            "realista",
            "otimista"
        };

        public static readonly HashSet<string> AllowedExtraTypes = new(StringComparer.OrdinalIgnoreCase)
        {
            "Aporte",
            "Retirada"
        };

        public static bool IsValidDate(string? value) =>
            !string.IsNullOrWhiteSpace(value)
            && DateTime.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);
    }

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
