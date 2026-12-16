using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ImovPlan.API.Services;
using ImovPlan.Domain.Interfaces;

namespace ImovPlan.API.Controllers
{
    [ApiController]
    [Route("api/admin")]
    [Authorize(Roles = "Admin")]
    public class AdminController : ControllerBase
    {
        private readonly IAuditEventRepository _auditEventRepository;
        private readonly OperationalMetrics _metrics;

        public AdminController(IAuditEventRepository auditEventRepository, OperationalMetrics metrics)
        {
            _auditEventRepository = auditEventRepository;
            _metrics = metrics;
        }

        [HttpGet("operations")]
        public async Task<IActionResult> GetOperations([FromQuery] int limit = 100)
        {
            var events = await _auditEventRepository.GetRecentAsync(limit);
            return Ok(new
            {
                metrics = new
                {
                    requests = _metrics.Requests,
                    errors = _metrics.Errors,
                    statusCounts = _metrics.StatusCounts.ToDictionary(pair => pair.Key.ToString(), pair => pair.Value)
                },
                auditEvents = events
            });
        }

        [HttpGet("audit")]
        public async Task<IActionResult> GetAudit([FromQuery] string? userId = null, [FromQuery] int limit = 100)
        {
            var events = string.IsNullOrWhiteSpace(userId)
                ? await _auditEventRepository.GetRecentAsync(limit)
                : await _auditEventRepository.GetByUserAsync(userId, limit);

            return Ok(events);
        }
    }
}
