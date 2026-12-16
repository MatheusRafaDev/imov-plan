using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;

namespace ImovPlan.Application.Tests;

public class ApiIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public ApiIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory.WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Development");
            builder.ConfigureAppConfiguration((_, configuration) =>
            {
                configuration.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["JWT_SECRET"] = "integration-test-secret-at-least-32-bytes-long",
                    ["JWT:Issuer"] = "ImovPlanIntegrationTests",
                    ["JWT:Audience"] = "ImovPlanIntegrationTests",
                    ["MONGO_CONNECTION_STRING"] = "mongodb://127.0.0.1:27017",
                    ["MONGO_DATABASE_NAME"] = "ImovPlanIntegrationTests"
                });
            });
        });
    }

    [Fact]
    public async Task UsuarioEndpointRejectsUnauthenticatedRequest()
    {
        using var client = _factory.CreateClient();
        var response = await client.GetAsync("/api/usuario/507f1f77bcf86cd799439011");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task AdminEndpointRejectsUnauthenticatedRequest()
    {
        using var client = _factory.CreateClient();
        var response = await client.GetAsync("/api/admin/operations");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task MetricsEndpointIsAvailable()
    {
        using var client = _factory.CreateClient();
        var response = await client.GetAsync("/metrics");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("imovplan_http_requests_total", body);
    }
}
