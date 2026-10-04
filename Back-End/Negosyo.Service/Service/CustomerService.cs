using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
namespace Negosyo.Service.Service;

public class CustomerService : ICustomerService
{
    private readonly ICustomerRepository _repository;
    private readonly IBalanceRepository _balances;
    private readonly IAuditRepository _audits;
    private readonly IUnitOfWork _unitOfWork;
    private readonly UserManager<Owner> _users;

    public CustomerService(
        ICustomerRepository repository,
        IBalanceRepository balances,
        IAuditRepository audits,
        IUnitOfWork unitOfWork,
        UserManager<Owner> users)
    {
        _repository = repository;
        _balances = balances;
        _audits = audits;
        _unitOfWork = unitOfWork;
        _users = users;
    }

    public async Task<PageViewModel<CustomerDetailsViewModel>> GetPageAsync(int page, int pageSize, string? keyword, string status, ClaimsPrincipal principal)
    {
        PageRules.Validate(page, pageSize);
        if (status is not ("All" or "Unpaid" or "Paid" or "Overdue" or "Archived"))
            throw new RuleException("Choose a valid customer status.");
        var owner = await CurrentOwner.GetAsync(principal, _users);
        using var snapshot = await _unitOfWork.BeginReadTransactionAsync();
        return await _repository.GetPageAsync(owner.BusinessId, page, pageSize, Ledger.Text(keyword, 100), status);
    }

    public async Task<PageViewModel<DebtBalanceViewModel>> GetDebtPageAsync(int id, int page, int pageSize,
        string status, string? date, int? debtId, ClaimsPrincipal principal)
    {
        PageRules.Validate(page, pageSize);
        if (status is not ("All" or "Unpaid"))
            throw new RuleException("Choose a valid balance status.");
        if (debtId.HasValue && debtId < 1)
            throw new RuleException("Choose a valid balance.");
        var owner = await CurrentOwner.GetAsync(principal, _users);
        using var snapshot = await _unitOfWork.BeginReadTransactionAsync();
        if (await _repository.FindForUpdateAsync(owner.BusinessId, id) == null)
            throw new RuleException("Customer not found.", 404);
        var cutoff = string.IsNullOrEmpty(date) ? Ledger.Today : Ledger.Date(date);
        return await _balances.GetDebtPageAsync(owner.BusinessId, id, page, pageSize, status == "Unpaid", cutoff, debtId);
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
            if (await _balances.GetCustomerBalanceAsync(owner.BusinessId, id) > 0)
                throw new RuleException("Settle this customer's balance before archiving.");
        }
        Fill(customer, request);
        _audits.Add(Ledger.Log(owner.BusinessId, owner.Id, "Updated customer", customer.Id, customer.Name));
        await _unitOfWork.SaveChangesAsync();
        await tx.CommitAsync();
    }
    internal static void Fill(Customer customer, CustomerViewModel request)
    {
        customer.Name = Ledger.Text(request.Name, 100);
        if (customer.Name == "")
            throw new RuleException("Customer name is required.");
        customer.Phone = Ledger.Text(request.Phone, 40);
        customer.Email = Ledger.Text(request.Email, 254);
        if (customer.Email != "" && !System.Net.Mail.MailAddress.TryCreate(customer.Email, out _))
            throw new RuleException("Enter a valid email address.");
        customer.Notes = Ledger.Text(request.Notes);
        if (request.EmailRemindersEnabled && customer.Email == "")
            throw new RuleException("Provide the customer's email address before enabling reminders.");
        customer.EmailRemindersEnabled = request.EmailRemindersEnabled;
        customer.Archived = request.Archived;
    }

}
