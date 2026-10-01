using System.Data;
using Microsoft.EntityFrameworkCore.Storage;

namespace Negosyo.Repository.Abstract;

public interface IUnitOfWork
{
    Task<int> SaveChangesAsync();
    Task<IDbContextTransaction> BeginTransactionAsync(IsolationLevel isolation = IsolationLevel.Unspecified);
    Task<IDbContextTransaction> BeginReadTransactionAsync();
    Task LockBusinessAsync(int businessId);
    Task<bool> CanConnectAsync();
}
