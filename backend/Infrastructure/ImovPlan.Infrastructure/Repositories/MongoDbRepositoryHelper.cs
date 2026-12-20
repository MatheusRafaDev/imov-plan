using System.Collections.Generic;
using System.Threading.Tasks;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MongoDB.Driver;
using ImovPlan.Infrastructure.Configurations;

namespace ImovPlan.Infrastructure.Repositories
{
    internal static class MongoDbRepositoryHelper
    {
        public static async Task<List<T>> FindByPlanejamentoIdAsync<T>(
            IMongoClient mongoClient,
            MongoDbSettings mongoSettings,
            string collectionName,
            string planejamentoId)
        {
            var collection = mongoClient
                .GetDatabase(mongoSettings.DatabaseName)
                .GetCollection<BsonDocument>(collectionName);
            var documentos = await collection.Find(CreatePlanejamentoIdFilter(planejamentoId)).ToListAsync();
            return documentos.ConvertAll(documento => BsonSerializer.Deserialize<T>(documento));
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
