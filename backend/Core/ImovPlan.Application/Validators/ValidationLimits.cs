using System.Globalization;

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
}
