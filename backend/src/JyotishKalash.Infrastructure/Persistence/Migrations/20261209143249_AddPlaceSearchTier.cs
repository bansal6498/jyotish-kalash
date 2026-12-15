using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace JyotishKalash.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPlaceSearchTier : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Places_AsciiName",
                table: "Places");

            migrationBuilder.AddColumn<byte>(
                name: "SearchTier",
                table: "Places",
                type: "tinyint",
                nullable: false,
                computedColumnSql: "CAST(CASE\n    WHEN [CountryCode] = 'IN' AND ([FeatureCode] = 'PPLC' OR [FeatureCode] LIKE 'PPLA%' OR [Population] >= 100000) THEN 0\n    WHEN [FeatureCode] IN ('PPLC', 'PPLA', 'PPLA2') OR [Population] >= 100000 THEN 1\n    ELSE 2 END AS tinyint)",
                stored: true);

            migrationBuilder.CreateIndex(
                name: "IX_Places_AsciiName",
                table: "Places",
                column: "AsciiName")
                .Annotation("SqlServer:Include", new[] { "SearchTier", "Population", "District", "State", "CountryCode", "Country", "Latitude", "Longitude", "TimeZoneId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Places_AsciiName",
                table: "Places");

            migrationBuilder.DropColumn(
                name: "SearchTier",
                table: "Places");

            migrationBuilder.CreateIndex(
                name: "IX_Places_AsciiName",
                table: "Places",
                column: "AsciiName")
                .Annotation("SqlServer:Include", new[] { "District", "State", "Population", "FeatureCode", "Latitude", "Longitude", "TimeZoneId", "CountryCode", "Country" });
        }
    }
}
