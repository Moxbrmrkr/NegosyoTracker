namespace Negosyo.Repository.Abstract;

public interface IReminderRepository
{
    Task<List<DueReminderViewModel>> GetCandidatesAsync(DateOnly today, int limit);
    Task<(int Id, DueReminderViewModel Reminder)?> TryClaimAsync(DueReminderViewModel candidate, DateOnly today);
    Task CompleteAsync(int id, bool accepted);
}
