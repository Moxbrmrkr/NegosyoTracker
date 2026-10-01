using Microsoft.AspNetCore.Identity;

namespace Negosyo.Domain.Entity;

public class Owner : IdentityUser<int>
{
    public int BusinessId { get; set; }
}
