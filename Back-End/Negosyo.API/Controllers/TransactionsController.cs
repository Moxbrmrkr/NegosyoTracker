using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.RateLimiting;
namespace Negosyo.API.Controllers;

[ApiController]
[Route("api/transactions")]
[Authorize]
public class TransactionsController : ControllerBase
{
    private readonly ITransactionService _service;

    public TransactionsController(
        ITransactionService service)
    {
        _service = service;
    }

    [HttpPost]
    public async Task<ActionResult<SubmissionViewModel>> Create(TransactionViewModel request)
    {
        var response = await _service.RecordAsync(request, Request.Headers["Idempotency-Key"].ToString(), User);
        return Ok(response);
    }

    [HttpPost("{id:int}/void")]
    public async Task<IActionResult> Void(int id, VoidViewModel request)
    {
        await _service.VoidAsync(id, request, User);
        return Ok();
    }

    [HttpPut("{id:int}/notes")]
    public async Task<IActionResult> Notes(int id, NotesViewModel request)
    {
        await _service.UpdateNotesAsync(id, request, User);
        return Ok();
    }
}
