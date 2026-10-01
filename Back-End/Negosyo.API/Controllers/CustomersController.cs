using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.RateLimiting;
namespace Negosyo.API.Controllers;

[ApiController]
[Route("api/customers")]
[Authorize]
public class CustomersController : ControllerBase
{
    private readonly ICustomerService _service;

    public CustomersController(
        ICustomerService service)
    {
        _service = service;
    }

    [HttpGet]
    public async Task<ActionResult<PageViewModel<CustomerDetailsViewModel>>> GetPage(
        int page = 1, int pageSize = 10, string? keyword = null, string status = "All")
    {
        return Ok(await _service.GetPageAsync(page, pageSize, keyword, status, User));
    }

    [HttpGet("{id:int}/debts")]
    public async Task<ActionResult<PageViewModel<DebtBalanceViewModel>>> Debts(int id,
        int page = 1, int pageSize = 10, string status = "All", string? date = null, int? debtId = null)
    {
        return Ok(await _service.GetDebtPageAsync(id, page, pageSize, status, date, debtId, User));
    }

    [HttpPost]
    public async Task<ActionResult<CustomerCreatedViewModel>> Create(CustomerViewModel request)
    {
        var response = await _service.CreateAsync(request, User);
        return Ok(response);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, CustomerViewModel request)
    {
        await _service.UpdateAsync(id, request, User);
        return Ok();
    }
}
