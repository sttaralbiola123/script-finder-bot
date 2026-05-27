require('dotenv').config();
const {
  Client, GatewayIntentBits, Events, Collection,
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  REST, Routes, SlashCommandBuilder,
} = require('discord.js');
const axios = require('axios');
const http = require('http');

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;

// ─── Register Slash Commands ──────────────────────────────────────────────────
const commands = [
  new SlashCommandBuilder()
    .setName('find')
    .setDescription('🔍 Maghanap ng Roblox script')
    .addStringOption(opt =>
      opt.setName('game').setDescription('Game name, Roblox link, o Game ID').setRequired(true))
    .addStringOption(opt =>
      opt.setName('site').setDescription('Saan ka maghahanap?').setRequired(true)
        .addChoices(
          { name: '📜 ScriptBlox', value: 'scriptblox' },
          { name: '📋 Pastebin', value: 'pastebin' },
          { name: '🌐 RawScript', value: 'rawscript' },
          { name: '🔎 All Sites', value: 'all' },
        )),
  new SlashCommandBuilder().setName('hotscripts').setDescription('🔥 Pinaka-popular na scripts ngayon'),
  new SlashCommandBuilder().setName('newscripts').setDescription('🆕 Pinakabagong scripts'),
  new SlashCommandBuilder().setName('botinfo').setDescription('ℹ️ Info tungkol sa bot'),
].map(c => c.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);
(async () => {
  try {
    await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
    console.log('✅ Slash commands registered!');
  } catch (err) {
    console.error('❌ Failed to register commands:', err.message);
  }
})();

// ─── Searchers ────────────────────────────────────────────────────────────────
function extractGameId(input) {
  const match = input.match(/roblox\.com\/games\/(\d+)/);
  if (match) return match[1];
  if (/^\d+$/.test(input.trim())) return input.trim();
  return null;
}

async function searchScriptBlox(query, max = 6) {
  try {
    const q = extractGameId(query) || query;
    const res = await axios.get(`https://scriptblox.com/api/script/search?q=${encodeURIComponent(q)}&max=${max}`, { timeout: 8000 });
    return (res.data?.result?.scripts || []).map(s => ({
      title: s.title || 'Untitled',
      url: `https://scriptblox.com/script/${s.slug}`,
      views: s.views || 0,
      likes: s.likeCount || 0,
      game: s.game?.name || 'Unknown',
      verified: s.verified || false,
      source: 'ScriptBlox', emoji: '📜', color: 0x5865F2,
    }));
  } catch { return []; }
}

async function searchPastebin(query) {
  if (!process.env.PASTEBIN_API_KEY) {
    return [{
      title: '⚠️ Pastebin API Key Missing',
      url: 'https://pastebin.com/doc_scraping_api',
      views: 0, game: 'N/A', source: 'Pastebin', emoji: '📋', color: 0x02ABE7,
      note: 'Set PASTEBIN_API_KEY sa Render environment variables.',
    }];
  }
  try {
    const res = await axios.get('https://scrape.pastebin.com/api_scrape_item_meta.php', { timeout: 8000 });
    return (res.data || [])
      .filter(p => p.title?.toLowerCase().includes(query.toLowerCase()))
      .slice(0, 5)
      .map(p => ({
        title: p.title || 'Untitled', url: `https://pastebin.com/${p.key}`,
        views: p.hits || 0, game: query, source: 'Pastebin', emoji: '📋', color: 0x02ABE7,
      }));
  } catch { return []; }
}

async function searchRawScript(query) {
  try {
    const res = await axios.get(`https://rawscripts.net/api/scripts?q=${encodeURIComponent(query)}&limit=5`, { timeout: 8000 });
    const scripts = res.data?.scripts || res.data || [];
    if (!Array.isArray(scripts)) return [];
    return scripts.map(s => ({
      title: s.title || s.name || 'Untitled', url: s.url || s.link || 'https://rawscripts.net',
      views: s.views || 0, game: s.game || query, source: 'RawScript', emoji: '🌐', color: 0x00C853,
    }));
  } catch { return []; }
}

