using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
namespace Negosyo.Service.Service;

public class CustomerService : ICustomerService
{
    private readonly ICustomerRepository _repository;
    private readonly ITransactionRepository _transactions;
    private readonly IAuditRepository _audits;
    private readonly IUnitOfWork _unitOfWork;
    private readonly UserManager<Owner> _users;

    public CustomerService(
        ICustomerRepository repository,
        ITransactionRepository transactions,
        IAuditRepository audits,
        IUnitOfWork unitOfWork,
        UserManager<Owner> users)
    {
        _repository = repository;
        _transactions = transactions;
        _audits = audits;
        _unitOfWork = unitOfWork;
        _users = users;
    }

    public async Task<CustomerCreatedViewModel> CreateAsync(CustomerViewModel request, ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, _users);
        using var tx = await _unitOfWork.BeginTransactionAsync();
        var customer = new Customer { BusinessId = owner.BusinessId };
        Fill(customer, request);
        await _repository.AddAsync(customer);
        await _unitOfWork.SaveChangesAsync();
        _audits.Add(Ledger.Log(owner.BusinessId, owner.Id, "Added customer", customer.Id, customer.Name));
        await _unitOfWork.SaveChangesAsync();
        await tx.CommitAsync();
        return new CustomerCreatedViewModel
        {
            Id = customer.Id
        };
    }

    public async Task UpdateAsync(int id, CustomerViewModel request, ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, _users);
        using var tx = await _unitOfWork.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        await _unitOfWork.LockBusinessAsync(owner.BusinessId);
        var customer = await _repository.FindForUpdateAsync(owner.BusinessId, id) ?? throw new RuleException("Customer not found.", 404);
        if (request.Archived)
        {
            var entries = await _transactions.GetLedgerEntriesAsync(owner.BusinessId);
            var allocations = await _transactions.GetLedgerAllocationsAsync(owner.BusinessId);
            var allocatedAmounts = Ledger.AllocatedAmounts(entries, allocations);
            if (entries.Any(x => x.CustomerId == id && x.VoidedAt == null && (x.Kind == "Debt" || x.Kind == "Opening") && Ledger.Balance(x, allocatedAmounts) > 0))
                throw new RuleException("Settle this customer's balance before archiving.");
        }
        Fill(customer, request);
        _audits.Add(Ledger.Log(owner.BusinessId, owner.Id, "Updated customer", customer.Id, customer.Name));
        await _unitOfWork.SaveChangesAsync();
        await tx.CommitAsync();
    }
    static void Fill(Customer customer, CustomerViewModel request)
    {
        customer.Name = Ledger.Text(request.Name, 100);
        if (customer.Name == "")
            throw new RuleException("Customer name is required.");
        customer.Phone = Ledger.Text(request.Phone, 40);
        customer.Email = Ledger.Text(request.Email, 254);
        if (customer.Email != "" && !System.Net.Mail.MailAddress.TryCreate(customer.Email, out _))
            throw new RuleException("Enter a valid email address.");
        customer.Notes = Ledger.Text(request.Notes);
        customer.Archived = request.Archived;
    }

}
