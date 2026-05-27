require('dotenv').config();

const {
  Client,
  GatewayIntentBits,
  Events,
  Collection,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  REST,
  Routes,
  SlashCommandBuilder,
} = require('discord.js');

const axios = require('axios');
const http = require('http');

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;

// ─────────────────────────────────────────────
// SLASH COMMANDS
// ─────────────────────────────────────────────
const commands = [
  new SlashCommandBuilder()
    .setName('find')
    .setDescription('🔍 Search Roblox scripts')
    .addStringOption(option =>
      option
        .setName('game')
        .setDescription('Game name, Roblox link, or Game ID')
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName('site')
        .setDescription('Select a source')
        .setRequired(true)
        .addChoices(
          { name: '📜 ScriptBlox', value: 'scriptblox' },
          { name: '📘 Rscripts', value: 'rscripts' },
          { name: '📄 ScriptPaste', value: 'scriptpaste' },
          { name: '🌍 All Sites', value: 'all' }
        )
    ),

  new SlashCommandBuilder()
    .setName('botinfo')
    .setDescription('🤖 Show bot information')

].map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);

(async () => {
  try {
    await rest.put(
      Routes.applicationCommands(CLIENT_ID),
      { body: commands }
    );

    console.log('✅ Slash commands registered!');
  } catch (error) {
    console.error(error);
  }
})();

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────
function extractGameId(input) {
  const match = input.match(/roblox\.com\/games\/(\d+)/);

  if (match) return match[1];

  if (/^\d+$/.test(input.trim())) {
    return input.trim();
  }

  return null;
}

// ─────────────────────────────────────────────
// SEARCH FUNCTIONS
// ─────────────────────────────────────────────
async function searchScriptBlox(query, max = 6) {
  try {
    const searchQuery = extractGameId(query) || query;

    const response = await axios.get(
      `https://scriptblox.com/api/script/search?q=${encodeURIComponent(searchQuery)}&max=${max}`,
      { timeout: 8000 }
    );

    return (response.data?.result?.scripts || []).map(script => ({
      title: script.title || 'Untitled',
      url: `https://scriptblox.com/script/${script.slug}`,
      views: script.views || 0,
      likes: script.likeCount || 0,
      game: script.game?.name || 'Unknown',
      verified: script.verified || false,
      source: 'ScriptBlox',
      emoji: '📜',
      color: 0x5865F2,
    }));

  } catch {
    return [];
  }
}

async function searchRscripts(query) {
  try {
    const response = await axios.get(
      `https://rscripts.net/api/v2/scripts?search=${encodeURIComponent(query)}`,
      { timeout: 8000 }
    );

    const scripts = response.data?.scripts || [];

    return scripts.slice(0, 5).map(script => ({
      title: script.title || 'Untitled',
      url: script.slug
        ? `https://rscripts.net/script/${script.slug}`
        : 'https://rscripts.net',
      views: script.views || 0,
      likes: script.likes || 0,
      game: script.game?.name || query,
      source: 'Rscripts',
      emoji: '📘',
      color: 0x3498DB,
    }));

  } catch {
    return [];
  }
}

async function searchScriptPaste(query) {
  try {
    const response = await axios.get(
      `https://scriptpastebin.com/api/search?q=${encodeURIComponent(query)}`,
      { timeout: 8000 }
    );

    const scripts = response.data?.results || [];

    return scripts.slice(0, 5).map(script => ({
      title: script.title || 'Untitled',
      url: script.url || 'https://scriptpastebin.com',
      views: script.views || 0,
      game: query,
      source: 'ScriptPaste',
      emoji: '📄',
      color: 0xE67E22,
    }));

  } catch {
    return [];
  }
}

