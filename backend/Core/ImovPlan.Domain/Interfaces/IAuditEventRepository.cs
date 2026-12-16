using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ImovPlan.Domain.Entities;

namespace ImovPlan.Domain.Interfaces
{
    public interface IAuditEventRepository
    {
        Task AddAsync(AuditEvent auditEvent);
        Task<IReadOnlyList<AuditEvent>> GetRecentAsync(int limit = 100);
        Task<IReadOnlyList<AuditEvent>> GetByUserAsync(string userId, int limit = 100);
    }
}
