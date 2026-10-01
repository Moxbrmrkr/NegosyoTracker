using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
namespace Negosyo.API.Controllers;

[ApiController]
[Route("api")]
[Authorize]
public class ReportsController : ControllerBase
{
    private readonly IReportService _service;

    public ReportsController(
        IReportService service)
    {
        _service = service;
    }

    [HttpGet("reports")]
    public async Task<ActionResult<ReportViewModel>> Report(string from, string to)
    {
        var response = await _service.GetAsync(from, to, User);
        return Ok(response);
    }

    [HttpGet("export")]
    public async Task<IActionResult> Export(string from, string to)
    {
        var content = await _service.ExportAsync(from, to, User);
        return File(content, "text/csv", "negosyo-transactions.csv");
    }
}
