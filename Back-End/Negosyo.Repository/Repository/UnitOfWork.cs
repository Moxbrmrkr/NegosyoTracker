using Microsoft.EntityFrameworkCore;
using System.Data;
using Microsoft.EntityFrameworkCore.Storage;

namespace Negosyo.Repository.Repository;

public class UnitOfWork : IUnitOfWork
{
    private readonly AppDb _dbContext;

    public UnitOfWork(AppDb dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<int> SaveChangesAsync()
    {
        return await _dbContext.SaveChangesAsync();
    }

    public async Task<IDbContextTransaction> BeginTransactionAsync(IsolationLevel isolation = IsolationLevel.Unspecified)
    {
        if (isolation == IsolationLevel.Unspecified)
        {
            return await _dbContext.Database.BeginTransactionAsync();
        }

        return await _dbContext.Database.BeginTransactionAsync(isolation);
    }

    public async Task<IDbContextTransaction> BeginReadTransactionAsync()
    {
        // MySQL consistent reads keep counts, pages and summaries on one committed snapshot.
        var isolation = _dbContext.Database.IsSqlite() ? IsolationLevel.Serializable : IsolationLevel.RepeatableRead;
        return await _dbContext.Database.BeginTransactionAsync(isolation);
    }

    public async Task LockBusinessAsync(int businessId)
    {
        await BusinessWriteLock.AcquireAsync(_dbContext, businessId);
    }

    public async Task<bool> CanConnectAsync()
    {
        return await _dbContext.Database.CanConnectAsync();
    }
}
