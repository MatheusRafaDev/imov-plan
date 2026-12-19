// Program.cs — Responsabilidade de restart delegada ao orquestrador (Docker, systemd, etc.)
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.Text;
using Microsoft.AspNetCore.RateLimiting;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;
using MongoDB.Driver;
using ImovPlan.Infrastructure.Data;
using ImovPlan.Infrastructure.Configurations;
using ImovPlan.Infrastructure.Repositories;
using ImovPlan.Domain.Interfaces;
using ImovPlan.Application.Services;
using ImovPlan.Application.Services.Interfaces;
using ImovPlan.API.Services;
using FluentValidation;
using ImovPlan.API.Filters;

var builder = WebApplication.CreateBuilder(args);

// Aviso de logging padrao
builder.Logging.AddConsole();

// Load .env file from the backend root (try multiple paths)
try
{
    // When running from API project dir: ../../.env = backend/.env
    // When running from solution dir: backend/.env
    var envPaths = new[]
    {
        Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..", ".env"),
        "../../.env",
        "../.env",
        "backend/.env",
        ".env"
    };
    foreach (var path in envPaths)
    {
        if (File.Exists(path))
        {
            DotNetEnv.Env.Load(path);
            break;
        }
    }
}
catch { /* .env not found, continue with appsettings */ }
builder.Configuration.AddEnvironmentVariables();

var envPort = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrWhiteSpace(envPort) && string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ASPNETCORE_URLS")))
{
    builder.WebHost.UseUrls($"http://+:{envPort}");
}

// Add services to the container.
builder.Services.AddMemoryCache();
builder.Services.AddSingleton<OperationalMetrics>();
builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
});

builder.Services.AddControllers(options => 
{
    options.Filters.Add<ValidationFilterAttribute>();
}).AddJsonOptions(options =>
{
    options.JsonSerializerOptions.DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull;
});

builder.Services.AddValidatorsFromAssemblyContaining<ImovPlan.Application.Validators.AporteExtraDtoValidator>();
builder.Services.AddValidatorsFromAssemblyContaining<ImovPlan.API.Validators.RegisterRequestValidator>();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

// Configure CORS — origins from configuration (appsettings.json / env)
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>();
var corsEnvStr = builder.Configuration["CORS_ALLOWED_ORIGINS"];
if (!string.IsNullOrEmpty(corsEnvStr))
{
    allowedOrigins = corsEnvStr.Split(',', StringSplitOptions.RemoveEmptyEntries).Select(o => o.Trim()).ToArray();
}
allowedOrigins ??= new[] { "http://localhost:3000" };

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.ForwardLimit = 1;

    var trustedProxiesEnv = builder.Configuration["TRUSTED_PROXIES"];
    if (!string.IsNullOrWhiteSpace(trustedProxiesEnv))
    {
        foreach (var entry in trustedProxiesEnv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            if (System.Net.IPAddress.TryParse(entry, out var ip))
            {
                o.KnownProxies.Add(ip);
            }
            else if (entry.Contains('/'))
            {
                var parts = entry.Split('/');
                if (parts.Length == 2 && System.Net.IPAddress.TryParse(parts[0], out var prefix) && int.TryParse(parts[1], out var prefixLen))
                {
                    o.KnownNetworks.Add(new Microsoft.AspNetCore.HttpOverrides.IPNetwork(prefix, prefixLen));
                }
            }
        }
    }
    else if (string.Equals(builder.Configuration["TRUST_PROXY_HEADERS"], "true", StringComparison.OrdinalIgnoreCase))
    {
        o.KnownNetworks.Clear();
        o.KnownProxies.Clear();
    }
});

