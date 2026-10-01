using System.Security.Claims;

namespace Negosyo.Service.Abstract;

public interface IAuthService
{
    Task<MessageViewModel> RegisterAsync(RegisterViewModel request);
    Task<MessageViewModel> LoginAsync(LoginViewModel request);
    Task<MessageViewModel> VerifyAsync(TokenViewModel request);
    Task<MessageViewModel> ForgotAsync(EmailViewModel request);
    Task<MessageViewModel> ResetAsync(TokenViewModel request);
    Task LogoutAsync();
    Task ChangePasswordAsync(PasswordViewModel request, ClaimsPrincipal principal);
}
