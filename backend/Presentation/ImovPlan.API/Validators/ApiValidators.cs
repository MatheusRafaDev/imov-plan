using FluentValidation;
using ImovPlan.API.Controllers;
using System;
using System.Globalization;
using System.Text;

namespace ImovPlan.API.Validators
{
    internal static class PasswordValidationRules
    {
        public static IRuleBuilderOptions<T, string> ApplyPasswordLengthRules<T>(
            this IRuleBuilder<T, string> ruleBuilder,
            string requiredMessage)
        {
            return ruleBuilder
                .NotEmpty().WithMessage(requiredMessage)
                .MaximumLength(72).WithMessage("A senha deve ter no máximo 72 caracteres.")
                .Must(password => Encoding.UTF8.GetByteCount(password ?? string.Empty) <= 72)
                .WithMessage("A senha deve ter no máximo 72 bytes.");
        }

        public static IRuleBuilderOptions<T, string> ApplyPasswordRules<T>(
            this IRuleBuilder<T, string> ruleBuilder,
            string requiredMessage)
        {
            return ruleBuilder
                .ApplyPasswordLengthRules(requiredMessage)
                .MinimumLength(8).WithMessage("A senha deve ter pelo menos 8 caracteres.")
                .Matches(@"[a-zA-ZÀ-ÿ]").WithMessage("A senha deve conter pelo menos uma letra.")
                .Matches(@"[0-9]").WithMessage("A senha deve conter pelo menos um número.");
        }
    }

    internal static class BirthDateValidationHelper
    {
        public static bool TryParseBirthDate(string? date, out DateTime parsed)
        {
            if (string.IsNullOrWhiteSpace(date))
            {
                parsed = default;
                return false;
            }

            if (DateTime.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out parsed))
                return true;

            if (DateTime.TryParse(date, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out parsed))
            {
                parsed = parsed.Date;
                return true;
            }

            return false;
        }

        public static bool BePastDate(string? date)
        {
            if (!TryParseBirthDate(date, out var parsed)) return false;
            return parsed.Date <= DateTime.UtcNow.Date;
        }

        public static bool BeAtLeast18(string? date)
        {
            if (!TryParseBirthDate(date, out var parsed)) return false;
            var today = DateTime.UtcNow.Date;
            var age = today.Year - parsed.Year;
            if (parsed.Date > today.AddYears(-age)) age--;
            return age >= 18;
        }

