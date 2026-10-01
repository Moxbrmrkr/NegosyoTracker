using System.Security.Claims;

namespace Negosyo.Service.Abstract;

public interface ITransactionService
{
    Task<PageViewModel<EntryViewModel>> GetPageAsync(TransactionFilterViewModel filter, ClaimsPrincipal principal);
    Task<EntryViewModel> GetDetailsAsync(int id, ClaimsPrincipal principal);
    Task<SubmissionViewModel> RecordAsync(TransactionViewModel request, string key, ClaimsPrincipal principal);
    Task VoidAsync(int id, VoidViewModel request, ClaimsPrincipal principal);
    Task UpdateNotesAsync(int id, NotesViewModel request, ClaimsPrincipal principal);
}
