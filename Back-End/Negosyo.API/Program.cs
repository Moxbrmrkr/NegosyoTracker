using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);
builder.Configuration.AddJsonFile(".runtime/mysql.local.json", optional: true)
    .AddEnvironmentVariables().AddCommandLine(args);
builder.Logging.ClearProviders();
builder.Logging.AddConsole();
var useSqlite = builder.AddNegosyoServices();
var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var database = scope.ServiceProvider.GetRequiredService<AppDb>();

    if (args.Contains("--schema"))
    {
        Console.WriteLine(database.Database.GenerateCreateScript());
        return;
    }

    var backupIndex = Array.IndexOf(args, "--backup");
    if (backupIndex >= 0)
    {
        if (!useSqlite || backupIndex + 1 >= args.Length)
        {
            throw new InvalidOperationException(
                "Use --backup <new output path> only with Development SQLite.");
        }

        var backupPath = Path.GetFullPath(args[backupIndex + 1]);
        await database.Database.ExecuteSqlRawAsync("VACUUM INTO {0}", backupPath);
        Console.WriteLine("Database snapshot created.");
        return;
    }

    if (app.Environment.IsDevelopment() || builder.Configuration.GetValue<bool>("Database:Initialize"))
    {
        await database.Database.EnsureCreatedAsync();
    }

    if (useSqlite)
    {
        var idType = await database.Database.SqlQueryRaw<string>(
            "SELECT type AS Value FROM pragma_table_info('tb_businesses') WHERE name='Id'")
            .SingleOrDefaultAsync();
        var ownerIdType = await database.Database.SqlQueryRaw<string>(
            "SELECT type AS Value FROM pragma_table_info('tb_users') WHERE name='Id'")
            .SingleOrDefaultAsync();
        if (!string.Equals(idType, "INTEGER", StringComparison.OrdinalIgnoreCase) || !string.Equals(ownerIdType, "INTEGER", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("This SQLite database uses an earlier schema. Keep it as a backup and use a new development database or the migrated MySQL database.");
    }
    else
    {
        var idType = await database.Database.SqlQueryRaw<string>(
            "SELECT DATA_TYPE AS Value FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='tb_businesses' AND COLUMN_NAME='Id'")
            .SingleOrDefaultAsync();
        if (idType == null)
            throw new InvalidOperationException("The database uses an earlier table layout. Restore a current backup or apply a reviewed schema migration before restarting.");
        var ownerIdType = await database.Database.SqlQueryRaw<string>(
            "SELECT DATA_TYPE AS Value FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='tb_users' AND COLUMN_NAME='Id'")
            .SingleOrDefaultAsync();
        if (ownerIdType != "int")
            throw new InvalidOperationException("The database uses earlier Identity IDs. Restore a current backup or apply a reviewed schema migration before restarting.");
        if (idType != "int")
            throw new InvalidOperationException("The database uses earlier domain IDs. Restore a current backup or apply a reviewed schema migration before restarting.");
    }
}

app.UseNegosyoRequestPipeline();
app.MapControllers();
app.Map("/api/{**path}", () => Results.NotFound(new ErrorViewModel
{
    Error = "Endpoint not found."
}));
app.MapFallbackToFile("index.html");
app.Run();
