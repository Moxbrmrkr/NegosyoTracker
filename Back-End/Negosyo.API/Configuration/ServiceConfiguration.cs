using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Negosyo.API.Configuration;

public static class ServiceConfiguration
{
    public static bool AddNegosyoServices(this WebApplicationBuilder builder)
    {
        builder.ValidateHosting();
        var useSqlite = builder.Configuration["Database:Provider"] == "Sqlite";
        if (useSqlite && !builder.Environment.IsDevelopment())
        {
            throw new InvalidOperationException("SQLite is only enabled for development.");
        }

        var connection = builder.Configuration.GetConnectionString("Default");
        if (string.IsNullOrWhiteSpace(connection))
        {
            throw new InvalidOperationException(
                "Set ConnectionStrings__Default before starting the MySQL backend.");
        }

        builder.Services.AddDbContext<AppDb>(options =>
        {
            if (useSqlite)
            {
                options.UseSqlite(connection);
            }
            else
            {
                options.UseMySql(connection, new MySqlServerVersion(Version.Parse(builder.Configuration["Database:ServerVersion"] ?? "8.0.0")));
            }
        });

        builder.Services.AddControllers(options => options.SuppressImplicitRequiredAttributeForNonNullableReferenceTypes = true)
            .ConfigureApiBehaviorOptions(options => options.InvalidModelStateResponseFactory = context =>
                new Microsoft.AspNetCore.Mvc.BadRequestObjectResult(new {
                    error = "Provide valid values for the required fields.",
                    errors = context.ModelState.Where(item => item.Value?.Errors.Count > 0)
                        .ToDictionary(item => System.Text.Json.JsonNamingPolicy.CamelCase.ConvertName(item.Key.Split('.').Last()), item => "Provide a valid value for this field.")
                }));
        builder.Services.AddScoped<IUnitOfWork, UnitOfWork>();
        builder.Services.AddScoped<IBalanceRepository, BalanceRepository>();
        builder.Services.AddScoped<IReminderRepository, ReminderRepository>();
        builder.Services.AddScoped<DueReminderService>();
        builder.Services.AddScoped<OfflineService>();
        builder.Services.AddScoped<IBusinessRepository, BusinessRepository>();
        builder.Services.AddScoped<ICustomerRepository, CustomerRepository>();
        builder.Services.AddScoped<ITransactionRepository, TransactionRepository>();
        builder.Services.AddScoped<IAuditRepository, AuditRepository>();
        builder.Services.AddScoped<IReportRepository, ReportRepository>();
        builder.Services.AddScoped<ISystemService, SystemService>();
        builder.Services.AddScoped<IAuthService, AuthService>();
        builder.Services.AddScoped<IBusinessService, BusinessService>();
        builder.Services.AddScoped<ICustomerService, CustomerService>();
        builder.Services.AddScoped<ITransactionService, TransactionService>();
        builder.Services.AddScoped<IReportService, ReportService>();
        builder.Services.AddScoped<ICsvExportService, CsvExportService>();
        ConfigureAccounts(builder);
        ConfigureRequestSecurity(builder);
        builder.Services.AddScoped<IMailService, MailService>();
        builder.Services.AddHttpClient("TransactionalMail", client => client.Timeout = TimeSpan.FromSeconds(15))
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
        return useSqlite;
    }

    private static void ConfigureAccounts(WebApplicationBuilder builder)
    {
        builder.Services.AddIdentity<Owner, IdentityRole<int>>(options =>
        {
            options.User.RequireUniqueEmail = true;
            options.User.AllowedUserNameCharacters = string.Empty; // Email syntax is validated before account creation.
            options.Password.RequiredLength = 10;
            options.SignIn.RequireConfirmedEmail = true;
            options.Lockout.MaxFailedAccessAttempts = 5;
            options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
        })
            .AddEntityFrameworkStores<AppDb>()
            .AddDefaultTokenProviders();

        builder.Services.ConfigureApplicationCookie(options =>
        {
            options.Cookie.Name = "negosyo-session";
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Strict;
            options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
                ? CookieSecurePolicy.SameAsRequest
                : CookieSecurePolicy.Always;
            options.ExpireTimeSpan = TimeSpan.FromHours(8);
            options.SlidingExpiration = true;

            options.Events.OnRedirectToLogin = context =>
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return Task.CompletedTask;
            };
            options.Events.OnRedirectToAccessDenied = context =>
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return Task.CompletedTask;
            };
        });

        builder.Services.Configure<SecurityStampValidatorOptions>(options =>
            options.ValidationInterval = TimeSpan.Zero);

        builder.Services.Configure<DataProtectionTokenProviderOptions>(options =>
            options.TokenLifespan = TimeSpan.FromHours(1));
    }

    private static void ConfigureRequestSecurity(WebApplicationBuilder builder)
    {
        builder.Services.AddAuthorization();
        builder.Services.AddAntiforgery(options =>
        {
            options.HeaderName = "X-CSRF-TOKEN";
            options.Cookie.SameSite = SameSiteMode.Strict;
            options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
                ? CookieSecurePolicy.SameAsRequest
                : CookieSecurePolicy.Always;
        });

        builder.AddPersistentKeys();

        builder.AddApiProtection();
    }
}
