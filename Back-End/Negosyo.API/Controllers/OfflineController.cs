using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
namespace Negosyo.API.Controllers;
[ApiController, Authorize, Route("api/offline")]
public class OfflineController(OfflineService service) : ControllerBase
{
    [HttpGet("snapshot")]
    public async Task<IActionResult> Snapshot() => Ok(await service.SnapshotAsync(User));
    [HttpPost("sync")]
    public async Task<IActionResult> Sync(OfflineCommand command) => Ok(await service.ApplyAsync(command, User));
}
