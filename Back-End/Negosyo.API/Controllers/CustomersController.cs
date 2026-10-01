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
