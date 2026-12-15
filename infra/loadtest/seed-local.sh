#!/usr/bin/env bash
# Local load test only: creates a throwaway test user in the local Docker SQL Server with a refresh token and a birth
# profile, then warms its Kundli cache through the API. Writes the k6 variables to the file given as $1.
# Never run against staging or production. Remove the user afterwards with cleanup-local.sh.
set -euo pipefail

out="${1:?usage: seed-local.sh <env-file> [api-url]}"
api="${2:-http://localhost:5090}"
container=jyotishkalash-sqlserver

sql() {
  docker exec -e Q="$1" "$container" sh -c \
    '/opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -C -I -d JyotishKalash -b -h -1 -W -Q "SET NOCOUNT ON; $Q"'
}

raw="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
hash="$(python3 -c 'import hashlib,sys; print(hashlib.sha256(sys.argv[1].encode()).hexdigest().upper())' "$raw")"
user="$(uuidgen)"
token="$(uuidgen)"

sql "INSERT INTO Users (Id, PhoneNumber, FirebaseUid, Name, PreferredLanguage, Status, IsDeleted, CreatedAt, UpdatedAt)
     VALUES ('$user', '+91000$(printf '%07d' $((RANDOM * RANDOM % 10000000)))', 'loadtest-$user', N'Load Test', 'En', 'Active', 0, SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET());
     INSERT INTO RefreshTokens (Id, OwnerType, OwnerId, TokenHash, FamilyId, ExpiresAt, CreatedAt, UpdatedAt)
     VALUES ('$token', 'User', '$user', '$hash', '$token', DATEADD(day, 1, SYSDATETIMEOFFSET()), SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET());"

# The refresh rotates the token: keep the new one for k6.
tokens="$(curl -sf -X POST "$api/api/v1/auth/refresh" -H 'Content-Type: application/json' -d "{\"refreshToken\":\"$raw\"}")"
access="$(python3 -c 'import json,sys; print(json.load(sys.stdin)["accessToken"])' <<<"$tokens")"
refresh="$(python3 -c 'import json,sys; print(json.load(sys.stdin)["refreshToken"])' <<<"$tokens")"

profile="$(curl -sf -X POST "$api/api/v1/me/birth-profiles" -H "Authorization: Bearer $access" -H 'Content-Type: application/json' \
  -d '{"label":null,"name":"Load Test","gender":"male","birthDate":"1990-05-01","birthTime":"10:30:00","timeUnknown":false,"placeName":"Delhi, India","latitude":28.65,"longitude":77.23,"timeZoneId":"Asia/Kolkata","isPrimary":true}' |
  python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])')"

echo "Warming the Kundli cache (calls VedAstro once)..."
curl -sf -o /dev/null -H "Authorization: Bearer $access" "$api/api/v1/me/birth-profiles/$profile/kundli"

# Today's Panchang for the five places in api-load.js, one at a time (the run measures cached Panchang).
echo "Warming today's Panchang for 5 places (calls VedAstro once per place)..."
today=$(TZ=Asia/Kolkata date +%F)
for place in 28.65,77.23 19.07,72.88 25.32,82.97 26.91,75.79 22.57,88.36; do
  curl -sf -o /dev/null "$api/api/v1/panchang?date=$today&lat=${place%,*}&long=${place#*,}&tz=Asia/Kolkata" ||
    { echo "Panchang for $place failed; is VedAstro reachable?" >&2; exit 1; }
done

umask 077
printf 'REFRESH_TOKEN=%s\nPROFILE_ID=%s\nLOADTEST_USER_ID=%s\n' "$refresh" "$profile" "$user" >"$out"
echo "Test user $user ready; k6 variables written to $out"
