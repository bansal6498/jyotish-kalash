using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace JyotishKalash.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddGeneratedHoroscopes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "TextHi",
                table: "Horoscopes",
                type: "nvarchar(max)",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(4000)",
                oldMaxLength: 4000);

            migrationBuilder.AlterColumn<string>(
                name: "TextEn",
                table: "Horoscopes",
                type: "nvarchar(max)",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(4000)",
                oldMaxLength: 4000);

            migrationBuilder.AddColumn<string>(
                name: "ContentEnJson",
                table: "Horoscopes",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ContentHiJson",
                table: "Horoscopes",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<byte[]>(
                name: "FactSheetJson",
                table: "Horoscopes",
                type: "varbinary(max)",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "GeneratedAt",
                table: "Horoscopes",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<byte[]>(
                name: "GenerationJson",
                table: "Horoscopes",
                type: "varbinary(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Source",
                table: "Horoscopes",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "Manual"); // every existing horoscope was typed in the admin panel

            migrationBuilder.CreateIndex(
                name: "IX_Horoscopes_Status_Period",
                table: "Horoscopes",
                columns: new[] { "Status", "Period" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Horoscopes_Status_Period",
                table: "Horoscopes");

            migrationBuilder.DropColumn(
                name: "ContentEnJson",
                table: "Horoscopes");

            migrationBuilder.DropColumn(
                name: "ContentHiJson",
                table: "Horoscopes");

            migrationBuilder.DropColumn(
                name: "FactSheetJson",
                table: "Horoscopes");

            migrationBuilder.DropColumn(
                name: "GeneratedAt",
                table: "Horoscopes");

            migrationBuilder.DropColumn(
                name: "GenerationJson",
                table: "Horoscopes");

            migrationBuilder.DropColumn(
                name: "Source",
                table: "Horoscopes");

            migrationBuilder.AlterColumn<string>(
                name: "TextHi",
                table: "Horoscopes",
                type: "nvarchar(4000)",
                maxLength: 4000,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)");

            migrationBuilder.AlterColumn<string>(
                name: "TextEn",
                table: "Horoscopes",
                type: "nvarchar(4000)",
                maxLength: 4000,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)");
        }
    }
}
