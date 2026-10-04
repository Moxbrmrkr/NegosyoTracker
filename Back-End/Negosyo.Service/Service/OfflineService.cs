using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Negosyo.Repository.Data;
namespace Negosyo.Service.Service;

public class OfflineService(AppDb db, UserManager<Owner> users, IBusinessService business,
    ITransactionRepository entries, ICustomerRepository customers, IBalanceRepository balances,
    IBusinessRepository businesses, IAuditRepository audits, IUnitOfWork unit)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    public async Task<object> SnapshotAsync(ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, users);
        using var tx = await unit.BeginReadTransactionAsync();
        return new { OwnerId = owner.Id, BusinessId = owner.BusinessId, State = await business.GetStateAsync(principal) };
    }
    private static T Read<T>(JsonElement value)
    {
        try { return value.Deserialize<T>(Json) ?? throw new RuleException("Provide valid sync data."); }
        catch (Exception error) when (error is JsonException or InvalidOperationException)
        { throw new RuleException("Provide valid sync data."); }
    }
    public async Task<OfflineResult> ApplyAsync(OfflineCommand command, ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, users);
        if (command.BusinessId != owner.BusinessId) throw new RuleException("Sign in to the account that owns these pending changes.", 403);
        if (!Guid.TryParseExact(command.Key, "D", out _)) throw new RuleException("Provide a valid sync key.");
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(command, Json))));
        using var tx = await unit.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        await unit.LockBusinessAsync(owner.BusinessId);
        var previous = await db.Set<OfflineOperation>().SingleOrDefaultAsync(row => row.BusinessId == owner.BusinessId && row.Key == command.Key);
        if (previous != null)
        {
            if (previous.OwnerId != owner.Id || previous.Hash != hash) throw new RuleException("Sync key already used for another change.", 409);
            return JsonSerializer.Deserialize<OfflineResult>(previous.Result, Json)!;
        }
        var result = new OfflineResult();
        switch (command.Kind)
        {
            case "customer-create":
                var customer = new Customer { BusinessId = owner.BusinessId };
                CustomerService.Fill(customer, Read<CustomerViewModel>(command.Data));
                await customers.AddAsync(customer);
                await unit.SaveChangesAsync();
                audits.Add(Ledger.Log(owner.BusinessId, owner.Id, "Added customer", customer.Id, customer.Name));
                result.CustomerId = customer.Id;
                break;
            case "customer-update":
                var existing = await customers.FindForUpdateAsync(owner.BusinessId, command.EntityId ?? 0)
                    ?? throw new RuleException("Customer not found.", 404);
                var expected = Read<CustomerViewModel>(command.Expected);
                if (existing.Name != expected.Name || existing.Phone != (expected.Phone ?? "") || existing.Email != (expected.Email ?? "")
                    || existing.Notes != (expected.Notes ?? "") || existing.Archived != expected.Archived
                    || existing.EmailRemindersEnabled != expected.EmailRemindersEnabled)
                    throw new RuleException("This customer was changed on another device. Review the latest record.", 409);
                var update = Read<CustomerViewModel>(command.Data);
                if (update.Archived && await balances.GetCustomerBalanceAsync(owner.BusinessId, existing.Id) > 0)
                    throw new RuleException("Settle this customer's balance before archiving.", 409);
                CustomerService.Fill(existing, update);
                audits.Add(Ledger.Log(owner.BusinessId, owner.Id, "Updated customer", existing.Id, existing.Name));
                break;
            case "transaction-create":
                var request = Read<TransactionViewModel>(command.Data);
                if (request.CustomerId <= 0 || request.DebtId <= 0) throw new RuleException("Sync the related customer or balance first.");
                var tracked = db.ChangeTracker.Entries<Entry>().Select(row => row.Entity).ToHashSet();
                await TransactionRules.RecordAsync(entries, balances, customers, businesses, audits, unit, owner.BusinessId, owner.Id, request);
                result.EntryIds = db.ChangeTracker.Entries<Entry>().Select(row => row.Entity)
                    .Where(row => !tracked.Contains(row)).ToDictionary(row => row.Kind, row => row.Id);
                break;
            case "notes":
            case "void":
                var entry = await entries.FindForUpdateAsync(owner.BusinessId, command.EntityId ?? 0)
                    ?? throw new RuleException("Transaction not found.", 404);
                var old = Read<EntryViewModel>(command.Expected);
                if (entry.Notes != old.Notes || entry.VoidedAt != old.VoidedAt)
                    throw new RuleException("This transaction was changed on another device. Review the latest record.", 409);
                if (command.Kind == "void")
                    await TransactionRules.VoidAsync(entries, audits, owner.BusinessId, owner.Id, entry.Id, Read<VoidViewModel>(command.Data).Reason);
                else
                {
                    if (entry.VoidedAt != null) throw new RuleException("A voided transaction cannot be edited.", 409);
                    var requestNotes = Read<NotesViewModel>(command.Data).Notes;
                    InputRules.Notes(requestNotes);
                    var notes = Ledger.Text(requestNotes);
                    entry.Notes = notes;
                    audits.Add(Ledger.Log(owner.BusinessId, owner.Id, "Edited transaction notes", entry.Id, "Previous: " + old.Notes + " | New: " + notes));
                }
                break;
            default: throw new RuleException("Choose a valid offline action.");
        }
        db.Set<OfflineOperation>().Add(new OfflineOperation { BusinessId = owner.BusinessId, OwnerId = owner.Id,
            Key = command.Key, Hash = hash, Result = JsonSerializer.Serialize(result, Json) });
        await unit.SaveChangesAsync();
        await tx.CommitAsync();
        return result;
    }
}