async function getScriptBloxHot() {
  try {
    const res = await axios.get('https://scriptblox.com/api/script/fetch?page=1&max=6&orderBy=views', { timeout: 8000 });
    return (res.data?.result?.scripts || []).map(s => ({
      title: s.title || 'Untitled', url: `https://scriptblox.com/script/${s.slug}`,
      views: s.views || 0, likes: s.likeCount || 0, game: s.game?.name || 'Unknown',
      source: 'ScriptBlox', emoji: '🔥',
    }));
  } catch { return []; }
}

async function getScriptBloxNew() {
  try {
    const res = await axios.get('https://scriptblox.com/api/script/fetch?page=1&max=6&orderBy=date', { timeout: 8000 });
    return (res.data?.result?.scripts || []).map(s => ({
      title: s.title || 'Untitled', url: `https://scriptblox.com/script/${s.slug}`,
      views: s.views || 0, likes: s.likeCount || 0, game: s.game?.name || 'Unknown',
      source: 'ScriptBlox', emoji: '🆕',
    }));
  } catch { return []; }
}

// ─── Embeds ───────────────────────────────────────────────────────────────────
function buildResultsEmbed(results, query, page = 0, perPage = 3) {
  const start = page * perPage;
  const slice = results.slice(start, start + perPage);
  const totalPages = Math.ceil(results.length / perPage);

  const embed = new EmbedBuilder()
    .setColor(slice[0]?.color || 0x5865F2)
    .setTitle('╔══ 🔍 SCRIPT FINDER RESULTS ══╗')
    .setDescription(
      `> 🎮 **Query:** \`${query}\`\n` +
      `> 📦 **Found:** \`${results.length}\` scripts\n` +
      `> 📄 **Page:** \`${page + 1}/${totalPages}\``
    )
    .setFooter({ text: `Script Finder Bot • Page ${page + 1} of ${totalPages}` })
    .setTimestamp();

  slice.forEach((r, i) => {
    const num = start + i + 1;
    const badge = r.verified ? ' ✅' : '';
    const stats = [
      r.views ? `👁️ ${Number(r.views).toLocaleString()} views` : '',
      r.likes ? `❤️ ${Number(r.likes).toLocaleString()} likes` : '',
    ].filter(Boolean).join('  •  ');

    embed.addFields({
      name: `${r.emoji} #${num} — ${r.title}${badge}`,
      value:
        `🎮 **Game:** ${r.game}\n` +
        `🌐 **Source:** \`${r.source}\`\n` +
        (stats ? `📊 ${stats}\n` : '') +
        (r.note ? `⚠️ ${r.note}\n` : '') +
        `🔗 [**Click to View Script**](${r.url})`,
      inline: false,
    });
  });

  return embed;
}

function buildHotEmbed(results) {
  const embed = new EmbedBuilder()
    .setColor(0xFF4500).setTitle('╔══ 🔥 HOTTEST SCRIPTS RIGHT NOW ══╗')
    .setDescription('> Pinaka-popular na Roblox scripts ngayon!\n\u200B')
    .setFooter({ text: 'Script Finder Bot • ScriptBlox Top Scripts' }).setTimestamp();
  results.forEach((r, i) => {
    embed.addFields({
      name: `🔥 #${i + 1} — ${r.title}`,
      value: `🎮 **Game:** ${r.game}\n👁️ ${Number(r.views).toLocaleString()} views  •  ❤️ ${Number(r.likes || 0).toLocaleString()} likes\n🔗 [**View Script**](${r.url})`,
      inline: false,
    });
  });
  return embed;
}

