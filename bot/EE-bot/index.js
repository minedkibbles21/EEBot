// =====================================================================
// ee-discord-sync-bot / index.js
// Main bot entry point — Discord.js v14 + cron scheduler
// =====================================================================

require('dotenv').config();
const { Client, GatewayIntentBits, Events, Partials } = require('discord.js');
const cron   = require('node-cron');
const config = require('./config.json');
const { syncRoles } = require('./sync');

// ── Discord Client ──────────────────────────────────────────────────
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Message, Partials.Channel]
});

// ── Ready Event ─────────────────────────────────────────────────────
client.once(Events.ClientReady, async (c) => {
  console.log(`\n╔══════════════════════════════════════════╗`);
  console.log(`║  Elemental Empire Discord Sync Bot  v2  ║`);
  console.log(`╚══════════════════════════════════════════╝`);
  console.log(`✅ Logged in as: ${c.user.tag}`);
  console.log(`🔗 Watching guild: ${process.env.GUILD_ID}`);
  console.log(`🗓️  Auto-sync every ${config.sync_interval_months} month(s)\n`);

  // Register Slash Commands (Guild level is instant for testing/fast deployment)
  try {
    const guild = c.guilds.cache.get(process.env.GUILD_ID);
    const commandData = {
      name: 'sync',
      description: 'Sync Discord roles with the website database',
      options: [
        {
          name: 'target',
          description: 'The target to sync (e.g. website)',
          type: 3, // STRING
          required: false,
          choices: [
            { name: 'website', value: 'website' }
          ]
        }
      ]
    };

    if (guild) {
      await guild.commands.set([commandData]);
      console.log('✅ Registered /sync slash command for guild.');
    } else {
      await c.application.commands.set([commandData]);
      console.log('✅ Registered /sync slash command globally.');
    }
  } catch (err) {
    console.error('❌ Failed to register slash commands:', err);
  }

  // Start the cron scheduler
  // Every 3 months on the 1st at midnight (configurable)
  const monthInterval = config.sync_interval_months || 3;
  let lastSyncMonth = null;

  cron.schedule('0 0 1 * *', async () => {
    const now = new Date();
    const monthIndex = now.getMonth();

    if (lastSyncMonth !== null && (monthIndex - lastSyncMonth + 12) % 12 < monthInterval) {
      return; // Not time yet
    }

    lastSyncMonth = monthIndex;
    console.log(`[Cron] Scheduled sync triggered at ${now.toISOString()}`);
    const guild = client.guilds.cache.get(process.env.GUILD_ID);
    if (!guild) { console.error('[Cron] Guild not found.'); return; }
    await syncRoles(guild, null);
  });

  console.log('Cron scheduler active. Bot is ready.');
  console.log('Commands: /sync website, !sync, !syncstatus, !help\n');
});

// ── Interaction Handler (Slash Commands) ──────────────────────────────
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.guildId !== process.env.GUILD_ID) return;

  const { commandName } = interaction;

  if (commandName === 'sync') {
    const member = interaction.member;
    const isAdmin = member?.permissions.has('Administrator');
    if (!isAdmin) {
      await interaction.reply({ content: '❌ Only server administrators can trigger a sync.', ephemeral: true });
      return;
    }

    const target = interaction.options.getString('target') || 'website';

    await interaction.reply(`⚙️ Starting role sync for **${target}**...`);
    try {
      const guild = client.guilds.cache.get(process.env.GUILD_ID);
      const { syncCount, noMatchCount } = await syncRoles(guild, interaction.channel);
      await interaction.editReply(`✅ **Sync complete!**\n- **${syncCount}** player(s) updated\n- **${noMatchCount}** Discord ID(s) not found in server\n\nGitHub Pages will redeploy in ~30 seconds.`);
    } catch (err) {
      await interaction.editReply(`❌ Sync failed: \`${err.message}\``);
    }
  }
});

