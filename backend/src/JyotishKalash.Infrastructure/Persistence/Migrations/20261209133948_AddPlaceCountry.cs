using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace JyotishKalash.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPlaceCountry : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Places_AsciiName",
                table: "Places");

            migrationBuilder.AddColumn<string>(
                name: "Country",
                table: "Places",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: false,
                // Every place loaded so far came from the India file.
                defaultValue: "India");

            migrationBuilder.CreateIndex(
                name: "IX_Places_AsciiName",
                table: "Places",
                column: "AsciiName")
                .Annotation("SqlServer:Include", new[] { "District", "State", "Population", "FeatureCode", "Latitude", "Longitude", "TimeZoneId", "CountryCode", "Country" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Places_AsciiName",
                table: "Places");

            migrationBuilder.DropColumn(
                name: "Country",
                table: "Places");

            migrationBuilder.CreateIndex(
                name: "IX_Places_AsciiName",
                table: "Places",
                column: "AsciiName")
                .Annotation("SqlServer:Include", new[] { "District", "State", "Population", "FeatureCode", "Latitude", "Longitude", "TimeZoneId", "CountryCode" });
        }
    }
}