function buildNewEmbed(results) {
  const embed = new EmbedBuilder()
    .setColor(0x00FF88).setTitle('╔══ 🆕 LATEST SCRIPTS ══╗')
    .setDescription('> Pinakabagong na-upload na Roblox scripts!\n\u200B')
    .setFooter({ text: 'Script Finder Bot • ScriptBlox New Scripts' }).setTimestamp();
  results.forEach((r, i) => {
    embed.addFields({
      name: `🆕 #${i + 1} — ${r.title}`,
      value: `🎮 **Game:** ${r.game}\n👁️ ${Number(r.views).toLocaleString()} views\n🔗 [**View Script**](${r.url})`,
      inline: false,
    });
  });
  return embed;
}

function buildNoResultsEmbed(query, site) {
  return new EmbedBuilder().setColor(0xFF0000).setTitle('❌ Walang Nakitang Script')
    .setDescription(
      `> 🎮 **Query:** \`${query}\`\n> 🌐 **Site:** \`${site}\`\n\n` +
      `**Tips:**\n• Subukan ang ibang keyword\n• Gamitin ang exact game name\n` +
      `• I-try ang \`All Sites\` option\n• I-paste ang Roblox game link`
    ).setFooter({ text: 'Script Finder Bot' }).setTimestamp();
}

function buildErrorEmbed(msg = 'May nangyaring error!') {
  return new EmbedBuilder().setColor(0xFF0000).setTitle('⚠️ Error')
    .setDescription(`> ${msg}`).setFooter({ text: 'Script Finder Bot' }).setTimestamp();
}

function buildInfoEmbed(client) {
  return new EmbedBuilder().setColor(0x5865F2).setTitle('╔══ 🤖 SCRIPT FINDER BOT ══╗')
    .setThumbnail(client.user.displayAvatarURL())
    .setDescription('> Ang pinaka-advanced na Roblox Script Finder bot sa Discord!\n\u200B')
    .addFields(
      { name: '📜 Supported Sites', value: '`ScriptBlox` • `Pastebin` • `RawScript`', inline: false },
      { name: '⚡ Commands', value: '`/find` • `/hotscripts` • `/newscripts` • `/botinfo`', inline: false },
      { name: '🏓 Ping', value: `\`${client.ws.ping}ms\``, inline: true },
      { name: '📦 Servers', value: `\`${client.guilds.cache.size}\``, inline: true },
      { name: '🔧 Version', value: '`v1.0.0`', inline: true },
    )
    .setFooter({ text: 'Made with ❤️ using discord.js v14' }).setTimestamp();
}

// ─── Buttons ──────────────────────────────────────────────────────────────────
function buildPaginationRow(page, totalPages, userId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`page_${userId}_first`).setLabel('⏮️').setStyle(ButtonStyle.Secondary).setDisabled(page === 0),
    new ButtonBuilder().setCustomId(`page_${userId}_prev`).setLabel('◀️ Prev').setStyle(ButtonStyle.Primary).setDisabled(page === 0),
    new ButtonBuilder().setCustomId(`page_${userId}_next`).setLabel('Next ▶️').setStyle(ButtonStyle.Primary).setDisabled(page >= totalPages - 1),
    new ButtonBuilder().setCustomId(`page_${userId}_last`).setLabel('⏭️').setStyle(ButtonStyle.Secondary).setDisabled(page >= totalPages - 1),
  );
}

function buildActionRow(results, page, perPage) {
  const slice = results.slice(page * perPage, page * perPage + perPage);
  const row = new ActionRowBuilder();
  slice.forEach((r, i) => {
    row.addComponents(
      new ButtonBuilder().setLabel(`#${page * perPage + i + 1} Open`).setStyle(ButtonStyle.Link).setURL(r.url).setEmoji(r.emoji || '🔗')
    );
  });
  row.addComponents(
    new ButtonBuilder().setCustomId('refresh_search').setLabel('🔄 Refresh').setStyle(ButtonStyle.Success)
  );
  return row;
}

// ─── Bot Client ───────────────────────────────────────────────────────────────
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const activeSearches = new Collection();

