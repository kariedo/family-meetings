#!/bin/bash

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}  Deployment Script                     ${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# Check if .env file exists
if [ ! -f .env ]; then
    echo -e "${RED}Error: .env file not found!${NC}"
    echo -e "${YELLOW}Please create .env file from .env.example:${NC}"
    echo -e "  cp .env.example .env"
    echo -e "  # Then edit .env and add your secrets"
    exit 1
fi

# Check if wrangler is installed
if ! command -v wrangler &> /dev/null; then
    echo -e "${RED}Error: wrangler CLI is not installed!${NC}"
    echo -e "${YELLOW}Install with: npm install -g wrangler${NC}"
    exit 1
fi

# Function to check if a variable is set in .env
check_env_var() {
    local var_name=$1
    local var_value=$(grep "^${var_name}=" .env 2>/dev/null | cut -d '=' -f 2- | tr -d '"' | tr -d "'")

    if [ -z "$var_value" ]; then
        return 1
    fi
    return 0
}

# Validate required secrets
echo -e "${GREEN}Validating required secrets...${NC}"

REQUIRED_SECRETS=("SESSION_SECRET" "SITE_AUTH_SECRET" "CALLS_APP_SECRET")
MISSING_SECRETS=()

for secret in "${REQUIRED_SECRETS[@]}"; do
    if ! check_env_var "$secret"; then
        MISSING_SECRETS+=("$secret")
        echo -e "${RED}[FAIL] Missing required secret: ${secret}${NC}"
    else
        echo -e "${GREEN}[OK] Found ${secret}${NC}"
    fi
done

if [ ${#MISSING_SECRETS[@]} -gt 0 ]; then
    echo ""
    echo -e "${RED}========================================${NC}"
    echo -e "${RED}CRITICAL ERROR: Missing Required Secrets${NC}"
    echo -e "${RED}========================================${NC}"
    echo -e "${YELLOW}The following secrets are required for security:${NC}"
    for secret in "${MISSING_SECRETS[@]}"; do
        echo -e "  - ${secret}"
    done
    echo ""
    echo -e "${YELLOW}To generate secure secrets, run:${NC}"
    echo -e "  openssl rand -base64 32"
    echo ""
    echo -e "${YELLOW}Then add them to your .env file:${NC}"
    echo -e "  SESSION_SECRET=<generated-secret>"
    echo -e "  SITE_AUTH_SECRET=<generated-secret>"
    echo -e "  CALLS_APP_SECRET=<your-cloudflare-calls-secret>"
    echo ""
    exit 1
fi

echo -e "${GREEN}[OK] All required secrets are present${NC}"
echo ""

# Function to set a secret (masks the value in output)
set_secret() {
    local key=$1
    local value=$2

    # Don't show the actual secret value in logs
    echo -e "${YELLOW}Setting secret: ${key}${NC}"

    # Pipe the value to wrangler secret put
    echo "$value" | wrangler secret put "$key" --name familymeetings >/dev/null 2>&1

    if [ $? -eq 0 ]; then
        echo -e "${GREEN}[OK] Secret ${key} set successfully${NC}"
    else
        echo -e "${RED}[FAIL] Failed to set secret ${key}${NC}"
        echo -e "${YELLOW}  Try running manually: echo '<value>' | wrangler secret put ${key}${NC}"
        return 1
    fi
}

# Parse .env file and set secrets
echo -e "${GREEN}Setting secrets from .env file...${NC}"
echo ""

SECRETS_SET=0
SECRETS_FAILED=0

while IFS='=' read -r key value; do
    # Skip empty lines and comments
    if [ -z "$key" ] || [[ "$key" =~ ^# ]]; then
        continue
    fi

    # Remove quotes if present
    value="${value%\"}"
    value="${value#\"}"
    value="${value%\'}"
    value="${value#\'}"

    # Skip empty values
    if [ -z "$value" ]; then
        continue
    fi

    # Set the secret
    if set_secret "$key" "$value"; then
        ((SECRETS_SET++))
    else
        ((SECRETS_FAILED++))
    fi
done < .env

echo ""
if [ $SECRETS_FAILED -gt 0 ]; then
    echo -e "${YELLOW}[WARN] ${SECRETS_SET} secrets set successfully, ${SECRETS_FAILED} failed${NC}"
    echo -e "${YELLOW}Continuing with deployment...${NC}"
else
    echo -e "${GREEN}[OK] All ${SECRETS_SET} secrets set successfully${NC}"
fi
echo ""

# Build the project
echo -e "${GREEN}Building the project...${NC}"
npm run build

if [ $? -ne 0 ]; then
    echo -e "${RED}[FAIL] Build failed!${NC}"
    exit 1
fi

echo -e "${GREEN}[OK] Build completed successfully${NC}"
echo ""

# Deploy to Cloudflare Workers
echo -e "${GREEN}Deploying to Cloudflare Workers...${NC}"
wrangler deploy

if [ $? -eq 0 ]; then
    echo ""
    echo -e "${BLUE}========================================${NC}"
    echo -e "${GREEN}[OK] Deployment Successful!${NC}"
    echo -e "${BLUE}========================================${NC}"

    echo -e "${YELLOW}Security Checklist:${NC}"
    echo -e "  [OK] SESSION_SECRET configured"
    echo -e "  [OK] SITE_AUTH_SECRET configured"
    echo -e "  [OK] CALLS_APP_SECRET configured"
    echo ""
    if check_env_var "SITE_PASSWORD"; then
        echo -e "${GREEN}  [OK] Site password protection is enabled${NC}"
    else
        echo -e "${YELLOW}  [WARN] Site password protection is disabled${NC}"
        echo -e "${YELLOW}    Set SITE_PASSWORD in .env to enable${NC}"
    fi
    echo ""
else
    echo ""
    echo -e "${RED}========================================${NC}"
    echo -e "${RED}[FAIL] Deployment Failed!${NC}"
    echo -e "${RED}========================================${NC}"
    echo ""
    exit 1
fi