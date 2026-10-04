using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
namespace Negosyo.Service.Service;

public class BusinessService : IBusinessService
{
    private readonly IBusinessRepository _repository;
    private readonly ICustomerRepository _customers;
    private readonly IBalanceRepository _balances;
    private readonly ITransactionRepository _transactions;
    private readonly IAuditRepository _audits;
    private readonly IUnitOfWork _unitOfWork;
    private readonly UserManager<Owner> _users;

    public BusinessService(
        IBusinessRepository repository,
        ICustomerRepository customers,
        IBalanceRepository balances,
        ITransactionRepository transactions,
        IAuditRepository audits,
        IUnitOfWork unitOfWork,
        UserManager<Owner> users)
    {
        _repository = repository;
        _customers = customers;
        _balances = balances;
        _transactions = transactions;
        _audits = audits;
        _unitOfWork = unitOfWork;
        _users = users;
    }

    public async Task<BusinessOverviewViewModel> GetOverviewAsync(ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, _users);
        using var snapshot = await _unitOfWork.BeginReadTransactionAsync();
        var businessId = owner.BusinessId;
        var today = Ledger.Today;
        var business = await _repository.GetDetailsAsync(businessId) ?? throw new RuleException("Business not found.", 404);
        var customers = await _customers.GetCustomersAsync(businessId);
        var balances = (await _balances.GetCustomerBalancesAsync(businessId, today)).ToDictionary(item => item.CustomerId);
        foreach (var customer in customers)
        {
            customer.Outstanding = balances.GetValueOrDefault(customer.Id)?.Outstanding ?? 0;
            customer.Overdue = balances.GetValueOrDefault(customer.Id)?.Overdue ?? 0;
        }
        var daily = (await _balances.GetDailyTotalsAsync(businessId, today, today)).SingleOrDefault();
        return new BusinessOverviewViewModel
        {
            Business = business,
            Email = owner.Email,
            Today = today,
            Customers = customers,
            RecentEntries = await _transactions.GetRecentAsync(businessId),
            Summary = new LedgerSummaryViewModel
            {
                Sales = daily?.Sales ?? 0,
                SalesReceived = daily?.SalesReceived ?? 0,
                Collections = daily?.Collections ?? 0,
                LoansGiven = daily?.LoansGiven ?? 0,
                Received = daily?.Received ?? 0,
                Expenses = daily?.Expenses ?? 0,
                Outstanding = balances.Values.Sum(item => item.Outstanding),
                Overdue = balances.Values.Sum(item => item.Overdue),
                UnpaidCustomers = customers.Count(item => item.Outstanding > 0),
                ActiveCustomers = customers.Count(item => !item.Archived)
            }
        };
    }

    public async Task<PageViewModel<AuditViewModel>> GetAuditPageAsync(int page, int pageSize, ClaimsPrincipal principal)
    {
        PageRules.Validate(page, pageSize);
        var owner = await CurrentOwner.GetAsync(principal, _users);
        using var snapshot = await _unitOfWork.BeginReadTransactionAsync();
        return await _audits.GetPageAsync(owner.BusinessId, page, pageSize);
    }

    public async Task<BusinessStateViewModel> GetStateAsync(ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, _users);
        var businessId = owner.BusinessId;
        var business = await _repository.GetDetailsAsync(businessId) ?? throw new RuleException("Business not found.", 404);
        var customerList = await _customers.GetCustomersAsync(businessId);
        var entries = await _transactions.GetEntriesAsync(businessId);
        var allocations = await _transactions.GetAllocationsAsync(businessId);
        var auditList = await _audits.GetRecentAsync(businessId);
        return new BusinessStateViewModel
        {
            Business = business,
            Email = owner.Email,
            Today = Ledger.Today,
            Customers = customerList,
            Entries = entries,
            Allocations = allocations,
            Audits = auditList
        };
    }

    public async Task UpdateAsync(BusinessViewModel request, ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, _users);
        var business = await _repository.FindForUpdateAsync(owner.BusinessId) ?? throw new RuleException("Business not found.", 404);
        InputRules.Require(("name", InputRules.Clean(request.Name) != InputRules.Clean(business.Name) ? InputRules.NameError(request.Name, true) : null),
            ("ownerName", InputRules.Clean(request.OwnerName) != InputRules.Clean(business.OwnerName) ? InputRules.NameError(request.OwnerName) : null), ("categories", InputRules.CategoriesError(request.Categories)));
        var name = Ledger.Text(request.Name, 100);
        var ownerName = Ledger.Text(request.OwnerName, 100);
        var categories = Ledger.Text(request.Categories, 256).Split(',')
            .Select(x => x.Trim())
            .Where(x => x.Length > 0).Distinct()
            .ToList();
        if (name == "" || ownerName == "" || categories.Count == 0 || categories.Any(x => x.Length > 80))
            throw new RuleException("Provide business name, owner name, and valid categories.");
        business.Name = name;
        business.OwnerName = ownerName;
        business.Categories = string.Join(',', categories);
        _audits.Add(Ledger.Log(owner.BusinessId, owner.Id, "Updated business settings", business.Id));
        await _unitOfWork.SaveChangesAsync();
    }
}