client.once(Events.ClientReady, () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  client.user.setActivity('/find <game> — Script Finder', { type: 3 });
});

client.on(Events.InteractionCreate, async interaction => {

  // ── Slash Commands ──────────────────────────────────────────────────────────
  if (interaction.isChatInputCommand()) {
    const { commandName } = interaction;

    if (commandName === 'find') {
      const query = interaction.options.getString('game');
      const site = interaction.options.getString('site');
      await interaction.deferReply();

      let results = [];
      try {
        if (site === 'scriptblox' || site === 'all') results.push(...await searchScriptBlox(query));
        if (site === 'pastebin' || site === 'all') results.push(...await searchPastebin(query));
        if (site === 'rawscript' || site === 'all') results.push(...await searchRawScript(query));

        if (!results.length) return interaction.editReply({ embeds: [buildNoResultsEmbed(query, site)] });

        const perPage = 3;
        const totalPages = Math.ceil(results.length / perPage);
        activeSearches.set(interaction.user.id, { results, query, page: 0, perPage });

        const components = totalPages > 1
          ? [buildPaginationRow(0, totalPages, interaction.user.id), buildActionRow(results, 0, perPage)]
          : [buildActionRow(results, 0, perPage)];

        await interaction.editReply({ embeds: [buildResultsEmbed(results, query, 0, perPage)], components });

      } catch (err) {
        console.error(err);
        await interaction.editReply({ embeds: [buildErrorEmbed('May nangyaring error sa paghahanap!')] });
      }
    }

    else if (commandName === 'hotscripts') {
      await interaction.deferReply();
      const results = await getScriptBloxHot();
      await interaction.editReply({
        embeds: [results.length ? buildHotEmbed(results) : buildErrorEmbed('Hindi ma-load ang hot scripts!')]
      });
    }

    else if (commandName === 'newscripts') {
      await interaction.deferReply();
      const results = await getScriptBloxNew();
      await interaction.editReply({
        embeds: [results.length ? buildNewEmbed(results) : buildErrorEmbed('Hindi ma-load ang new scripts!')]
      });
    }

    else if (commandName === 'botinfo') {
      await interaction.reply({ embeds: [buildInfoEmbed(client)] });
    }
  }

  // ── Buttons ─────────────────────────────────────────────────────────────────
  if (interaction.isButton()) {
    const userId = interaction.user.id;
    const session = activeSearches.get(userId);

    if (!session) return interaction.reply({
      embeds: [buildErrorEmbed('Session expired! Gamitin ulit ang `/find` command.')], ephemeral: true
    });

    const { results, query, perPage } = session;
    let { page } = session;
    const totalPages = Math.ceil(results.length / perPage);
    const id = interaction.customId;

    if (id === 'refresh_search') {
      // do nothing, just re-render
    } else if (id.includes('_first')) page = 0;
    else if (id.includes('_prev')) page = Math.max(0, page - 1);
    else if (id.includes('_next')) page = Math.min(totalPages - 1, page + 1);
    else if (id.includes('_last')) page = totalPages - 1;
    else return;

    activeSearches.set(userId, { results, query, page, perPage });
    await interaction.deferUpdate();

    const components = totalPages > 1
      ? [buildPaginationRow(page, totalPages, userId), buildActionRow(results, page, perPage)]
      : [buildActionRow(results, page, perPage)];

    await interaction.editReply({ embeds: [buildResultsEmbed(results, query, page, perPage)], components });
  }
});

client.on('error', err => console.error('[Client Error]', err));
process.on('unhandledRejection', err => console.error('[Unhandled Rejection]', err));

// ─── Keep Alive (Render free tier) ───────────────────────────────────────────
http.createServer((req, res) => { res.writeHead(200); res.end('Bot is alive! 🤖'); })
  .listen(process.env.PORT || 3000, () => console.log(`🌐 Keep-alive running on port ${process.env.PORT || 3000}`));

client.login(TOKEN);
              
