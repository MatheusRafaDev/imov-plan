using System;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace ImovPlan.Domain.Entities
{
    [BsonIgnoreExtraElements]
    public class AuditEvent
    {
        [BsonId]
        [BsonRepresentation(BsonType.ObjectId)]
        public string Id { get; set; } = ObjectId.GenerateNewId().ToString();

        [BsonElement("timestamp")]
        public DateTime Timestamp { get; set; } = DateTime.UtcNow;

        [BsonElement("eventType")]
        public string EventType { get; set; } = string.Empty;

        [BsonElement("userId")]
        public string? UserId { get; set; }

        [BsonElement("emailHash")]
        public string? EmailHash { get; set; }

        [BsonElement("ipAddress")]
        public string? IpAddress { get; set; }

        [BsonElement("userAgent")]
        public string? UserAgent { get; set; }

        [BsonElement("success")]
        public bool Success { get; set; }

        [BsonElement("details")]
        public string Details { get; set; } = string.Empty;

        [BsonElement("correlationId")]
        public string CorrelationId { get; set; } = string.Empty;
    }
}