// ─────────────────────────────────────────────
// EMBEDS
// ─────────────────────────────────────────────
function buildResultsEmbed(results, query, page = 0, perPage = 3) {
  const start = page * perPage;
  const currentResults = results.slice(start, start + perPage);
  const totalPages = Math.ceil(results.length / perPage);

  const embed = new EmbedBuilder()
    .setColor(currentResults[0]?.color || 0x5865F2)
    .setAuthor({
      name: 'Script Finder',
      iconURL: 'https://cdn-icons-png.flaticon.com/512/5968/5968705.png'
    })
    .setTitle('🔍 Roblox Script Results')
    .setDescription(
      [
        `🎮 **Search:** \`${query}\``,
        `📦 **Results:** \`${results.length}\``,
        `📄 **Page:** \`${page + 1}/${totalPages}\``,
      ].join('\n')
    )
    .setThumbnail(
      'https://cdn-icons-png.flaticon.com/512/732/732212.png'
    )
    .setFooter({
      text: '✨ Script Finder Bot',
    })
    .setTimestamp();

  currentResults.forEach((result, index) => {
    const number = start + index + 1;
    const verified = result.verified ? ' ✅ Verified' : '';

    embed.addFields({
      name: `${result.emoji} ${number}. ${result.title}${verified}`,
      value:
        `> 🎮 **Game:** ${result.game}\n` +
        `> 🌐 **Source:** ${result.source}\n` +
        `> 👁️ **Views:** ${Number(result.views).toLocaleString()}\n` +
        (result.likes
          ? `> ❤️ **Likes:** ${Number(result.likes).toLocaleString()}\n`
          : '') +
        `> 🔗 [Open Script](${result.url})`,
      inline: false,
    });
  });

  return embed;
}

function buildNoResultsEmbed(query, site) {
  return new EmbedBuilder()
    .setColor(0xED4245)
    .setTitle('❌ No Scripts Found')
    .setDescription(
      `No results found for:\n\n` +
      `🎮 **Query:** \`${query}\`\n` +
      `🌐 **Source:** \`${site}\``
    )
    .addFields({
      name: '💡 Suggestions',
      value:
        '• Try another keyword\n' +
        '• Use exact game name\n' +
        '• Try "All Sites"\n' +
        '• Use Roblox game link',
    })
    .setFooter({
      text: 'Script Finder Bot',
    })
    .setTimestamp();
}

function buildErrorEmbed(message = 'Something went wrong.') {
  return new EmbedBuilder()
    .setColor(0xED4245)
    .setTitle('⚠️ Error')
    .setDescription(`> ${message}`)
    .setTimestamp();
}

function buildInfoEmbed(client) {
  return new EmbedBuilder()
    .setColor(0x5865F2)
    .setAuthor({
      name: 'Script Finder',
      iconURL: client.user.displayAvatarURL()
    })
    .setTitle('🤖 Bot Information')
    .setDescription(
      'Advanced Roblox Script Finder for Discord.'
    )
    .addFields(
      {
        name: '📜 Supported Sources',
        value: '`ScriptBlox`\n`Rscripts`\n`ScriptPaste`',
        inline: true,
      },
      {
        name: '⚡ Commands',
        value: '`/find`\n`/botinfo`',
        inline: true,
      },
      {
        name: '📡 Ping',
        value: `\`${client.ws.ping}ms\``,
        inline: true,
      },
      {
        name: '📦 Servers',
        value: `\`${client.guilds.cache.size}\``,
        inline: true,
      },
      {
        name: '👥 Users',
        value: `\`${client.users.cache.size}\``,
        inline: true,
      },
      {
        name: '🔧 Version',
        value: '`v2.0.0`',
        inline: true,
      }
    )
    .setThumbnail(client.user.displayAvatarURL())
    .setImage(
      'https://media.discordapp.net/attachments/111111/banner.png'
    )
    .setFooter({
      text: 'Made with discord.js v14'
    })
    .setTimestamp();
}

// ─────────────────────────────────────────────
// BUTTONS
// ─────────────────────────────────────────────
function buildPaginationRow(page, totalPages, userId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`page_${userId}_first`)
      .setEmoji('⏮️')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page === 0),

    new ButtonBuilder()
      .setCustomId(`page_${userId}_prev`)
      .setEmoji('⬅️')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(page === 0),

    new ButtonBuilder()
      .setCustomId(`page_${userId}_next`)
      .setEmoji('➡️')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(page >= totalPages - 1),

    new ButtonBuilder()
      .setCustomId(`page_${userId}_last`)
      .setEmoji('⏭️')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page >= totalPages - 1)
  );
}

function buildActionRow(results, page, perPage) {
  const currentResults = results.slice(
    page * perPage,
    page * perPage + perPage
  );

  const row = new ActionRowBuilder();

  currentResults.forEach((result, index) => {
    row.addComponents(
      new ButtonBuilder()
        .setLabel(`Open #${page * perPage + index + 1}`)
        .setEmoji(result.emoji)
        .setStyle(ButtonStyle.Link)
        .setURL(result.url)
    );
  });

  return row;
}