// ── Message Commands ─────────────────────────────────────────────────
client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot) return;
  if (message.guildId !== process.env.GUILD_ID) return;

  const content = message.content.trim().toLowerCase();

  // ── !sync / /sync website ─────────────────────────────────────────
  if (content === '!sync' || content === '/sync website' || content === '/sync') {
    // Restrict to server admins / specific roles if needed
    const member = message.member;
    const isAdmin = member?.permissions.has('Administrator');
    if (!isAdmin) {
      await message.reply('❌ Only server administrators can trigger a sync.');
      return;
    }

    await message.reply('⚙️ Starting role sync with website database...');
    try {
      const guild = client.guilds.cache.get(process.env.GUILD_ID);
      const { syncCount, noMatchCount } = await syncRoles(guild, message.channel);
      await message.reply(`✅ **Sync complete!**\n- **${syncCount}** player(s) updated\n- **${noMatchCount}** Discord ID(s) not found in server\n\nGitHub Pages will redeploy in ~30 seconds.`);
    } catch (err) {
      await message.reply(`❌ Sync failed: \`${err.message}\``);
    }
  }

  // ── !syncstatus ─────────────────────────────────────────────────
  if (content === '!syncstatus') {
    const guild = client.guilds.cache.get(process.env.GUILD_ID);
    const memberCount = guild?.memberCount || '?';
    const roles       = config.roles.length;
    await message.reply(
      `📊 **EE Sync Bot Status**\n` +
      `- Guild members: **${memberCount}**\n` +
      `- Configured roles: **${roles}** (${config.roles.map(r=>r.name).join(', ')})\n` +
      `- Sync interval: **every ${config.sync_interval_months} month(s)**\n` +
      `- GitHub repo: \`${process.env.GITHUB_REPO}\`\n` +
      `- Branch: \`${process.env.GITHUB_BRANCH || 'main'}\``
    );
  }

  // ── !roleids ─────────────────────────────────────────────────
  if (content === '!roleids') {
    const member = message.member;
    const isAdmin = member?.permissions.has('Administrator');
    if (!isAdmin) {
      await message.reply('❌ Only server administrators can view role IDs.');
      return;
    }

    const guild = client.guilds.cache.get(process.env.GUILD_ID);
    if (!guild) {
      await message.reply('❌ Could not find the guild.');
      return;
    }

    const roles = [...guild.roles.cache.values()]
      .filter(r => r.name !== '@everyone')
      .sort((a, b) => b.position - a.position);

    const lines = roles.map(r => `\`${r.id}\` — **${r.name}**`).join('\n');
    const chunks = [];
    let current = '📋 **Server Role IDs** (paste these into config.json):\n\n';
    for (const line of lines.split('\n')) {
      if ((current + line + '\n').length > 1900) {
        chunks.push(current);
        current = '';
      }
      current += line + '\n';
    }
    if (current) chunks.push(current);

    for (const chunk of chunks) {
      await message.reply(chunk);
    }
  }

  // ── !help ───────────────────────────────────────────────────────
  if (content === '!help' || content === '/help') {
    await message.reply(
      `🤖 **Elemental Empire Sync Bot Commands:**\n\n` +
      `\`/sync website\` — Manually trigger a role sync (Slash Command & Admin only)\n` +
      `\`!sync\` — Manually trigger a role sync (Admin only)\n` +
      `\`!roleids\` — List all server role names and IDs (Admin only)\n` +
      `\`!syncstatus\` — View bot configuration and status\n` +
      `\`!help\` — Show this help message\n\n` +
      `_Auto-sync runs every ${config.sync_interval_months} month(s) automatically._`
    );
  }
});

// ── Error Handling ───────────────────────────────────────────────────
client.on('error', err => console.error('[Client Error]', err));
process.on('unhandledRejection', err => console.error('[Unhandled Rejection]', err));

// ── Login ────────────────────────────────────────────────────────────
if (!process.env.DISCORD_TOKEN) {
  console.error('ERROR: DISCORD_TOKEN is not set in .env file.');
  process.exit(1);
}
if (!process.env.GUILD_ID) {
  console.error('ERROR: GUILD_ID is not set in .env file.');
  process.exit(1);
}

client.login(process.env.DISCORD_TOKEN);
