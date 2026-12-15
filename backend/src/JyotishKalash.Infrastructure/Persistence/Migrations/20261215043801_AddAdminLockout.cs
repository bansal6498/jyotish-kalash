using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace JyotishKalash.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddAdminLockout : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "FailedLoginCount",
                table: "AdminUsers",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "LockedUntil",
                table: "AdminUsers",
                type: "datetimeoffset",
                nullable: true);

            // Webhook bodies are now stored without the payer's personal details (WebhookPayloadRedactor). Remove them
            // from events stored before this change. JSON_MODIFY with NULL deletes the key; a missing path is a no-op.
            var json = "[PayloadJson]";
            foreach (var field in new[] { "contact", "email", "vpa", "upi", "card", "token", "bank_account", "customer_details" })
            {
                json = $"JSON_MODIFY({json}, '$.payload.payment.entity.{field}', NULL)";
            }

            migrationBuilder.Sql($"UPDATE [WebhookEvents] SET [PayloadJson] = {json} WHERE ISJSON([PayloadJson]) = 1;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FailedLoginCount",
                table: "AdminUsers");

            migrationBuilder.DropColumn(
                name: "LockedUntil",
                table: "AdminUsers");
        }
    }
}
