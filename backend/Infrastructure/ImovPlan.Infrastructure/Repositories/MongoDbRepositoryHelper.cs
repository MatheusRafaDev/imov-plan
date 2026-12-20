using System.Collections.Generic;
using System.Threading.Tasks;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MongoDB.Driver;
using Microsoft.Extensions.Logging;
using ImovPlan.Infrastructure.Configurations;

namespace ImovPlan.Infrastructure.Repositories
{
    internal static class MongoDbRepositoryHelper
    {
        public static async Task<List<T>> FindByPlanejamentoIdAsync<T>(
            IMongoClient mongoClient,
            MongoDbSettings mongoSettings,
            ILogger logger,
            string collectionName,
            string planejamentoId)
        {
            var collection = mongoClient
                .GetDatabase(mongoSettings.DatabaseName)
                .GetCollection<BsonDocument>(collectionName);
            var documentos = await collection.Find(CreatePlanejamentoIdFilter(planejamentoId)).ToListAsync();
            var resultados = new List<T>(documentos.Count);
            foreach (var documento in documentos)
                resultados.Add(DeserializeDocument<T>(documento, logger, collectionName));

            return resultados;
        }

        public static async Task<T?> FindByIdAsync<T>(
            IMongoClient mongoClient,
            MongoDbSettings mongoSettings,
            ILogger logger,
            string collectionName,
            string id)
        {
            var collection = mongoClient
                .GetDatabase(mongoSettings.DatabaseName)
                .GetCollection<BsonDocument>(collectionName);
            var documento = await collection.Find(Builders<BsonDocument>.Filter.Eq("_id", ObjectId.Parse(id))).FirstOrDefaultAsync();
            return documento == null ? default : DeserializeDocument<T>(documento, logger, collectionName);
        }

        private static T DeserializeDocument<T>(BsonDocument documento, ILogger logger, string collectionName)
        {
            try
            {
                return BsonSerializer.Deserialize<T>(documento);
            }
            catch (Exception ex)
            {
                var documentId = documento.TryGetValue("_id", out var id) ? id.ToString() : "<sem _id>";
                logger.LogError(ex,
                    "Falha ao desserializar documento MongoDB. Colecao: {CollectionName}; DocumentoId: {DocumentId}; Mensagem: {ExceptionMessage}",
                    collectionName, documentId, ex.Message);
                throw new InvalidOperationException(
                    $"Falha ao desserializar documento '{documentId}' da colecao '{collectionName}': {ex.Message}", ex);
            }
        }

        public static async Task DeleteByPlanejamentoIdAsync(
            IMongoClient mongoClient,
            MongoDbSettings mongoSettings,
            string collectionName,
            string planejamentoId,
            FilterDefinition<BsonDocument>? additionalFilter = null)
        {
            var collection = mongoClient
                .GetDatabase(mongoSettings.DatabaseName)
                .GetCollection<BsonDocument>(collectionName);
            var filter = additionalFilter == null
                ? CreatePlanejamentoIdFilter(planejamentoId)
                : Builders<BsonDocument>.Filter.And(
                    CreatePlanejamentoIdFilter(planejamentoId),
                    additionalFilter);

            await collection.DeleteManyAsync(filter);
        }

        public static FilterDefinition<BsonDocument> CreatePlanejamentoIdFilter(string planejamentoId)
        {
            var objectId = ObjectId.Parse(planejamentoId);
            return Builders<BsonDocument>.Filter.Or(
                Builders<BsonDocument>.Filter.Eq("planejamentoId", objectId),
                Builders<BsonDocument>.Filter.Eq("planejamentoId", planejamentoId));
        }
    }
}
