using ImovPlan.Domain.Entities;
using ImovPlan.Infrastructure.Data;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using Microsoft.EntityFrameworkCore;

namespace ImovPlan.Application.Tests;

public class ParticipanteBsonCompatibilityTests
{
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void Deserialize_PlanejamentoIdAsStringOrObjectId_AndMissingPatrimonioInicial_Succeeds(bool planejamentoIdAsString)
    {
        var planejamentoId = ObjectId.GenerateNewId();
        var document = CreateBaseDocument(planejamentoIdAsString ? planejamentoId.ToString() : planejamentoId);

        var participante = BsonSerializer.Deserialize<Participante>(document);

        Assert.Equal(planejamentoId.ToString(), participante.PlanejamentoId);
        Assert.Null(participante.PatrimonioInicial);
        Assert.Null(participante.MetaIndividual);
    }

    [Fact]
    public void MetaIndividual_IsOptionalInEfModel()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
            .Options;

        using var context = new AppDbContext(options);
        var property = context.Model
            .FindEntityType(typeof(Participante))!
            .FindProperty(nameof(Participante.MetaIndividual))!;

        Assert.True(property.IsNullable);
    }

    [Fact]
    public void Deserialize_NumericValuesAsInt32AndDouble_Succeeds()
    {
        var document = CreateBaseDocument(ObjectId.GenerateNewId());
        document["rendaMensal"] = 1000;
        document["rendaComplementar"] = 12.5d;
        document["gastosMensais"] = 300;
        document["sobraMensal"] = 712.5d;
        document["aporteMensal"] = 700;

        var participante = BsonSerializer.Deserialize<Participante>(document);

        Assert.Equal(1000m, participante.RendaMensal);
        Assert.Equal(12.5m, participante.RendaComplementar);
        Assert.Equal(712.5m, participante.SobraMensal);
    }

    [Fact]
    public void Deserialize_NonObjectIdPlanejamentoIdString_Succeeds()
    {
        var document = CreateBaseDocument("id-legado-nao-objectid");

        var participante = BsonSerializer.Deserialize<Participante>(document);

        Assert.Equal("id-legado-nao-objectid", participante.PlanejamentoId);
    }

    [Fact]
    public void Deserialize_UnexpectedFonte_ThrowsFormatException()
    {
        var document = CreateBaseDocument(ObjectId.GenerateNewId());
        document["patrimonioInicial"] = new BsonDocument
        {
            ["valor"] = new Decimal128(100m),
            ["fonte"] = "FonteLegadaInvalida",
            ["registradoEm"] = DateTime.UtcNow
        };

        Assert.Throws<FormatException>(() => BsonSerializer.Deserialize<Participante>(document));
    }

    private static BsonDocument CreateBaseDocument(BsonValue planejamentoId) => new()
    {
        ["_id"] = ObjectId.GenerateNewId(),
        ["planejamentoId"] = planejamentoId,
        ["nome"] = "Participante legado",
        ["rendaMensal"] = new Decimal128(1000m),
        ["rendaComplementar"] = new Decimal128(0m),
        ["gastosMensais"] = new Decimal128(300m),
        ["sobraMensal"] = new Decimal128(700m),
        ["aporteMensal"] = new Decimal128(700m),
        ["usarGastosDetalhados"] = false,
        ["createdAt"] = DateTime.UtcNow
    };
}
