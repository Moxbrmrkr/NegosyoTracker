using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
namespace Negosyo.Service.Service;

public class AuthService : IAuthService
{
    private readonly IBusinessRepository _repository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly UserManager<Owner> _users;
    private readonly SignInManager<Owner> _signIn;
    private readonly IMailService _mail;

    public AuthService(
        IBusinessRepository repository,
        IUnitOfWork unitOfWork,
        UserManager<Owner> users,
        SignInManager<Owner> signIn,
        IMailService mail)
    {
        _repository = repository;
        _unitOfWork = unitOfWork;
        _users = users;
        _signIn = signIn;
        _mail = mail;
    }

    public async Task<MessageViewModel> RegisterAsync(RegisterViewModel request)
    {
        InputRules.Require(("email", InputRules.EmailError(request.Email)));
        if (!_mail.Available)
            throw new RuleException("Email delivery is not configured.", 503);
        InputRules.Require(("ownerName", InputRules.NameError(request.OwnerName)), ("businessName", InputRules.NameError(request.BusinessName, true)), ("password", InputRules.PasswordError(request.Password)));
        var name = Ledger.Text(request.BusinessName, 100);
        var ownerName = Ledger.Text(request.OwnerName, 100);
        if (name.Length == 0 || ownerName.Length == 0)
            throw new RuleException("Business and owner names are required.");
        using var tx = await _unitOfWork.BeginTransactionAsync();
        var business = new Business { Name = name, OwnerName = ownerName };
        await _repository.AddAsync(business);
        await _unitOfWork.SaveChangesAsync();
        var owner = new Owner
        {
            UserName = InputRules.Clean(request.Email),
            Email = InputRules.Clean(request.Email),
            BusinessId = business.Id
        };
        var result = await _users.CreateAsync(owner, request.Password);
        if (!result.Succeeded)
            throw new RuleException(string.Join(" ", result.Errors
                .Select(x => x.Description)));
        var token = await _users.GenerateEmailConfirmationTokenAsync(owner);
        var message = AccountEmail.Create("verify", _mail.Link("verify", owner.Email!, token));
        await _mail.Send(owner.Email!, "Verify your Negosyo Tracker account", message.Text, message.Html);
        await tx.CommitAsync();
        return new MessageViewModel
        {
            Message = "Check your email to verify your account."
        };
    }

    public async Task<MessageViewModel> LoginAsync(LoginViewModel request)
    {
        InputRules.Require(("email", InputRules.EmailError(request.Email)), ("password", InputRules.PasswordError(request.Password, false)));
        var owner = await _users.FindByEmailAsync(InputRules.Clean(request.Email));
        var result = owner == null ? SignInResult.Failed : await _signIn.PasswordSignInAsync(owner, request.Password, false, true);
        if (!result.Succeeded)
            throw new RuleException("Unable to sign in. Check your details and verify your email, or try again later.", 401);
        return new MessageViewModel
        {
            Message = "Signed in"
        };
    }

    public async Task<MessageViewModel> VerifyAsync(TokenViewModel request)
    {
        InputRules.Require(("email", InputRules.EmailError(request.Email)));
        var owner = await _users.FindByEmailAsync(InputRules.Clean(request.Email));
        if (owner == null || owner.EmailConfirmed)
            throw new RuleException("This verification link is invalid or already used.");
        if (!(await _users.ConfirmEmailAsync(owner, request.Token)).Succeeded)
            throw new RuleException("Verification link is invalid or expired.");
        return new MessageViewModel
        {
            Message = "Email verified. You can now sign in."
        };
    }

    public async Task<MessageViewModel> ForgotAsync(EmailViewModel request)
    {
        InputRules.Require(("email", InputRules.EmailError(request.Email)));
        if (!_mail.Available)
            throw new RuleException("Email delivery is not configured.", 503);
        var owner = await _users.FindByEmailAsync(InputRules.Clean(request.Email));
        if (owner is { EmailConfirmed: true })
        {
            var token = await _users.GeneratePasswordResetTokenAsync(owner);
            var message = AccountEmail.Create("reset", _mail.Link("reset", owner.Email!, token));
            await _mail.Send(owner.Email!, "Reset your Negosyo Tracker password", message.Text, message.Html);
        }
        return new MessageViewModel
        {
            Message = "If a verified account matches, a password reset link has been sent."
        };
    }

    public async Task<MessageViewModel> ResetAsync(TokenViewModel request)
    {
        InputRules.Require(("email", InputRules.EmailError(request.Email)));
        var owner = await _users.FindByEmailAsync(InputRules.Clean(request.Email));
        if (owner == null)
            throw new RuleException("Reset link is invalid or expired.");
        InputRules.Require(("password", InputRules.PasswordError(request.Password)));
        var result = await _users.ResetPasswordAsync(owner, request.Token, request.Password ?? "");
        if (!result.Succeeded)
            throw new RuleException(string.Join(" ", result.Errors
                .Select(x => x.Description)));
        return new MessageViewModel
        {
            Message = "Password reset. Sign in with your new password."
        };
    }

    public async Task LogoutAsync()
    {
        await _signIn.SignOutAsync();
    }

    public async Task ChangePasswordAsync(PasswordViewModel request, ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, _users);
        InputRules.Require(("currentPassword", InputRules.PasswordError(request.CurrentPassword, false)), ("newPassword", InputRules.PasswordError(request.NewPassword)));
        var result = await _users.ChangePasswordAsync(owner, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
            throw new RuleException(string.Join(" ", result.Errors
                .Select(x => x.Description)));
        await _signIn.RefreshSignInAsync(owner);
    }
}
