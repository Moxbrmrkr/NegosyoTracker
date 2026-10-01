using System.Security.Claims;
using Microsoft.AspNetCore.Identity;

namespace Negosyo.Service.Security;

public static class CurrentOwner
{
    public static async Task<Owner> GetAsync(ClaimsPrincipal principal, UserManager<Owner> users) => await users.GetUserAsync(principal) ?? throw new RuleException("Please sign in.", 401);
}
