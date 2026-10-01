using System.Security.Claims;

namespace Negosyo.Service.Abstract;

public interface ITransactionService
{
    Task<PageViewModel<EntryViewModel>> GetPageAsync(int page, int pageSize, ClaimsPrincipal principal);
    Task<SubmissionViewModel> RecordAsync(TransactionViewModel request, string key, ClaimsPrincipal principal);
    Task VoidAsync(int id, VoidViewModel request, ClaimsPrincipal principal);
    Task UpdateNotesAsync(int id, NotesViewModel request, ClaimsPrincipal principal);
}
