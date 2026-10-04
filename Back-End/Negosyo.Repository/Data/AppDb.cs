using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Negosyo.Repository.Data;

public class AppDb(DbContextOptions<AppDb> options) : IdentityDbContext<Owner, Microsoft.AspNetCore.Identity.IdentityRole<int>, int>(options)
{
    public DbSet<Business> Businesses => Set<Business>();
    public DbSet<Customer> Customers => Set<Customer>();
    public DbSet<Entry> Entries => Set<Entry>();
    public DbSet<Allocation> Allocations => Set<Allocation>();
    public DbSet<Audit> Audits => Set<Audit>();
    public DbSet<Submission> Submissions => Set<Submission>();
    public DbSet<EmailReminder> EmailReminders => Set<EmailReminder>();
    protected override void OnModelCreating(ModelBuilder b)
    {
        base.OnModelCreating(b);
        b.Entity<Business>().ToTable("tb_businesses");
        b.Entity<Customer>().ToTable("tb_customers");
        b.Entity<Customer>().Property(x => x.EmailRemindersEnabled).HasDefaultValue(false);
        b.Entity<Entry>().ToTable("tb_entries");
        b.Entity<Allocation>().ToTable("tb_allocations");
        b.Entity<Audit>().ToTable("tb_audits");
        b.Entity<Submission>().ToTable("tb_submissions");
        b.Entity<OfflineOperation>().ToTable("tb_offline_operations");
        b.Entity<OfflineOperation>().Property(x => x.Id).ValueGeneratedOnAdd();
        b.Entity<OfflineOperation>().Property(x => x.Result).HasMaxLength(4000);
        b.Entity<OfflineOperation>().HasIndex(x => new { x.BusinessId, x.Key }).IsUnique().HasDatabaseName("UX_offline_operations_key");
        b.Entity<EmailReminder>().ToTable("tb_email_reminders");
        b.Entity<EmailReminder>().Property(x => x.Id).ValueGeneratedOnAdd();
        b.Entity<EmailReminder>().HasIndex(x => new { x.BusinessId, x.CustomerId, x.DueDate, x.DaysBeforeDue }).IsUnique().HasDatabaseName("UX_email_reminders_due_milestone");
        b.Entity<Owner>().ToTable("tb_users");
        b.Entity<Microsoft.AspNetCore.Identity.IdentityRole<int>>().ToTable("tb_roles");
        b.Entity<Microsoft.AspNetCore.Identity.IdentityUserClaim<int>>().ToTable("tb_user_claims");
        b.Entity<Microsoft.AspNetCore.Identity.IdentityRoleClaim<int>>().ToTable("tb_role_claims");
        b.Entity<Microsoft.AspNetCore.Identity.IdentityUserLogin<int>>().ToTable("tb_user_logins");
        b.Entity<Microsoft.AspNetCore.Identity.IdentityUserRole<int>>().ToTable("tb_user_roles");
        b.Entity<Microsoft.AspNetCore.Identity.IdentityUserToken<int>>().ToTable("tb_user_tokens");

        b.Entity<Owner>().Property(x => x.Id).ValueGeneratedOnAdd();
        b.Entity<Microsoft.AspNetCore.Identity.IdentityRole<int>>().Property(x => x.Id).ValueGeneratedOnAdd();
        b.Entity<Business>().Property(x => x.Id).ValueGeneratedOnAdd();
        b.Entity<Customer>().Property(x => x.Id).ValueGeneratedOnAdd();
        b.Entity<Entry>().Property(x => x.Id).ValueGeneratedOnAdd();
        b.Entity<Allocation>().Property(x => x.Id).ValueGeneratedOnAdd();
        b.Entity<Audit>().Property(x => x.Id).ValueGeneratedOnAdd();
        b.Entity<Submission>().Property(x => x.Id).ValueGeneratedOnAdd();
        foreach (var entity in b.Model.GetEntityTypes())
            foreach (var p in entity.GetProperties())
            {
                if (p.ClrType == typeof(string) && p.GetMaxLength() == null)
                    p.SetMaxLength(p.Name == "Notes" ? 1000 : p.Name == "Details" ? 3000 : 256);
                if (p.ClrType == typeof(decimal))
                {
                    p.SetPrecision(18);
                    p.SetScale(2);
                }
            }
        b.Entity<Entry>().HasIndex(x => new { x.BusinessId, x.Date });
        b.Entity<Customer>().HasIndex(x => x.BusinessId);
        b.Entity<Submission>().HasIndex(x => new { x.BusinessId, x.Key }).IsUnique();
        b.Entity<Allocation>().HasIndex(x => new { x.BusinessId, x.DebtId });
        b.Entity<Entry>().HasOne<Customer>().WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
        b.Entity<Entry>().HasOne<Entry>().WithMany().HasForeignKey(x => x.SaleId).OnDelete(DeleteBehavior.Restrict);
        b.Entity<Allocation>().HasOne<Entry>().WithMany().HasForeignKey(x => x.PaymentId).OnDelete(DeleteBehavior.Restrict);
        b.Entity<Allocation>().HasOne<Entry>().WithMany().HasForeignKey(x => x.DebtId).OnDelete(DeleteBehavior.Restrict);
    }
}
