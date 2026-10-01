
namespace Negosyo.Repository.Abstract;

public interface ITransactionRepository
{
    Task<List<Entry>> GetLedgerEntriesAsync(int businessId);
    Task<List<Allocation>> GetLedgerAllocationsAsync(int businessId);
    Task<List<EntryViewModel>> GetEntriesAsync(int businessId);
    Task<PageViewModel<EntryViewModel>> GetPageAsync(int businessId, TransactionFilterViewModel filter);
    Task<List<EntryViewModel>> GetRecentAsync(int businessId);
    Task<EntryViewModel?> GetDetailsAsync(int businessId, int id);
    Task<List<AllocationViewModel>> GetAllocationsAsync(int businessId);
    Task<Entry?> FindForUpdateAsync(int businessId, int entryId);
    Task<Submission?> FindSubmissionAsync(int businessId, string key);
    Task<List<Entry>> GetSaleDebtsAsync(int businessId, int saleId);
    Task<List<Entry>> GetSaleEntriesAsync(int businessId, int saleId);
    Task<bool> HasActiveCollectionsAsync(int businessId, List<int> debtIds);
    void AddEntry(Entry entry);
    void AddAllocation(Allocation allocation);
    void AddSubmission(Submission submission);
}
