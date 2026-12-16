using System.Collections.Concurrent;
using System.Threading;

namespace ImovPlan.API.Services
{
    public sealed class OperationalMetrics
    {
        private long _requests;
        private long _errors;
        private readonly ConcurrentDictionary<int, long> _statusCounts = new();

        public void RecordRequest(int statusCode)
        {
            Interlocked.Increment(ref _requests);
            if (statusCode >= 500)
            {
                Interlocked.Increment(ref _errors);
            }
            _statusCounts.AddOrUpdate(statusCode, 1, (_, count) => count + 1);
        }

        public IReadOnlyDictionary<int, long> StatusCounts => _statusCounts;
        public long Requests => Interlocked.Read(ref _requests);
        public long Errors => Interlocked.Read(ref _errors);
    }
}
