using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace JyotishKalash.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddHoroscopeVersions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<byte[]>(
                name: "RowVersion",
                table: "Horoscopes",
                type: "rowversion",
                rowVersion: true,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "VersionNumber",
                table: "Horoscopes",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "HoroscopeVersions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    HoroscopeId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Number = table.Column<int>(type: "int", nullable: false),
                    Action = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    ActorId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Source = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    PublishedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    TextEn = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    TextHi = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ContentEnJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    ContentHiJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    GenerationJson = table.Column<byte[]>(type: "varbinary(max)", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_HoroscopeVersions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_HoroscopeVersions_Horoscopes_HoroscopeId",
                        column: x => x.HoroscopeId,
                        principalTable: "Horoscopes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_HoroscopeVersions_HoroscopeId_Number",
                table: "HoroscopeVersions",
                columns: new[] { "HoroscopeId", "Number" },
                unique: true);

            // Baseline: version 1 of every existing horoscope, so the text it has today is kept when it changes next.
            migrationBuilder.Sql("""
                INSERT INTO HoroscopeVersions (Id, HoroscopeId, Number, Action, ActorId, Source, Status, PublishedAt, TextEn, TextHi,
                    ContentEnJson, ContentHiJson, GenerationJson, CreatedAt, UpdatedAt)
                SELECT NEWID(), Id, 1, CASE WHEN Source = 'Generated' THEN 'Generated' ELSE 'Edited' END, NULL, Source, Status,
                    PublishedAt, TextEn, TextHi, ContentEnJson, ContentHiJson, GenerationJson, UpdatedAt, UpdatedAt
                FROM Horoscopes;
                UPDATE Horoscopes SET VersionNumber = 1;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "HoroscopeVersions");

            migrationBuilder.DropColumn(
                name: "RowVersion",
                table: "Horoscopes");

            migrationBuilder.DropColumn(
                name: "VersionNumber",
                table: "Horoscopes");
        }
    }
}
