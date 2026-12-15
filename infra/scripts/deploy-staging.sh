#!/usr/bin/env bash
# Deploys the Jyotish Kalash staging environment. Needs: Azure CLI signed in (`az login`), .NET 10 SDK, dotnet-ef, Node.
#
#   infra/scripts/deploy-staging.sh check     # runtime + region checks, nothing created
#   infra/scripts/deploy-staging.sh infra     # resource group + Bicep (idempotent)
#   infra/scripts/deploy-staging.sh secrets   # which owner secrets are still missing (values never shown)
#   infra/scripts/deploy-staging.sh migrate   # EF Core migrations against staging SQL
#   infra/scripts/deploy-staging.sh api       # publish + zip deploy the API
#   infra/scripts/deploy-staging.sh admin     # build + deploy the admin panel
#   infra/scripts/deploy-staging.sh web       # export + deploy the customer web app (PWA)
#   infra/scripts/deploy-staging.sh all       # infra, migrate, api, admin
#
# Horoscope text service: CONTENT_PROVIDER=chat-completions CONTENT_BASE_URL=... CONTENT_MODEL=... infra/scripts/deploy-staging.sh infra
# (store the key first as the Key Vault secret ContentGenerationApiKey). Optional: CONTENT_RESPONSE_FORMAT,
# CONTENT_MAX_TOKENS_FIELD, CONTENT_MAX_OUTPUT_TOKENS, CONTENT_REASONING_EFFORT (see docs/api/horoscope-pipeline.md).
#
# Payments: RAZORPAY_KEY_ID=rzp_test_... infra/scripts/deploy-staging.sh infra (store the Key Vault secrets
# RazorpayKeySecret and RazorpayWebhookSecret first).
#
# Secrets are generated into a temporary parameters file (mode 600, deleted on exit) and Key Vault; never echoed.
set -euo pipefail

RG="${RG:-rg-jyotishkalash-staging}"
LOCATION="${LOCATION:-centralindia}"
export SWA_LOCATION="${SWA_LOCATION:-eastasia}"
export RUNTIME="${RUNTIME:-DOTNETCORE|10.0}"
export FIREBASE_PROJECT_ID="${FIREBASE_PROJECT_ID:-jyotish-kalash}"
export ADMIN_NAME="${ADMIN_NAME:-Owner}"
# Horoscope text service (not secret; the key is the Key Vault secret ContentGenerationApiKey).
export CONTENT_PROVIDER="${CONTENT_PROVIDER:-none}"
export CONTENT_BASE_URL="${CONTENT_BASE_URL:-}"
export CONTENT_MODEL="${CONTENT_MODEL:-}"
export CONTENT_RESPONSE_FORMAT="${CONTENT_RESPONSE_FORMAT:-json_object}"
export CONTENT_MAX_TOKENS_FIELD="${CONTENT_MAX_TOKENS_FIELD:-max_tokens}"
export CONTENT_MAX_OUTPUT_TOKENS="${CONTENT_MAX_OUTPUT_TOKENS:-3000}"
export CONTENT_REASONING_EFFORT="${CONTENT_REASONING_EFFORT:-}"
# Razorpay test key id (public). Store RazorpayKeySecret and RazorpayWebhookSecret in Key Vault first.
export RAZORPAY_KEY_ID="${RAZORPAY_KEY_ID:-}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

say() { printf '\n== %s\n' "$*"; }
out() { az deployment group show -g "$RG" -n staging --query "properties.outputs.$1.value" -o tsv; }

check() {
  say "Signed-in subscription"
  az account show --query "{subscription:name, id:id}" -o table
  say "Runtime $RUNTIME on App Service Linux"
  az webapp list-runtimes --os linux -o tsv 2>/dev/null | cut -f1 | tr ':' '|' | grep -qx "$RUNTIME" \
    && echo "available" || { echo "NOT listed; available .NET runtimes:"; az webapp list-runtimes --os linux -o tsv | grep -i dotnet; exit 1; }
  say "Static Web Apps regions"
  az provider show -n Microsoft.Web --query "resourceTypes[?resourceType=='staticSites'].locations | [0]" -o tsv
  say "SQL Basic in $LOCATION"
  az sql db list-editions -l "$LOCATION" --edition Basic --query "[].supportedServiceLevelObjectives[].name" -o tsv | head -3
}

