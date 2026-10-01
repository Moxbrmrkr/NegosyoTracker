using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.RateLimiting;
namespace Negosyo.API.Controllers;

[ApiController]
[Route("api")]
[Authorize]
public class BusinessController : ControllerBase
{
    private readonly IBusinessService _service;

    public BusinessController(
        IBusinessService service)
    {
        _service = service;
    }

    [HttpGet("overview")]
    public async Task<ActionResult<BusinessOverviewViewModel>> Overview()
    {
        return Ok(await _service.GetOverviewAsync(User));
    }

    [HttpGet("audits")]
    public async Task<ActionResult<PageViewModel<AuditViewModel>>> Audits(int page = 1, int pageSize = 10)
    {
        return Ok(await _service.GetAuditPageAsync(page, pageSize, User));
    }

    [HttpGet("state")]
    public async Task<ActionResult<BusinessStateViewModel>> State()
    {
        var response = await _service.GetStateAsync(User);
        return Ok(response);
    }

    [HttpPut("business")]
    public async Task<IActionResult> Update(BusinessViewModel request)
    {
        await _service.UpdateAsync(request, User);
        return Ok();
    }
}
