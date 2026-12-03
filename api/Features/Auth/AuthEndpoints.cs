using System.Net.Mail;
using System.Security.Claims;

using Console.Api.Common;
using Console.Api.Data;
using Console.Api.Domain;
using Console.Api.Features.Audit;

using Microsoft.EntityFrameworkCore;

namespace Console.Api.Features.Auth;

public sealed record CreateAdminRequest(string? Email, string? Password, string? DisplayName);
public sealed record ChangePasswordRequest(string? CurrentPassword, string? NewPassword);


public static class AuthEndpoints
{
    public static void MapAuth(this RouteGroupBuilder api)
    {
        api.MapPost("auth/login", async (LoginRequest request, AuthService auth, CancellationToken ct) =>
        {
            var errors = new Dictionary<string, string[]>();
            if (string.IsNullOrWhiteSpace(request.Email))
            {
                errors["email"] = ["Email is required."];
            }

            if (string.IsNullOrEmpty(request.Password))
            {
                errors["password"] = ["Password is required."];
            }
            else if (request.Password.Length > AuthService.MaximumPasswordLength)
            {
                errors["password"] = [$"The password must be at most {AuthService.MaximumPasswordLength} characters."];
            }

            if (errors.Count > 0)
            {
                throw new ApiException(ErrorCodes.ValidationFailed, errors: errors);
            }

            return await auth.LoginAsync(request.Email!, request.Password!, ct);
        }).AllowAnonymous().RequireRateLimiting("console-login").WithTags("Auth");

        // A super admin can rotate their own password. The current password is required so a stolen
        // token alone cannot lock the real owner out of the console.
        api.MapPost("auth/change-password", async (ChangePasswordRequest request, ClaimsPrincipal user, AuthService auth, ConsoleDbContext db, AuditLog audit, CancellationToken ct) =>
        {
            var errors = new Dictionary<string, string[]>();
            if (string.IsNullOrEmpty(request.CurrentPassword))
            {
                errors["currentPassword"] = ["Current password is required."];
            }

            if (string.IsNullOrEmpty(request.NewPassword) || request.NewPassword.Length < AuthService.MinimumPasswordLength)
            {
                errors["newPassword"] = [$"The new password must be at least {AuthService.MinimumPasswordLength} characters."];
            }
            else if (request.NewPassword.Length > AuthService.MaximumPasswordLength)
            {
                errors["newPassword"] = [$"The new password must be at most {AuthService.MaximumPasswordLength} characters."];
            }

            if (errors.Count > 0)
            {
                throw new ApiException(ErrorCodes.ValidationFailed, errors: errors);
            }

            if (request.NewPassword == request.CurrentPassword)
            {
                throw ApiException.Validation("newPassword", "Choose a password that differs from the current one.");
            }

            var changed = await auth.ChangePasswordAsync(user.Id(), request.CurrentPassword!, request.NewPassword!, ct);
            audit.Add(user.Actor(), "admin.password_changed", null, new { Email = user.Actor() });
            await db.SaveChangesAsync(ct);
            // The token used for this request is dead from now on; this fresh one keeps the caller signed in.
            return Results.Ok(changed);
        }).RequireRateLimiting("console-login").WithTags("Auth");

        api.MapGet("me", async (ClaimsPrincipal user, ConsoleDbContext db, CancellationToken ct) =>
        {
            var admin = await db.Admins.AsNoTracking().FirstOrDefaultAsync(a => a.Id == user.Id(), ct)
                ?? throw new ApiException(ErrorCodes.Unauthorized);
            return AdminDto.From(admin);
        }).WithTags("Auth");

        var admins = api.MapGroup("admins").WithTags("Super admins");

        admins.MapGet("", async (ConsoleDbContext db, CancellationToken ct) =>
            (await db.Admins.AsNoTracking().OrderBy(a => a.CreatedAt).ToListAsync(ct)).Select(AdminDto.From).ToList());

        admins.MapPost("", async (CreateAdminRequest request, ClaimsPrincipal user, ConsoleDbContext db, AuditLog audit, TimeProvider clock, CancellationToken ct) =>
        {
            var errors = new Dictionary<string, string[]>();
            var email = (request.Email ?? "").Trim();
            if (!IsEmail(email))
            {
                errors["email"] = ["Enter a valid email address."];
            }

            if (string.IsNullOrEmpty(request.Password) || request.Password.Length < AuthService.MinimumPasswordLength)
            {
                errors["password"] = [$"Password must be at least {AuthService.MinimumPasswordLength} characters."];
            }
            else if (request.Password.Length > AuthService.MaximumPasswordLength)
            {
                errors["password"] = [$"Password must be at most {AuthService.MaximumPasswordLength} characters."];
            }

            if (errors.Count > 0)
            {
                throw new ApiException(ErrorCodes.ValidationFailed, errors: errors);
            }

            var normalized = AuthService.NormalizeEmail(email);
            if (await db.Admins.AnyAsync(a => a.Email == normalized, ct))
            {
                throw new ApiException(ErrorCodes.EmailTaken);
            }

            var admin = new SuperAdmin
            {
                Id = Guid.NewGuid(),
                Email = normalized,
                DisplayName = string.IsNullOrWhiteSpace(request.DisplayName) ? normalized : request.DisplayName.Trim(),
                PasswordHash = AuthService.HashPassword(request.Password!),
                PasswordVersion = Guid.NewGuid(),
                IsActive = true,
                CreatedAt = clock.GetUtcNow(),
            };
            db.Admins.Add(admin);
            audit.Add(user.Actor(), "admin.created", null, new { admin.Email });
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/v1/admins/{admin.Id}", AdminDto.From(admin));
        });

        admins.MapPost("{id:guid}/deactivate", async (Guid id, ClaimsPrincipal user, ConsoleDbContext db, AuditLog audit, CancellationToken ct) =>
        {
            var admin = await db.Admins.FirstOrDefaultAsync(a => a.Id == id, ct) ?? throw ApiException.NotFound();
            if (admin.Id == user.Id() || (admin.IsActive && await db.Admins.CountAsync(a => a.IsActive, ct) <= 1))
            {
                throw new ApiException(ErrorCodes.LastAdmin);
            }

            admin.IsActive = false;
            audit.Add(user.Actor(), "admin.deactivated", null, new { admin.Email });
            await db.SaveChangesAsync(ct);
            return AdminDto.From(admin);
        });

        admins.MapPost("{id:guid}/activate", async (Guid id, ClaimsPrincipal user, ConsoleDbContext db, AuditLog audit, CancellationToken ct) =>
        {
            var admin = await db.Admins.FirstOrDefaultAsync(a => a.Id == id, ct) ?? throw ApiException.NotFound();
            admin.IsActive = true;
            audit.Add(user.Actor(), "admin.activated", null, new { admin.Email });
            await db.SaveChangesAsync(ct);
            return AdminDto.From(admin);
        });
    }

    private static bool IsEmail(string value) =>
        value.Length is > 3 and <= 254 && MailAddress.TryCreate(value, out var m) && m.Address == value && value.Contains('.', StringComparison.Ordinal);
}
