using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace JyotishKalash.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPooja : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Poojas",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AstrologerId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    NameEn = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    NameHi = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    DescriptionEn = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    DescriptionHi = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    BenefitsEn = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    BenefitsHi = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    ImageUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    DurationEn = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: true),
                    DurationHi = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: true),
                    PricePaise = table.Column<long>(type: "bigint", nullable: false),
                    AdvanceEnabled = table.Column<bool>(type: "bit", nullable: false),
                    AdvancePercent = table.Column<int>(type: "int", nullable: false),
                    CancellationFeePercent = table.Column<int>(type: "int", nullable: false),
                    MaxParticipants = table.Column<int>(type: "int", nullable: false),
                    SortOrder = table.Column<int>(type: "int", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Poojas", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Poojas_Astrologers_AstrologerId",
                        column: x => x.AstrologerId,
                        principalTable: "Astrologers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PoojaPlaces",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PoojaId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    NameEn = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    NameHi = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    PricePaise = table.Column<long>(type: "bigint", nullable: true),
                    SortOrder = table.Column<int>(type: "int", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PoojaPlaces", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PoojaPlaces_Poojas_PoojaId",
                        column: x => x.PoojaId,
                        principalTable: "Poojas",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "PoojaBookings",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AstrologerId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BookingNumber = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PoojaId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PlaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PoojaNameEnSnapshot = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    PoojaNameHiSnapshot = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    PlaceNameEnSnapshot = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    PlaceNameHiSnapshot = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    ParticipantsJson = table.Column<string>(type: "nvarchar(max)", maxLength: 16000, nullable: false),
                    SankalpText = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    PreferredDate = table.Column<DateOnly>(type: "date", nullable: true),
                    PoojaDate = table.Column<DateOnly>(type: "date", nullable: true),
                    MuhuratText = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    PriceSnapshotPaise = table.Column<long>(type: "bigint", nullable: false),
                    PayAdvance = table.Column<bool>(type: "bit", nullable: false),
                    AdvancePaise = table.Column<long>(type: "bigint", nullable: false),
                    PaidPaise = table.Column<long>(type: "bigint", nullable: false),
                    CancellationFeePercentSnapshot = table.Column<int>(type: "int", nullable: false),
                    CancellationFeePaise = table.Column<long>(type: "bigint", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    AdminNotes = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    CancelReason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    CompletionOverrideReason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RebookedFromId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ExpiresAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    PaidAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    FullyPaidAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ScheduledAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    CompletedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    CancelledAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PoojaBookings", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PoojaBookings_Astrologers_AstrologerId",
                        column: x => x.AstrologerId,
                        principalTable: "Astrologers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PoojaBookings_PoojaBookings_RebookedFromId",
                        column: x => x.RebookedFromId,
                        principalTable: "PoojaBookings",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_PoojaBookings_PoojaPlaces_PlaceId",
                        column: x => x.PlaceId,
                        principalTable: "PoojaPlaces",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PoojaBookings_Poojas_PoojaId",
                        column: x => x.PoojaId,
                        principalTable: "Poojas",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PoojaBookings_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PoojaBookingPayments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BookingId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PaymentId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AmountPaise = table.Column<long>(type: "bigint", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PoojaBookingPayments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PoojaBookingPayments_Payments_PaymentId",
                        column: x => x.PaymentId,
                        principalTable: "Payments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PoojaBookingPayments_PoojaBookings_BookingId",
                        column: x => x.BookingId,
                        principalTable: "PoojaBookings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PoojaBookingPayments_BookingId",
                table: "PoojaBookingPayments",
                column: "BookingId");

            migrationBuilder.CreateIndex(
                name: "IX_PoojaBookingPayments_PaymentId",
                table: "PoojaBookingPayments",
                column: "PaymentId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PoojaBookings_AstrologerId_Status_PoojaDate",
                table: "PoojaBookings",
                columns: new[] { "AstrologerId", "Status", "PoojaDate" });

            migrationBuilder.CreateIndex(
                name: "IX_PoojaBookings_BookingNumber",
                table: "PoojaBookings",
                column: "BookingNumber",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PoojaBookings_PlaceId",
                table: "PoojaBookings",
                column: "PlaceId");

            migrationBuilder.CreateIndex(
                name: "IX_PoojaBookings_PoojaId",
                table: "PoojaBookings",
                column: "PoojaId");

            migrationBuilder.CreateIndex(
                name: "IX_PoojaBookings_RebookedFromId",
                table: "PoojaBookings",
                column: "RebookedFromId");

            migrationBuilder.CreateIndex(
                name: "IX_PoojaBookings_Status_ExpiresAt",
                table: "PoojaBookings",
                columns: new[] { "Status", "ExpiresAt" });

            migrationBuilder.CreateIndex(
                name: "IX_PoojaBookings_UserId_CreatedAt",
                table: "PoojaBookings",
                columns: new[] { "UserId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_PoojaPlaces_PoojaId_SortOrder",
                table: "PoojaPlaces",
                columns: new[] { "PoojaId", "SortOrder" });

            migrationBuilder.CreateIndex(
                name: "IX_Poojas_AstrologerId_IsActive_SortOrder",
                table: "Poojas",
                columns: new[] { "AstrologerId", "IsActive", "SortOrder" });

            // Three PLACEHOLDER poojas with one placeholder place each, for the first astrologer, so the screens can be tried.
            // Names are real pooja names; prices, text and places must be replaced in admin before go-live. Pay in full,
            // 20% cancellation fee (the confirmed defaults).
            migrationBuilder.Sql("""
                DECLARE @astrologer uniqueidentifier = (SELECT TOP 1 Id FROM Astrologers ORDER BY CreatedAt);
                IF @astrologer IS NOT NULL
                BEGIN
                    DECLARE @seed TABLE (Id uniqueidentifier, NameEn nvarchar(200), NameHi nvarchar(200), PricePaise bigint, SortOrder int);
                    INSERT INTO @seed VALUES
                        (NEWID(), N'Rudrabhishek', N'रुद्राभिषेक', 210000, 0),
                        (NEWID(), N'Navgraha Shanti', N'नवग्रह शांति', 310000, 1),
                        (NEWID(), N'Maha Mrityunjaya Jaap', N'महामृत्युंजय जाप', 510000, 2);
                    INSERT INTO Poojas (Id, AstrologerId, NameEn, NameHi, DescriptionEn, DescriptionHi, BenefitsEn, BenefitsHi, ImageUrl, DurationEn, DurationHi,
                        PricePaise, AdvanceEnabled, AdvancePercent, CancellationFeePercent, MaxParticipants, SortOrder, IsActive, CreatedAt, UpdatedAt)
                    SELECT Id, @astrologer, NameEn, NameHi, N'Placeholder description. Replace it in admin.', N'नमूना विवरण। इसे एडमिन में बदलें।', NULL, NULL, NULL,
                        NULL, NULL, PricePaise, 0, 50, 20, 5, SortOrder, 1, SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET()
                    FROM @seed;
                    INSERT INTO PoojaPlaces (Id, PoojaId, NameEn, NameHi, PricePaise, SortOrder, IsActive, CreatedAt, UpdatedAt)
                    SELECT NEWID(), Id, N'Placeholder place (edit in admin)', N'नमूना स्थान (एडमिन में बदलें)', NULL, 0, 1, SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET()
                    FROM @seed;
                END
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PoojaBookingPayments");

            migrationBuilder.DropTable(
                name: "PoojaBookings");

            migrationBuilder.DropTable(
                name: "PoojaPlaces");

            migrationBuilder.DropTable(
                name: "Poojas");
        }
    }
}
