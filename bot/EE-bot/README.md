# Elemental Empire Discord Sync Bot

A Discord.js v14 bot that automatically syncs member roles to the Imperial Archives website database hosted on GitHub Pages.

---

## How It Works

```
Discord Server members
      ↓
Bot reads member roles
      ↓
Matches against config.json priority list
      ↓
Updates player entries in database.xml
      ↓
Commits database.xml to your GitHub repo
      ↓
GitHub Pages redeploys automatically (~30s)
      ↓
Website shows updated player roles
```

---

## Setup Guide

### Step 1 — Install Node.js
Make sure Node.js 18+ is installed on your server.

### Step 2 — Upload Bot Files
Upload the entire `/bot` folder to your hosting. The structure should be:
```
bot/
  index.js
  sync.js
  github.js
  config.json
  package.json
  .env          ← create this from .env.example
```

### Step 3 — Install Dependencies
```bash
cd bot
npm install
```

### Step 4 — Create the `.env` File
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Then fill in these values:
```
DISCORD_TOKEN=your_bot_token
GUILD_ID=your_discord_server_id
GITHUB_TOKEN=your_github_personal_access_token
GITHUB_REPO=yourusername/elemental-empire
GITHUB_BRANCH=main
```

**How to get each value:**
- `DISCORD_TOKEN` → discord.com/developers → Your App → Bot → Token
- `GUILD_ID` → Discord app → Right-click your server → Copy Server ID (enable Developer Mode first)
- `GITHUB_TOKEN` → github.com/settings/tokens → Generate new token → select `repo` scope
- `GITHUB_REPO` → Format: `yourusername/your-repo-name`

### Step 5 — Configure Roles in `config.json`
Open `config.json` and paste your Discord **Role IDs** for each rank:

```json
{
  "sync_interval_months": 3,
  "roles": [
    { "name": "Emperor",    "id": "PASTE_ROLE_ID", "priority": 1 },
    { "name": "Co-Emperor", "id": "PASTE_ROLE_ID", "priority": 2 },
    { "name": "General",    "id": "PASTE_ROLE_ID", "priority": 3 }
  ]
}
```

**How to get a Role ID:**
1. Enable Developer Mode in Discord settings
2. Go to your server → Server Settings → Roles
3. Right-click any role → Copy Role ID

**Priority:** 1 = highest rank. The bot picks the **lowest priority number** the member has (their highest actual rank).

### Step 6 — Create the Bot in Discord Developer Portal
1. Go to [discord.com/developers/applications](https://discord.com/developers/applications)
2. Create a New Application → name it `EE Sync Bot`
3. Go to **Bot** → Click **Add Bot** → copy the Token
4. Under **Privileged Gateway Intents**, enable:
   - ✅ Server Members Intent
   - ✅ Message Content Intent
5. Go to **OAuth2 → URL Generator**:
   - Scopes: `bot`
   - Permissions: `Read Messages`, `Send Messages`, `Read Message History`
6. Open the generated URL → Invite bot to your server

### Step 7 — Start the Bot
```bash
node index.js
```

Or use a process manager to keep it running:
```bash
# With PM2 (recommended)
npm install -g pm2
pm2 start index.js --name "ee-sync-bot"
pm2 save
pm2 startup
```

---

## Commands

| Command | Who Can Use | Description |
|---------|------------|-------------|
| `/sync website` | Server Admins | Slash command: Manually trigger a role sync |
| `!sync` | Server Admins | Text command: Manually trigger a role sync right now |
| `!syncstatus` | Anyone | View bot status, configured roles, sync interval |
| `!help` | Anyone | Show available commands |

---

## Auto-Sync Schedule

The bot automatically syncs every **N months** (default: 3 months, configurable in `config.json`).

The sync runs at midnight on the 1st of each eligible month.

---

## Adding / Removing Roles

Edit `config.json` — no other files need to change:

```json
{
  "roles": [
    { "name": "MyNewRole", "id": "PASTE_ROLE_ID", "priority": 2 }
  ]
}
```

After saving, restart the bot. The website's Role Registry panel (Admin Console → Security) also reflects these changes after the next sync.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Bot not responding | Check `DISCORD_TOKEN` is correct; confirm Message Content Intent is enabled |
| Sync not updating players | Ensure player `discord_id` fields in the website Admin match real Discord user IDs |
| GitHub push failed | Check `GITHUB_TOKEN` has `repo` write permissions; verify `GITHUB_REPO` format |
| Members not in cache | Bot needs `GuildMembers` intent and members must be in the server |
