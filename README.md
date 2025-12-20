# "Family Meetings" application

A production-hardened video conferencing application built on [Cloudflare Calls](https://developers.cloudflare.com/calls/).

**Fork of [Cloudflare Orange](https://github.com/cloudflare/orange)** with significant enhancements for security, reliability, and user experience.

 ## Key Differences from Orange Meets

 | Feature | Orange Meets | Family Meetings |
 |---------|--------------|-----------------|
 | End-to-End Encryption | Basic E2EE | Production-hardened with auto-recovery |
 | Security | Standard | OWASP-compliant hardening |
 | Internationalization | English only | 4 languages (BE, EN, UK, PL) |
 | Password Protection | No | Site-wide password support |
 | Session Persistence | No | Username and settings persistence |
 | Device Recovery | Basic | Sleep/wake recovery mechanisms |

 ## Features

 ### Security
 - End-to-end encryption with MLS protocol (OpenMLS 0.6.0)
 - Identity spoofing vulnerability fixes
 - Open redirect prevention (OWASP A03:2021)
 - Site-wide password protection
 - Cryptographic session management

 ### User Experience
 - 4-language support (Belarusian, English, Ukrainian, Polish)
 - Persistent usernames (30-day expiry)
 - "Join Back" button for recently left rooms
 - Auto-maximize for 2-person calls
 - Presentation mode for screenshare
 - Mobile-optimized layouts

 ### Reliability
 - E2EE auto-recovery from connection issues
 - Frame-level health monitoring
 - Device recovery for sleep/wake
 - Grey screen and audio fixes

## Architecture Diagram

![Diagram of Family Meetings architecture](architecture.png)

## Prerequisites

- Node.js 18 or later
- Cloudflare account
- Wrangler CLI installed and authenticated (`wrangler login`)

## Required Security Configuration

**CRITICAL:** This application requires several secrets to be configured before deployment. These secrets are essential for security and the application will fail to start without them.

### Step 1: Create .env file

Copy the example environment file:

```sh
cp .env.example .env
```

### Step 2: Generate Secure Secrets

Generate cryptographically secure secrets for session and authentication cookies:

```sh
# Generate SESSION_SECRET (256-bit random)
openssl rand -base64 32

# Generate SITE_AUTH_SECRET (256-bit random)
openssl rand -base64 32
```

### Step 3: Configure Required Secrets

Edit the `.env` file and add the following REQUIRED secrets:

```
# REQUIRED: Session cookie signing secret
# Purpose: Prevents session forgery attacks where attackers could impersonate users
# Generate with: openssl rand -base64 32
SESSION_SECRET=<paste-generated-secret-here>

# REQUIRED: Site authentication cookie signing secret
# Purpose: Prevents authentication bypass when site password protection is enabled
# Generate with: openssl rand -base64 32
SITE_AUTH_SECRET=<paste-generated-secret-here>

# REQUIRED: Cloudflare Calls API secret
# Get from: https://dash.cloudflare.com/?to=/:account/calls
CALLS_APP_SECRET=<your-cloudflare-calls-secret>
```

### Step 4: Optional Configuration

Additional optional secrets can be configured in `.env`:

```
# OPTIONAL: Site-wide password protection
# If set, all users must enter this password before accessing the site
SITE_PASSWORD=your-secure-password

# OPTIONAL: OpenAI API token for AI participant feature
# Get from: https://platform.openai.com/api-keys
OPENAI_API_TOKEN=<your-openai-api-key>
OPENAI_MODEL_ENDPOINT=https://api.openai.com/v1/realtime

# OPTIONAL: TURN service token for WebRTC NAT traversal
# Get from: https://dash.cloudflare.com/
TURN_SERVICE_TOKEN=<your-turn-token>
```

### Security Warning

**NEVER commit the `.env` file to version control.** It contains sensitive secrets and is already included in `.gitignore`. Always use environment variables or Wrangler secrets for production deployments.

## Variables in wrangler.toml

Update the following variables in `wrangler.toml` for your deployment:

```toml
[vars]
CALLS_APP_ID = "your-calls-app-id"  # Get from Cloudflare Calls dashboard
TURN_SERVICE_ID = "your-turn-id"    # Optional: for TURN service
```

### Optional Performance Variables

The following variables can be customized in `wrangler.toml`:

- `MAX_WEBCAM_BITRATE` (default `1200000`): Maximum bitrate for each participant's webcam
- `MAX_WEBCAM_FRAMERATE` (default `60`): Maximum frames per second for webcam
- `MAX_WEBCAM_QUALITY_LEVEL` (default `4096`): Maximum resolution based on smallest dimension

## Deployment

### Automated Deployment (Recommended)

Use the deployment script which automatically validates and configures all secrets:

```sh
./scripts/deploy.sh
```

The script will:

1. Validate that all required secrets are present in `.env`
2. Fail with clear error messages if any secrets are missing
3. Set secrets using `wrangler secret put`
4. Build the application
5. Deploy to Cloudflare Workers
6. Display a security checklist confirming configuration

### Manual Deployment

If you prefer to deploy manually:

1. Make sure you've installed wrangler and are logged in:

```sh
wrangler login
```

2. Update `CALLS_APP_ID` in `wrangler.toml` to use your own Calls App ID

3. Set all required secrets:

```sh
# Set SESSION_SECRET (REQUIRED)
echo "<your-generated-secret>" | wrangler secret put SESSION_SECRET

# Set SITE_AUTH_SECRET (REQUIRED)
echo "<your-generated-secret>" | wrangler secret put SITE_AUTH_SECRET

# Set CALLS_APP_SECRET (REQUIRED)
echo "<your-cloudflare-calls-secret>" | wrangler secret put CALLS_APP_SECRET
```

4. Optionally set additional secrets:

```sh
# Optional: Site password protection
wrangler secret put SITE_PASSWORD

# Optional: TURN service
wrangler secret put TURN_SERVICE_TOKEN

# Optional: OpenAI integration
wrangler secret put OPENAI_API_TOKEN
```

## Configuration Reference

For a complete list of available configuration options, see:

- `.env.example` - Environment variables and secrets
- `wrangler.toml` - Public configuration and variable documentation

## Troubleshooting

### Application fails to start

If you see errors like "CRITICAL SECURITY ERROR: SESSION_SECRET environment variable is required":

1. Ensure `.env` file exists in project root
2. Verify all REQUIRED secrets are set in `.env`:
   - `SESSION_SECRET`
   - `SITE_AUTH_SECRET`
   - `CALLS_APP_SECRET`
3. Generate missing secrets with `openssl rand -base64 32`
4. Restart the development server

 ## Acknowledgments

 This project is a fork of [Cloudflare Orange](https://github.com/cloudflare/orange),
 a demonstration application for Cloudflare Calls. I thank the Cloudflare team for
 creating an excellent foundation.


## Additional Resources

- [Cloudflare Calls Documentation](https://developers.cloudflare.com/calls/)
- [Cloudflare TURN Service](https://developers.cloudflare.com/calls/turn/)
- [OpenAI Realtime API with WebRTC](https://platform.openai.com/docs/guides/realtime-webrtc)
