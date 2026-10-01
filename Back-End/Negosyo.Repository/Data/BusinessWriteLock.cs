using Microsoft.EntityFrameworkCore;
namespace Negosyo.Repository.Data;

public static class BusinessWriteLock
{
    // Lock the business row before reading balances to serialize competing writes.
    public static async Task AcquireAsync(AppDb db, int businessId)
    {
        await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE tb_businesses SET Name=Name WHERE Id={businessId}");
    }
}