        public static bool BeUnder120(string? date)
        {
            if (!TryParseBirthDate(date, out var parsed)) return false;
            var today = DateTime.UtcNow.Date;
            var age = today.Year - parsed.Year;
            if (parsed.Date > today.AddYears(-age)) age--;
            return age <= 120;
        }
    }

    // Auth Validators
    public class RegisterRequestValidator : AbstractValidator<RegisterRequest>
    {
        public RegisterRequestValidator()
        {
            RuleFor(x => x.Email).NotEmpty().WithMessage("Email é obrigatório.")
                .EmailAddress().WithMessage("Formato de email inválido.")
                .MaximumLength(254).WithMessage("O email deve ter no máximo 254 caracteres.");
            RuleFor(x => x.Password).ApplyPasswordRules("Senha é obrigatória.");
            RuleFor(x => x.Name).NotEmpty().WithMessage("Nome é obrigatório.")
                .MaximumLength(100).WithMessage("O nome deve ter no máximo 100 caracteres.");
            RuleFor(x => x.DataNascimento).NotEmpty().WithMessage("A data de nascimento é obrigatória.");

            When(x => !string.IsNullOrWhiteSpace(x.DataNascimento), () =>
            {
                RuleFor(x => x.DataNascimento)
                    .Must(d => BirthDateValidationHelper.TryParseBirthDate(d, out _)).WithMessage("Formato de data de nascimento inválido.")
                    .Must(BirthDateValidationHelper.BePastDate).WithMessage("A data de nascimento não pode ser no futuro.")
                    .Must(BirthDateValidationHelper.BeAtLeast18).WithMessage("Você precisa ter pelo menos 18 anos para se cadastrar.")
                    .Must(BirthDateValidationHelper.BeUnder120).WithMessage("Insira uma data de nascimento válida.");
            });
        }
    }

    public class LoginRequestValidator : AbstractValidator<LoginRequest>
    {
        public LoginRequestValidator()
        {
            RuleFor(x => x.Email).NotEmpty().WithMessage("Email é obrigatório.")
                .MaximumLength(254).WithMessage("O email deve ter no máximo 254 caracteres.");
            RuleFor(x => x.Password).ApplyPasswordLengthRules("Senha é obrigatória.");
        }
    }

    public class ForgotPasswordRequestValidator : AbstractValidator<ForgotPasswordRequest>
    {
        public ForgotPasswordRequestValidator()
        {
            RuleFor(x => x.Email).NotEmpty().WithMessage("Email é obrigatório.")
                .EmailAddress().WithMessage("Formato de email inválido.")
                .MaximumLength(254).WithMessage("O email deve ter no máximo 254 caracteres.");
        }
    }

    public class ResetPasswordRequestValidator : AbstractValidator<ResetPasswordRequest>
    {
        public ResetPasswordRequestValidator()
        {
            RuleFor(x => x.Token).NotEmpty().WithMessage("Token é obrigatório.")
                .MaximumLength(512).WithMessage("O token deve ter no máximo 512 caracteres.");
            RuleFor(x => x.NewPassword).ApplyPasswordRules("Nova senha é obrigatória.");
        }
    }

    public class ChangePasswordRequestValidator : AbstractValidator<ChangePasswordRequest>
    {
        public ChangePasswordRequestValidator()
        {
            RuleFor(x => x.SenhaAtual).ApplyPasswordLengthRules("A senha atual é obrigatória.");
            RuleFor(x => x.NovaSenha).ApplyPasswordRules("A nova senha é obrigatória.");
        }
    }

    public class GoogleAuthRequestValidator : AbstractValidator<GoogleAuthRequest>
    {
        public GoogleAuthRequestValidator()
        {
            RuleFor(x => x.Token).NotEmpty().WithMessage("Token é obrigatório.")
                .MaximumLength(4096).WithMessage("O token deve ter no máximo 4096 caracteres.");
        }
    }

    // Financiamento Validators
    public class SimularRequestValidator : AbstractValidator<SimularRequest>
    {
        public SimularRequestValidator()
        {
            RuleFor(x => x.ValorFinanciado).GreaterThan(0).WithMessage("ValorFinanciado deve ser > 0.");
            RuleFor(x => x.PrazoMeses).GreaterThan(0).WithMessage("PrazoMeses deve ser > 0.")
                                      .LessThanOrEqualTo(1200).WithMessage("PrazoMeses não pode exceder 1200.");
            RuleFor(x => x.TaxaAnual).GreaterThan(0).WithMessage("TaxaAnual deve ser > 0.");
        }
    }

    public class CetRequestValidator : AbstractValidator<CetRequest>
    {
        public CetRequestValidator()
        {
            RuleFor(x => x.ValorFinanciado).GreaterThan(0).WithMessage("ValorFinanciado deve ser > 0.");
            RuleFor(x => x.PrazoMeses).GreaterThan(0).WithMessage("PrazoMeses deve ser > 0.")
                                      .LessThanOrEqualTo(1200).WithMessage("PrazoMeses não pode exceder 1200.");
            RuleFor(x => x.TaxaAnual).GreaterThan(0).WithMessage("TaxaAnual deve ser > 0.");
            RuleFor(x => x.TaxaMip).GreaterThanOrEqualTo(0).WithMessage("TaxaMip deve ser >= 0.");
            RuleFor(x => x.TaxaDfi).GreaterThanOrEqualTo(0).WithMessage("TaxaDfi deve ser >= 0.");
            RuleFor(x => x.TaxaAdmin).GreaterThanOrEqualTo(0).WithMessage("TaxaAdmin deve ser >= 0.");
        }
    }

    public class FgtsRequestValidator : AbstractValidator<FgtsRequest>
    {
        public FgtsRequestValidator()
        {
            RuleFor(x => x.SaldoDevedor).GreaterThanOrEqualTo(0).WithMessage("SaldoDevedor deve ser >= 0.");
            RuleFor(x => x.SaldoFgts).GreaterThanOrEqualTo(0).WithMessage("SaldoFgts deve ser >= 0.");
            RuleFor(x => x.ParcelaAtual).GreaterThanOrEqualTo(0).WithMessage("ParcelaAtual deve ser >= 0.");
            RuleFor(x => x.PrazoRestante).GreaterThan(0).WithMessage("PrazoRestante deve ser > 0.");
        }
    }

    public class ComprometimentoRequestValidator : AbstractValidator<ComprometimentoRequest>
    {
        public ComprometimentoRequestValidator()
        {
            RuleFor(x => x.RendaBrutaFamiliar).GreaterThan(0).WithMessage("RendaBrutaFamiliar deve ser > 0.");
            RuleFor(x => x.ParcelaCalculada).GreaterThanOrEqualTo(0).WithMessage("ParcelaCalculada deve ser >= 0.");
        }
    }

    // Usuario Validators
    public class UpdateUsuarioRequestValidator : AbstractValidator<UpdateUsuarioRequest>
    {
        public UpdateUsuarioRequestValidator()
        {
            RuleFor(x => x.Name)
                .MaximumLength(100).WithMessage("O nome deve ter no máximo 100 caracteres.")
                .When(x => x.Name != null);
            When(x => !string.IsNullOrWhiteSpace(x.DataNascimento), () =>
            {
                RuleFor(x => x.DataNascimento)
                    .Must(d => BirthDateValidationHelper.TryParseBirthDate(d, out _)).WithMessage("Formato de data de nascimento inválido.")
                    .Must(BirthDateValidationHelper.BePastDate).WithMessage("A data de nascimento não pode ser no futuro.")
                    .Must(BirthDateValidationHelper.BeAtLeast18).WithMessage("Você precisa ter pelo menos 18 anos para se cadastrar.")
                    .Must(BirthDateValidationHelper.BeUnder120).WithMessage("Insira uma data de nascimento válida.");
            });
        }
    }
}