infra() {
  : "${ADMIN_EMAIL:?Set ADMIN_EMAIL to the staging owner admin email}"; export ADMIN_EMAIL
  local deployer ip vault sqlpw jwt
  deployer="$(az ad signed-in-user show --query id -o tsv)"
  ip="$(curl -s https://api.ipify.org)"
  say "Resource group $RG ($LOCATION)"
  az group create -n "$RG" -l "$LOCATION" --tags app=jyotish-kalash environment=staging -o none

  # Reuse generated secrets on re-runs so the database password and JWT key don't change.
  vault="$(az keyvault list -g "$RG" --query "[0].name" -o tsv 2>/dev/null || true)"
  sqlpw=""; jwt=""
  if [ -n "$vault" ]; then
    sqlpw="$(az keyvault secret show --vault-name "$vault" -n SqlAdminPassword --query value -o tsv 2>/dev/null || true)"
    jwt="$(az keyvault secret show --vault-name "$vault" -n JwtSigningKey --query value -o tsv 2>/dev/null || true)"
  fi
  [ -n "$sqlpw" ] || sqlpw="Jk$(openssl rand -hex 16)!a9"
  [ -n "$jwt" ] || jwt="$(openssl rand -base64 64 | tr -d '\n')"

  umask 077
  P_SQL="$sqlpw" P_JWT="$jwt" P_DEPLOYER="$deployer" P_IP="$ip" python3 -c '
import json, os, sys
v = {"sqlAdminPassword": os.environ["P_SQL"], "jwtSigningKey": os.environ["P_JWT"],
     "firebaseProjectId": os.environ["FIREBASE_PROJECT_ID"], "adminEmail": os.environ["ADMIN_EMAIL"],
     "adminName": os.environ["ADMIN_NAME"], "deployerObjectId": os.environ["P_DEPLOYER"],
     "clientIp": os.environ["P_IP"], "linuxFxVersion": os.environ["RUNTIME"],
     "staticWebAppLocation": os.environ["SWA_LOCATION"], "contentProvider": os.environ["CONTENT_PROVIDER"],
     "contentBaseUrl": os.environ["CONTENT_BASE_URL"], "contentModel": os.environ["CONTENT_MODEL"],
     "contentResponseFormat": os.environ["CONTENT_RESPONSE_FORMAT"],
     "contentMaxTokensField": os.environ["CONTENT_MAX_TOKENS_FIELD"],
     "contentMaxOutputTokens": int(os.environ["CONTENT_MAX_OUTPUT_TOKENS"]),
     "contentReasoningEffort": os.environ["CONTENT_REASONING_EFFORT"],
     "razorpayKeyId": os.environ["RAZORPAY_KEY_ID"]}
json.dump({"$schema": "https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#",
           "contentVersion": "1.0.0.0", "parameters": {k: {"value": x} for k, x in v.items()}},
          open(sys.argv[1], "w"))' "$WORK/params.json"
  say "Deploying Bicep (a few minutes)"
  az deployment group create -g "$RG" -n staging -f "$ROOT/infra/staging/main.bicep" -p "@$WORK/params.json" \
    --query "properties.outputs" -o json | python3 -c "import sys,json;[print(f'{k}: {v[\"value\"]}') for k,v in json.load(sys.stdin).items()]"
}

secrets() {
  local vault; vault="$(out vaultName)"
  say "Owner secrets in $vault"
  for s in VedAstroApiKey FirebaseServiceAccountJson AdminPassword ContentGenerationApiKey RazorpayKeySecret RazorpayWebhookSecret; do
    if az keyvault secret show --vault-name "$vault" -n "$s" --query id -o tsv >/dev/null 2>&1; then echo "$s: set"; else echo "$s: MISSING"; fi
  done
}

migrate() {
  local vault ip; vault="$(out vaultName)"
  ip="$(curl -s https://api.ipify.org)"
  say "Allowing this machine ($ip) through the SQL firewall"
  az sql server firewall-rule create -g "$RG" -s "$(out sqlServer)" -n DeployClient --start-ip-address "$ip" --end-ip-address "$ip" -o none
  say "Building migration bundle"
  (cd "$ROOT/backend" && dotnet restore -v q >/dev/null && dotnet ef migrations bundle --project src/JyotishKalash.Infrastructure \
    --startup-project src/JyotishKalash.Api -o "$WORK/efbundle" --force >/dev/null)
  say "Applying migrations"
  "$WORK/efbundle" --connection "$(az keyvault secret show --vault-name "$vault" -n SqlConnectionString --query value -o tsv)"
}

api() {
  local app; app="$(out appName)"
  say "Publishing API"
  dotnet publish "$ROOT/backend/src/JyotishKalash.Api" -c Release -o "$WORK/api" --nologo -v q
  (cd "$WORK/api" && zip -qr "$WORK/api.zip" .)
  say "Deploying to $app"
  az webapp deploy -g "$RG" -n "$app" --src-path "$WORK/api.zip" --type zip -o none
  say "Health"
  curl -s --retry 10 --retry-delay 6 --retry-all-errors "https://$(out apiHost)/api/v1/health"; echo
}

admin() {
  local token api
  api="https://$(out apiHost)"
  say "Building admin for $api"
  (cd "$ROOT/admin" && npm ci --silent && VITE_API_BASE_URL="$api" VITE_APP_ENV=staging npm run -s build)
  token="$(az staticwebapp secrets list -n "$(out adminName)" -g "$RG" --query properties.apiKey -o tsv)"
  say "Deploying admin to https://$(out adminHost)"
  (cd "$ROOT/admin" && npx -y @azure/static-web-apps-cli@2 deploy ./dist --env production --deployment-token "$token" >/dev/null)
  echo "done"
}

web() {
  local token api
  api="https://$(out apiHost)"
  say "Exporting web app for $api"
  # EXPO_PUBLIC_FIREBASE_* must be set in the shell or mobile/.env.local (see mobile/WEB.md).
  (cd "$ROOT/mobile" && npm ci --silent && APP_PLATFORM=web APP_ENV=staging API_URL="$api" npx expo export -p web --clear >/dev/null && API_URL="$api" node scripts/web-security-headers.mjs)
  token="$(az staticwebapp secrets list -n "$(out webName)" -g "$RG" --query properties.apiKey -o tsv)"
  say "Deploying web app to https://$(out webHost)"
  (cd "$ROOT/mobile" && npx -y @azure/static-web-apps-cli@2 deploy ./dist --env production --deployment-token "$token" >/dev/null)
  echo "done"
}

case "${1:-}" in
  check) check ;;
  infra) infra ;;
  secrets) secrets ;;
  migrate) migrate ;;
  api) api ;;
  admin) admin ;;
  web) web ;;
  all) infra; migrate; api; admin ;;
  *) sed -n '2,12p' "$0"; exit 1 ;;
esac
