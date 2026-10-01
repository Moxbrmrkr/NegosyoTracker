using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.RateLimiting;
namespace Negosyo.API.Controllers;

[ApiController]
[Route("api/auth")]
[Authorize]
public class AuthController : ControllerBase
{
    private readonly IAuthService _service;

    public AuthController(
        IAuthService service)
    {
        _service = service;
    }

    [AllowAnonymous]
    [EnableRateLimiting("auth")]

    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterViewModel request)
    {
        var response = await _service.RegisterAsync(request);
        return Ok(response);
    }

    [AllowAnonymous]
    [EnableRateLimiting("auth")]

    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginViewModel request)
    {
        var response = await _service.LoginAsync(request);
        return Ok(response);
    }

    [AllowAnonymous]
    [EnableRateLimiting("auth")]

    [HttpPost("verify")]
    public async Task<IActionResult> Verify(TokenViewModel request)
    {
        var response = await _service.VerifyAsync(request);
        return Ok(response);
    }

    [AllowAnonymous]
    [EnableRateLimiting("auth")]

    [HttpPost("forgot")]
    public async Task<IActionResult> Forgot(EmailViewModel request)
    {
        var response = await _service.ForgotAsync(request);
        return Ok(response);
    }

    [AllowAnonymous]
    [EnableRateLimiting("auth")]

    [HttpPost("reset")]
    public async Task<IActionResult> Reset(TokenViewModel request)
    {
        var response = await _service.ResetAsync(request);
        return Ok(response);
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await _service.LogoutAsync();
        return Ok();
    }

    [HttpPost("password")]
    public async Task<IActionResult> ChangePassword(PasswordViewModel request)
    {
        await _service.ChangePasswordAsync(request, User);
        return Ok();
    }
}
