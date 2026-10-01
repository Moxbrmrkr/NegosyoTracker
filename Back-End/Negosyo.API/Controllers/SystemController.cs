using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Mvc;

namespace Negosyo.API.Controllers;

[ApiController]
[Route("api")]
public class SystemController : ControllerBase
{
    private readonly ISystemService _systemService;
    private readonly IAntiforgery _antiforgery;

    public SystemController(ISystemService systemService, IAntiforgery antiforgery)
    {
        _systemService = systemService;
        _antiforgery = antiforgery;
    }

    [HttpGet("csrf")]
    public ActionResult<CsrfViewModel> Csrf()
    {
        var tokens = _antiforgery.GetAndStoreTokens(HttpContext);
        var response = new CsrfViewModel
        {
            Token = tokens.RequestToken
        };

        return Ok(response);
    }

    [HttpGet("health")]
    public async Task<ActionResult<HealthViewModel>> Health()
    {
        var isHealthy = await _systemService.IsHealthyAsync();
        if (!isHealthy)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable);
        }

        var response = new HealthViewModel
        {
            Status = "healthy",
            Application = "NegosyoTracker"
        };

        return Ok(response);
    }
}
