using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
namespace Negosyo.Service.Service;

public class TransactionService : ITransactionService
{
    private readonly ITransactionRepository _repository;
    private readonly ICustomerRepository _customers;
    private readonly IBusinessRepository _businesses;
    private readonly IAuditRepository _audits;
    private readonly IUnitOfWork _unitOfWork;
    private readonly UserManager<Owner> _users;

    public TransactionService(
        ITransactionRepository repository,
        ICustomerRepository customers,
        IBusinessRepository businesses,
        IAuditRepository audits,
        IUnitOfWork unitOfWork,
        UserManager<Owner> users)
    {
        _repository = repository;
        _customers = customers;
        _businesses = businesses;
        _audits = audits;
        _unitOfWork = unitOfWork;
        _users = users;
    }

    public async Task<PageViewModel<EntryViewModel>> GetPageAsync(int page, int pageSize, ClaimsPrincipal principal)
    {
        if (page < 1 || page > 10000 || pageSize < 1 || pageSize > 100)
            throw new RuleException("Page must be 1–10000 and page size must be 1–100.");
        var owner = await CurrentOwner.GetAsync(principal, _users);
        return await _repository.GetPageAsync(owner.BusinessId, page, pageSize);
    }

    public async Task<SubmissionViewModel> RecordAsync(TransactionViewModel request, string key, ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, _users);

        if (!Guid.TryParse(key, out _))
            throw new RuleException("A valid submission key is required.");
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(request))));
        using var tx = await _unitOfWork.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        await _unitOfWork.LockBusinessAsync(owner.BusinessId);
        var prior = await _repository.FindSubmissionAsync(owner.BusinessId, key);
        if (prior != null)
        {
            if (prior.Hash != hash)
                throw new RuleException("Submission key already used for another entry.", 409);
            return new SubmissionViewModel
            {
                Duplicate = true
            };
        }
        await TransactionRules.RecordAsync(_repository, _customers, _businesses, _audits, _unitOfWork, owner.BusinessId, owner.Id, request);
        _repository.AddSubmission(new Submission
        {
            BusinessId = owner.BusinessId,
            Key = key,
            Hash = hash
        });
        await _unitOfWork.SaveChangesAsync();
        await tx.CommitAsync();
        return new SubmissionViewModel
        {
            Duplicate = false
        };
    }

    public async Task VoidAsync(int id, VoidViewModel request, ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, _users);
        using var tx = await _unitOfWork.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        await _unitOfWork.LockBusinessAsync(owner.BusinessId);
        await TransactionRules.VoidAsync(_repository, _audits, owner.BusinessId, owner.Id, id, request.Reason);
        await _unitOfWork.SaveChangesAsync();
        await tx.CommitAsync();
    }

    public async Task UpdateNotesAsync(int id, NotesViewModel request, ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, _users);
        using var tx = await _unitOfWork.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        await _unitOfWork.LockBusinessAsync(owner.BusinessId);
        var entry = await _repository.FindForUpdateAsync(owner.BusinessId, id) ?? throw new RuleException("Transaction not found.", 404);
        var notes = Ledger.Text(request.Notes);
        var old = entry.Notes;
        entry.Notes = notes;
        _audits.Add(Ledger.Log(owner.BusinessId, owner.Id, "Edited transaction notes", id, "Previous: " + old + " | New: " + notes));
        await _unitOfWork.SaveChangesAsync();
        await tx.CommitAsync();
    }
}
