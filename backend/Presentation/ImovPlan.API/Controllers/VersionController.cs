using Microsoft.AspNetCore.Mvc;

namespace ImovPlan.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class VersionController : ControllerBase
    {
        [HttpGet]
        public IActionResult GetVersion()
        {
            var commitHash = "Unknown";
            if (System.IO.File.Exists("version.txt"))
            {
                commitHash = System.IO.File.ReadAllText("version.txt").Trim();
            }

            return Ok(new
            {
                Commit = commitHash,
                Status = "ok",
                LastDeployLog = "Indisponível publicamente."
            });
        }
    }
}
