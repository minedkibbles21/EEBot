// =====================================================================
// ee-discord-sync-bot / sync.js
// Core sync logic — auto-adds ALL Discord members with roles to registry
// =====================================================================

const xml2js   = require('xml2js');
const { fetchDatabase, pushDatabase } = require('./github');
const config   = require('./config.json');

/**
 * Returns the highest-priority role from config that a member has.
 * Priority 1 = highest. Returns null if no configured roles found.
 */
function getHighestRole(member) {
  const sorted = [...config.roles].sort((a, b) => a.priority - b.priority);
  for (const configRole of sorted) {
    if (member.roles.cache.has(configRole.id)) {
      return configRole;
    }
  }
  return null;
}

/**
 * Main sync function — called by the bot on !sync or cron schedule.
 * Fetches DB, auto-adds every member with a configured role, pushes to GitHub.
 */
async function syncRoles(guild, logChannel = null) {
  const log = (msg) => {
    console.log(msg);
    if (logChannel) logChannel.send(msg).catch(() => {});
  };

  log('⚙️ Starting role sync...');

  try {
    // Fetch all guild members
    await guild.members.fetch();

    // Get database from GitHub
    const { xmlContent, sha } = await fetchDatabase();

    // Parse existing players to preserve any custom notes
    const xmlObj = await xml2js.parseStringPromise(xmlContent, { explicitArray: true });
    const existingPlayers = xmlObj?.elemental_empire?.players?.[0]?.player || [];

    const notesMap = new Map();
    for (const p of existingPlayers) {
      const dId = Array.isArray(p.discord_id) ? p.discord_id[0] : p.discord_id;
      const notes = Array.isArray(p.notes) ? p.notes[0] : (p.notes || '');
      if (dId) notesMap.set(dId, notes);
    }

    // Build fresh player list from ALL guild members with a configured role
    const membersWithRoles = [];
    for (const member of guild.members.cache.values()) {
      if (member.user.bot) continue;
      const highestRole = getHighestRole(member);
      if (highestRole) {
        membersWithRoles.push({ member, highestRole });
      }
    }

    // Sort by role priority first (1 is highest), then alphabetically by name
    membersWithRoles.sort((a, b) => {
      const priDiff = a.highestRole.priority - b.highestRole.priority;
      if (priDiff !== 0) return priDiff;
      const aName = (a.member.nickname || a.member.user.username).toLowerCase();
      const bName = (b.member.nickname || b.member.user.username).toLowerCase();
      return aName.localeCompare(bName);
    });

    const newPlayers = [];
    let syncCount = 0;

    const escape = (str) => String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

    for (const { member, highestRole } of membersWithRoles) {
      const discUser  = escape(member.nickname || member.user.username);
      const discId    = member.id;
      const roleName  = escape(highestRole.name);
      const roleId    = highestRole.id;
      const notes     = escape(notesMap.get(discId) || '');

      newPlayers.push(
`    <player id="${discId}">
      <discord_username>${discUser}</discord_username>
      <discord_id>${discId}</discord_id>
      <highest_role_id>${roleId}</highest_role_id>
      <highest_role>${roleName}</highest_role>
      <notes>${notes}</notes>
    </player>`
      );
      syncCount++;
    }

    // Replace <players> block entirely
    let updatedXml = xmlContent.replace(
      /<players>[\s\S]*?<\/players>/,
      `<players>\n${newPlayers.join('\n')}\n  </players>`
    );

    // Keep <discord_roles> in sync with config.json
    const rolesXml = config.roles
      .sort((a, b) => a.priority - b.priority)
      .map(r =>
`    <role priority="${r.priority}" color="${r.color || '#6b7280'}">
      <name>${r.name}</name>
      <discord_id>${r.id}</discord_id>
    </role>`
      ).join('\n');

    updatedXml = updatedXml.replace(
      /<discord_roles>[\s\S]*?<\/discord_roles>/,
      `<discord_roles>\n${rolesXml}\n  </discord_roles>`
    );

    // Push updated XML back to GitHub
    await pushDatabase(updatedXml, sha, `[EE Bot] Auto-sync ${syncCount} member(s) — ${new Date().toISOString()}`);

    log(`\n✅ Sync complete! **${syncCount}** member(s) written to player registry.`);
    return { syncCount, noMatchCount: 0 };

  } catch (err) {
    const msg = `❌ Sync failed: ${err.message}`;
    log(msg);
    throw err;
  }
}

module.exports = { syncRoles };
