using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using ImovPlan.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ImovPlan.Infrastructure.Repositories
{
    public class AuditEventRepository : IAuditEventRepository
    {
        private readonly AppDbContext _context;

        public AuditEventRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task AddAsync(AuditEvent auditEvent)
        {
            _context.AuditEvents.Add(auditEvent);
            await _context.SaveChangesAsync();
        }

        public async Task<IReadOnlyList<AuditEvent>> GetRecentAsync(int limit = 100)
        {
            limit = Math.Clamp(limit, 1, 500);
            return await _context.AuditEvents
                .AsNoTracking()
                .OrderByDescending(a => a.Timestamp)
                .Take(limit)
                .ToListAsync();
        }

        public async Task<IReadOnlyList<AuditEvent>> GetByUserAsync(string userId, int limit = 100)
        {
            limit = Math.Clamp(limit, 1, 500);
            return await _context.AuditEvents
                .AsNoTracking()
                .Where(a => a.UserId == userId)
                .OrderByDescending(a => a.Timestamp)
                .Take(limit)
                .ToListAsync();
        }
    }
}
