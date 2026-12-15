#!/usr/bin/env bash
# Removes the test user that seed-local.sh created (local Docker SQL Server only).
set -euo pipefail
envfile="${1:?usage: cleanup-local.sh <env-file>}"
user="$(grep '^LOADTEST_USER_ID=' "$envfile" | cut -d= -f2)"
docker exec -e U="$user" jyotishkalash-sqlserver sh -c \
  '/opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -C -I -d JyotishKalash -b -Q "SET NOCOUNT ON;
   DELETE FROM Charts WHERE BirthProfileId IN (SELECT Id FROM BirthProfiles WHERE UserId = '"'"'$U'"'"');
   DELETE FROM BirthProfiles WHERE UserId = '"'"'$U'"'"';
   DELETE FROM RefreshTokens WHERE OwnerId = '"'"'$U'"'"';
   DELETE FROM Users WHERE Id = '"'"'$U'"'"';"'
rm -f "$envfile"
echo "Removed test user $user"