builder.Services.AddRateLimiter(options =>
{
    options.AddPolicy("auth", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
        
    options.AddPolicy("google-auth", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
        
    options.AddPolicy("ia", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
        
    options.AddPolicy("geocode", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 1, Window = TimeSpan.FromSeconds(1), QueueLimit = 0 }));
        
    options.RejectionStatusCode = 429;
});

builder.Services.AddHttpClient("Nominatim", client =>
{
    client.DefaultRequestHeaders.Add("User-Agent", "CasalPlanner/1.0 (Contact: matheusrafadev@github)");
    client.Timeout = TimeSpan.FromSeconds(10);
});

// Configure JWT Authentication
var jwtKey = builder.Configuration["JWT_SECRET"] ?? builder.Configuration["JWT:Key"];
if (string.IsNullOrEmpty(jwtKey))
{
    throw new InvalidOperationException("JWT_SECRET (or JWT:Key) configuration is required. Set it in environment variables or appsettings.json.");
}
var jwtKeyBytes = Encoding.UTF8.GetBytes(jwtKey);
if (jwtKeyBytes.Length < 32)
{
    throw new InvalidOperationException("JWT_SECRET must be at least 32 bytes long when using HS256. Update the key in environment variables or appsettings.");
}
// Placeholders distintos (copiados de .env.example / docs) são rejeitados por substring.
// Palavras genéricas como "secret" só são rejeitadas por igualdade exata, para não bloquear
// chaves válidas que apenas contêm a palavra (ex.: "ci-only-secret-...").
var placeholderJwtFragments = new[] { "SUBSTITUA_POR_UMA_CHAVE_FORTE", "CHANGE_ME", "COLE_SUA_CHAVE", "YOUR_SECRET_HERE" };
var weakJwtExactValues = new[] { "chave_secreta", "secret", "development-only-secret", "changeme", "password" };
var trimmedJwtKey = jwtKey.Trim();
var isPlaceholderJwt = placeholderJwtFragments.Any(value => trimmedJwtKey.Contains(value, StringComparison.OrdinalIgnoreCase))
    || weakJwtExactValues.Any(value => string.Equals(trimmedJwtKey, value, StringComparison.OrdinalIgnoreCase))
    || trimmedJwtKey.Distinct().Count() < 8;
if (isPlaceholderJwt)
{
    throw new InvalidOperationException("JWT_SECRET is using a known placeholder or weak value. Configure a random secret.");
}
if (builder.Environment.IsProduction())
{
    var cookieSecure = builder.Configuration.GetValue<bool?>("Auth:CookieSecure");
    if (cookieSecure == false)
    {
        throw new InvalidOperationException("Auth:CookieSecure cannot be false in production.");
    }
}
var jwtIssuer = builder.Configuration["JWT_ISSUER"] ?? builder.Configuration["JWT:Issuer"] ?? "ImovPlanAPI";
var jwtAudience = builder.Configuration["JWT_AUDIENCE"] ?? builder.Configuration["JWT:Audience"] ?? "ImovPlanClient";

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = jwtIssuer,
        ValidAudience = jwtAudience,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
        ClockSkew = TimeSpan.Zero
    };
    options.Events = new JwtBearerEvents
    {
        OnMessageReceived = context =>
        {
            if (context.Request.Cookies.ContainsKey("token"))
            {
                context.Token = context.Request.Cookies["token"];
            }
            return Task.CompletedTask;
        }
    };
});

// Configure MongoDB
var mongoSettings = new MongoDbSettings();
builder.Configuration.GetSection("MongoDbSettings").Bind(mongoSettings);

if (!string.IsNullOrEmpty(builder.Configuration["MONGO_CONNECTION_STRING"]))
    mongoSettings.ConnectionString = builder.Configuration["MONGO_CONNECTION_STRING"]!;
if (!string.IsNullOrEmpty(builder.Configuration["MONGO_DATABASE_NAME"]))
    mongoSettings.DatabaseName = builder.Configuration["MONGO_DATABASE_NAME"]!;

// Configure MongoDB Conventions (ignore extra elements across all collections to prevent deserialization crashes)
var conventionPack = new MongoDB.Bson.Serialization.Conventions.ConventionPack
{
    new MongoDB.Bson.Serialization.Conventions.IgnoreExtraElementsConvention(true)
};
MongoDB.Bson.Serialization.Conventions.ConventionRegistry.Register(
    "ImovPlanConventions",
    conventionPack,
    t => true
);

builder.Services.AddSingleton(mongoSettings);

var mongoClient = new MongoClient(mongoSettings.ConnectionString);
builder.Services.AddSingleton<IMongoClient>(mongoClient);
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseMongoDB(mongoClient, mongoSettings.DatabaseName!));

// Configurar índice TTL para cache de pontos de interesse (15 dias)
var mongoDatabase = mongoClient.GetDatabase(mongoSettings.DatabaseName);
var cacheCollection = mongoDatabase.GetCollection<MongoDB.Bson.BsonDocument>("pontosInteresseCache");
var indexKeysDefinition = Builders<MongoDB.Bson.BsonDocument>.IndexKeys.Ascending("createdAt");
var indexOptions = new CreateIndexOptions { ExpireAfter = TimeSpan.FromDays(15) };
var indexModel = new CreateIndexModel<MongoDB.Bson.BsonDocument>(indexKeysDefinition, indexOptions);
try
{
    cacheCollection.Indexes.CreateOne(indexModel);
}
catch (Exception ex)
{
    Console.WriteLine($"Aviso: Falha ao criar índice TTL de cache: {ex.Message}");
}

builder.Services.AddHealthChecks()
    .AddAsyncCheck("mongodb", async () =>
    {
        try
        {
            using var timeoutCts = new CancellationTokenSource(TimeSpan.FromSeconds(3));
            await mongoClient.ListDatabaseNamesAsync(timeoutCts.Token);
            return Microsoft.Extensions.Diagnostics.HealthChecks.HealthCheckResult.Healthy();
        }
        catch (Exception ex)
        {
            return Microsoft.Extensions.Diagnostics.HealthChecks.HealthCheckResult.Unhealthy("MongoDB falhou", ex);
        }
    });