// ─────────────────────────────────────────────
// CLIENT
// ─────────────────────────────────────────────
const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const activeSearches = new Collection();

client.once(Events.ClientReady, () => {
  console.log(`✅ Logged in as ${client.user.tag}`);

  client.user.setActivity('/find scripts', {
    type: 3
  });
});

// ─────────────────────────────────────────────
// INTERACTIONS
// ─────────────────────────────────────────────
client.on(Events.InteractionCreate, async interaction => {

  // COMMANDS
  if (interaction.isChatInputCommand()) {
    const { commandName } = interaction;

    // /find
    if (commandName === 'find') {
      const query = interaction.options.getString('game');
      const site = interaction.options.getString('site');

      await interaction.deferReply();

      let results = [];

      try {
        if (site === 'scriptblox' || site === 'all') {
          results.push(...await searchScriptBlox(query));
        }

        if (site === 'rscripts' || site === 'all') {
          results.push(...await searchRscripts(query));
        }

        if (site === 'scriptpaste' || site === 'all') {
          results.push(...await searchScriptPaste(query));
        }

        if (!results.length) {
          return interaction.editReply({
            embeds: [buildNoResultsEmbed(query, site)]
          });
        }

        const perPage = 3;
        const totalPages = Math.ceil(results.length / perPage);

        activeSearches.set(interaction.user.id, {
          results,
          query,
          page: 0,
          perPage,
        });

        const components = totalPages > 1
          ? [
              buildPaginationRow(
                0,
                totalPages,
                interaction.user.id
              ),
              buildActionRow(results, 0, perPage)
            ]
          : [
              buildActionRow(results, 0, perPage)
            ];

        await interaction.editReply({
          embeds: [
            buildResultsEmbed(results, query, 0, perPage)
          ],
          components,
        });

      } catch (error) {
        console.error(error);

        await interaction.editReply({
          embeds: [
            buildErrorEmbed(
              'An error occurred while searching.'
            )
          ]
        });
      }
    }

    // /botinfo
    if (commandName === 'botinfo') {
      await interaction.reply({
        embeds: [buildInfoEmbed(client)]
      });
    }
  }

  // BUTTONS
  if (interaction.isButton()) {
    const userId = interaction.user.id;
    const session = activeSearches.get(userId);

    if (!session) {
      return interaction.reply({
        embeds: [
          buildErrorEmbed(
            'Session expired. Use `/find` again.'
          )
        ],
        ephemeral: true,
      });
    }

    const { results, query, perPage } = session;

    let { page } = session;

    const totalPages = Math.ceil(results.length / perPage);

    const id = interaction.customId;

    if (id.includes('_first')) {
      page = 0;

    } else if (id.includes('_prev')) {
      page = Math.max(0, page - 1);

    } else if (id.includes('_next')) {
      page = Math.min(totalPages - 1, page + 1);

    } else if (id.includes('_last')) {
      page = totalPages - 1;
    }

    activeSearches.set(userId, {
      results,
      query,
      page,
      perPage,
    });

    await interaction.deferUpdate();

    const components = totalPages > 1
      ? [
          buildPaginationRow(page, totalPages, userId),
          buildActionRow(results, page, perPage)
        ]
      : [
          buildActionRow(results, page, perPage)
        ];

    await interaction.editReply({
      embeds: [
        buildResultsEmbed(results, query, page, perPage)
      ],
      components,
    });
  }
});

// ─────────────────────────────────────────────
// ERROR HANDLING
// ─────────────────────────────────────────────
client.on('error', console.error);

process.on('unhandledRejection', console.error);

// ─────────────────────────────────────────────
// KEEP ALIVE
// ─────────────────────────────────────────────
http.createServer((req, res) => {
  res.writeHead(200);
  res.end('Bot is alive! 🤖');
}).listen(
  process.env.PORT || 3000,
  () => {
    console.log(
      `🌐 Keep alive running on port ${process.env.PORT || 3000}`
    );
  }
);

// ─────────────────────────────────────────────
// LOGIN
// ─────────────────────────────────────────────
client.login(TOKEN);