// Register Repositories
builder.Services.AddScoped<IParticipanteRepository, ParticipanteRepository>();
builder.Services.AddScoped<IPlanejamentoRepository, PlanejamentoRepository>();
builder.Services.AddScoped<IUsuarioRepository, UsuarioRepository>();
builder.Services.AddScoped<IHistoricoAporteRepository, HistoricoAporteRepository>();
builder.Services.AddScoped<IAporteExtraRepository, AporteExtraRepository>();
builder.Services.AddScoped<IGastoDetalhadoRepository, GastoDetalhadoRepository>();
builder.Services.AddScoped<IHistoricoSimulacaoRepository, HistoricoSimulacaoRepository>();
builder.Services.AddScoped<IParametrosFinanceirosRepository, ParametrosFinanceirosRepository>();
builder.Services.AddScoped<IAuditEventRepository, AuditEventRepository>();

// Register Services
builder.Services.AddScoped<ICalculoFinanceiroService, CalculoFinanceiroService>();
builder.Services.AddScoped<ISimulacaoService, SimulacaoService>();
builder.Services.AddScoped<IFinanciamentoService, FinanciamentoService>();
builder.Services.AddScoped<IPlanoService, PlanejamentoService>();
builder.Services.AddScoped<ITokenService, JwtTokenService>();
builder.Services.AddHttpClient<IEmailService, ImovPlan.Infrastructure.Services.BrevoEmailService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(15);
});
builder.Services.AddHttpClient<IAiConsultingService, ImovPlan.Infrastructure.Services.GroqAiService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(60);
});
builder.Services.AddHttpClient<ImovPlan.Application.Services.Interfaces.IPontoInteresseProvider, ImovPlan.Infrastructure.Services.OverpassPontoInteresseService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(30);
});
builder.Services.AddScoped<IPontoInteresseService, ImovPlan.Infrastructure.Services.AggregatedPontoInteresseService>();
builder.Services.AddHttpClient<IFinancialRatesProvider, ImovPlan.Infrastructure.Services.BrasilApiFinancialProvider>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(10);
});
builder.Services.AddHttpClient<ILocationProvider, ImovPlan.Infrastructure.Services.BrasilApiLocationProvider>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(10);
});

// Background Services
builder.Services.AddHostedService<ImovPlan.API.Services.MongoDbIndexInitializer>();

var app = builder.Build();
var operationalMetrics = app.Services.GetRequiredService<OperationalMetrics>();

app.Use(async (context, next) =>
{
    await next();
    operationalMetrics.RecordRequest(context.Response.StatusCode);
});

// Global Exception Logging Middleware
app.Use(async (context, next) =>
{
    try
    {
        await next();
    }
    catch (Exception ex)
    {
        var logger = context.RequestServices.GetRequiredService<ILogger<Program>>();
        var traceId = context.TraceIdentifier;
        logger.LogError(ex, "Erro interno não tratado ao processar {Method} {Path}. TraceId: {TraceId}", context.Request.Method, context.Request.Path, traceId);

        if (!context.Response.HasStarted)
        {
            context.Response.StatusCode = 500;
            context.Response.ContentType = "application/json";
            await context.Response.WriteAsJsonAsync(new { message = "Erro interno no servidor ao processar a requisição.", traceId });
        }
    }
});

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
app.UseForwardedHeaders();
app.UseResponseCompression();
app.UseWhen(
    context => !context.Request.Path.StartsWithSegments("/health") && !context.Request.Path.StartsWithSegments("/api/health"),
    appBuilder => appBuilder.UseHttpsRedirection()
);
app.Use(async (context, next) =>
{
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    context.Response.Headers["X-Frame-Options"] = "DENY";
    context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    context.Response.Headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()";
    if (!context.Request.Host.Host.Contains("localhost"))
    {
        context.Response.Headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
    }
    await next();
});
app.UseCors("AllowFrontend");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapGet("/", () => Results.Ok(new
{
    service = "ImovPlan API",
    status = "ok"
}));
app.MapHealthChecks("/health");
app.MapHealthChecks("/api/health");
app.MapGet("/metrics", () =>
{
    var lines = new List<string>
    {
        "# HELP imovplan_http_requests_total Total HTTP requests.",
        "# TYPE imovplan_http_requests_total counter",
        $"imovplan_http_requests_total {operationalMetrics.Requests}",
        "# HELP imovplan_http_server_errors_total Total HTTP 5xx responses.",
        "# TYPE imovplan_http_server_errors_total counter",
        $"imovplan_http_server_errors_total {operationalMetrics.Errors}"
    };
    foreach (var status in operationalMetrics.StatusCounts.OrderBy(pair => pair.Key))
    {
        lines.Add($"imovplan_http_responses_total{{status=\"{status.Key}\"}} {status.Value}");
    }
    return Results.Text(string.Join('\n', lines) + "\n", "text/plain; version=0.0.4");
});

app.Run();

public partial class Program;
