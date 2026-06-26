import {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Events,
  REST,
  Routes,
  SlashCommandBuilder,
  type Interaction,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
} from "discord.js";
import { db, keysTable, usersTable, scriptsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { logger } from "../lib/logger";
import { log } from "../lib/audit";
import { generateKey } from "../lib/keygen";

const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const OWNER_DISCORD_ID = process.env.OWNER_DISCORD_ID;

async function isAdmin(discordId: string): Promise<boolean> {
  if (OWNER_DISCORD_ID && discordId === OWNER_DISCORD_ID) return true;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
  return user ? (user.role === "admin" || user.role === "owner") : false;
}

const commands = [
  new SlashCommandBuilder()
    .setName("panel")
    .setDescription("Open the KeyAuth script management panel"),

  new SlashCommandBuilder()
    .setName("redeem")
    .setDescription("Redeem a license key and link it to your Discord account")
    .addStringOption(opt =>
      opt.setName("key").setDescription("Your license key (e.g. KEY-XXXXXXXX-XXXXXXXX-XXXXXXXX)").setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("key")
    .setDescription("View your active license key(s)"),

  new SlashCommandBuilder()
    .setName("resethwid")
    .setDescription("Reset your hardware ID lock (24h cooldown)"),

  new SlashCommandBuilder()
    .setName("stats")
    .setDescription("View your KeyAuth account statistics"),

  new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Check if the KeyAuth bot is online"),

  new SlashCommandBuilder()
    .setName("addkey")
    .setDescription("[Admin] Generate one or more license keys")
    .addStringOption(opt =>
      opt.setName("script").setDescription("Script slug to bind keys to").setRequired(true)
    )
    .addIntegerOption(opt =>
      opt.setName("count").setDescription("Number of keys to generate (1–50, default: 1)").setMinValue(1).setMaxValue(50)
    )
    .addIntegerOption(opt =>
      opt.setName("days").setDescription("Expiry in days from now (omit for never)")
    )
    .addStringOption(opt =>
      opt.setName("note").setDescription("Optional note to attach to the key(s)")
    ),

  new SlashCommandBuilder()
    .setName("revokekey")
    .setDescription("[Admin] Revoke (disable) a license key")
    .addStringOption(opt =>
      opt.setName("key").setDescription("The license key to revoke").setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("lookup")
    .setDescription("[Admin] Look up all keys belonging to a Discord user")
    .addUserOption(opt =>
      opt.setName("user").setDescription("Discord user to look up").setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("ban")
    .setDescription("[Admin] Ban a user from KeyAuth")
    .addUserOption(opt =>
      opt.setName("user").setDescription("Discord user to ban").setRequired(true)
    )
    .addStringOption(opt =>
      opt.setName("reason").setDescription("Reason for the ban")
    ),

  new SlashCommandBuilder()
    .setName("unban")
    .setDescription("[Admin] Unban a user from KeyAuth")
    .addUserOption(opt =>
      opt.setName("user").setDescription("Discord user to unban").setRequired(true)
    ),
].map(cmd => cmd.toJSON());

export function startBot(): void {
  if (!BOT_TOKEN || !CLIENT_ID) {
    logger.warn("DISCORD_BOT_TOKEN or DISCORD_CLIENT_ID not set — bot will not start");
    return;
  }

  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  const rest = new REST({ version: "10" }).setToken(BOT_TOKEN);
  rest
    .put(Routes.applicationCommands(CLIENT_ID), { body: commands })
    .then(() => logger.info(`Registered ${commands.length} slash commands`))
    .catch(err => logger.error({ err }, "Failed to register slash commands"));

  client.once(Events.ClientReady, (c) => {
    logger.info({ tag: c.user.tag }, "Discord bot ready");
  });

  client.on(Events.InteractionCreate, async (interaction: Interaction) => {
    try {
      if (interaction.isChatInputCommand()) {
        await handleCommand(interaction);
      } else if (interaction.isButton()) {
        await handleButton(interaction as ButtonInteraction);
      }
    } catch (err) {
      logger.error({ err }, "Unhandled interaction error");
      try {
        if (interaction.isRepliable()) {
          const msg = { content: "❌ An unexpected error occurred. Please try again.", ephemeral: true };
          if ((interaction as { replied?: boolean }).replied || (interaction as { deferred?: boolean }).deferred) {
            return;
          }
          await interaction.reply(msg);
        }
      } catch {}
    }
  });

  client.login(BOT_TOKEN).catch(err => logger.error({ err }, "Failed to login Discord bot"));
}

async function handleCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const { commandName } = interaction;
  const discordId = interaction.user.id;

  switch (commandName) {
    case "ping": {
      const uptime = process.uptime();
      const h = Math.floor(uptime / 3600);
      const m = Math.floor((uptime % 3600) / 60);
      const s = Math.floor(uptime % 60);
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setTitle("🟢 KeyAuth is Online")
            .setColor(0x00d4aa)
            .addFields(
              { name: "Latency", value: `${Date.now() - interaction.createdTimestamp}ms`, inline: true },
              { name: "Uptime", value: `${h}h ${m}m ${s}s`, inline: true },
            )
            .setTimestamp(),
        ],
        ephemeral: true,
      });
      break;
    }

    case "panel": {
      const embed = new EmbedBuilder()
        .setTitle("🔑 KeyAuth — Script Panel")
        .setDescription(
          "Manage your access with the buttons below.\n\n" +
          "**🔑 Redeem Key** — Link a license key to your account\n" +
          "**📜 Get Script** — Retrieve your active script key\n" +
          "**🔄 Reset HWID** — Reset your hardware lock (24h cooldown)\n" +
          "**📊 My Stats** — View your usage statistics"
        )
        .setColor(0x00d4aa)
        .setFooter({ text: "KeyAuth • Industrial-grade script security" })
        .setTimestamp();

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId("redeem_key").setLabel("Redeem Key").setStyle(ButtonStyle.Primary).setEmoji("🔑"),
        new ButtonBuilder().setCustomId("get_script").setLabel("Get Script").setStyle(ButtonStyle.Secondary).setEmoji("📜"),
        new ButtonBuilder().setCustomId("reset_hwid").setLabel("Reset HWID").setStyle(ButtonStyle.Danger).setEmoji("🔄"),
        new ButtonBuilder().setCustomId("my_stats").setLabel("My Stats").setStyle(ButtonStyle.Secondary).setEmoji("📊"),
      );

      await interaction.reply({ embeds: [embed], components: [row] });
      break;
    }

    case "redeem": {
      await interaction.deferReply({ ephemeral: true });
      const keyValue = interaction.options.getString("key", true).trim().toUpperCase();

      const [key] = await db.select().from(keysTable).where(eq(keysTable.key, keyValue));
      if (!key) {
        await interaction.editReply({ content: "❌ That key doesn't exist. Double-check for typos." });
        return;
      }
      if (!key.active) {
        await interaction.editReply({ content: "❌ That key is disabled or revoked." });
        return;
      }
      if (key.expiresAt && key.expiresAt < new Date()) {
        await interaction.editReply({ content: "❌ That key has expired." });
        return;
      }
      if (key.userId !== null) {
        const [owner] = await db.select().from(usersTable).where(eq(usersTable.id, key.userId));
        if (owner?.discordId === discordId) {
          await interaction.editReply({ content: "✅ That key is already linked to your account!" });
          return;
        }
        await interaction.editReply({ content: "❌ That key has already been redeemed by another user." });
        return;
      }

      let [user] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
      if (!user) {
        const isOwner = OWNER_DISCORD_ID && discordId === OWNER_DISCORD_ID;
        const [newUser] = await db.insert(usersTable).values({
          discordId,
          username: interaction.user.username,
          avatar: interaction.user.avatar,
          role: isOwner ? "owner" : "user",
          banned: false,
        }).returning();
        user = newUser;
      }

      if (user.banned) {
        await interaction.editReply({ content: "❌ Your account has been banned from KeyAuth." });
        return;
      }

      await db.update(keysTable).set({ userId: user.id }).where(eq(keysTable.id, key.id));
      await log({ action: "key.redeemed", userId: user.id, username: user.username, keyId: key.id, keyValue: key.key, metadata: { via: "discord_bot" } });

      const expiry = key.expiresAt ? `<t:${Math.floor(key.expiresAt.getTime() / 1000)}:R>` : "Never";
      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setTitle("✅ Key Redeemed!")
            .setColor(0x00d4aa)
            .setDescription("Your key has been linked to your Discord account.")
            .addFields(
              { name: "Key", value: `\`${key.key}\``, inline: false },
              { name: "Expires", value: expiry, inline: true },
              { name: "Tip", value: "Use `/key` to retrieve it any time.", inline: false },
            )
            .setTimestamp(),
        ],
      });
      break;
    }

    case "key": {
      await interaction.deferReply({ ephemeral: true });
      const [user] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
      if (!user) {
        await interaction.editReply({ content: "No account found. Use `/redeem <key>` to get started." });
        return;
      }
      const keys = await db.select().from(keysTable).where(and(eq(keysTable.userId, user.id), eq(keysTable.active, true)));
      if (!keys.length) {
        await interaction.editReply({ content: "No active keys on your account. Use `/redeem <key>` to link one." });
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle("📜 Your License Keys")
        .setColor(0x00d4aa)
        .setTimestamp();

      for (const key of keys.slice(0, 5)) {
        const expiry = key.expiresAt ? `<t:${Math.floor(key.expiresAt.getTime() / 1000)}:R>` : "Never";
        const uses = key.maxUses ? `${key.uses}/${key.maxUses}` : String(key.uses);
        embed.addFields({
          name: `\`${key.key}\``,
          value: `Uses: **${uses}** • Expires: **${expiry}**${key.note ? ` • ${key.note}` : ""}`,
          inline: false,
        });
      }

      if (keys.length > 5) {
        embed.setFooter({ text: `Showing 5 of ${keys.length} active keys` });
      }

      await interaction.editReply({ embeds: [embed] });
      break;
    }

    case "resethwid": {
      await interaction.deferReply({ ephemeral: true });
      const [user] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
      if (!user) {
        await interaction.editReply({ content: "No account found. Use `/redeem <key>` to get started." });
        return;
      }
      const keys = await db.select().from(keysTable).where(and(eq(keysTable.userId, user.id), eq(keysTable.active, true)));
      if (!keys.length) {
        await interaction.editReply({ content: "No active keys found on your account." });
        return;
      }
      const key = keys[0];
      const cooldownMs = 24 * 60 * 60 * 1000;
      if (key.hwidResetAt && Date.now() - key.hwidResetAt.getTime() < cooldownMs) {
        const nextReset = new Date(key.hwidResetAt.getTime() + cooldownMs);
        await interaction.editReply({
          content: `⏳ HWID reset is on cooldown. You can reset again <t:${Math.floor(nextReset.getTime() / 1000)}:R>.`,
        });
        return;
      }
      await db.update(keysTable)
        .set({ hwid: null, hwidResetCount: (key.hwidResetCount ?? 0) + 1, hwidResetAt: new Date() })
        .where(eq(keysTable.id, key.id));
      await log({ action: "hwid.reset", userId: user.id, username: user.username, keyId: key.id, keyValue: key.key, metadata: { via: "discord_bot" } });
      await interaction.editReply({ content: "✅ Your HWID has been reset. Your key will lock to your next device automatically." });
      break;
    }

    case "stats": {
      await interaction.deferReply({ ephemeral: true });
      const [user] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
      if (!user) {
        await interaction.editReply({ content: "No account found. Use `/redeem <key>` to get started." });
        return;
      }
      const keys = await db.select().from(keysTable).where(eq(keysTable.userId, user.id));
      const totalUses = keys.reduce((sum, k) => sum + k.uses, 0);
      const activeKeys = keys.filter(k => k.active).length;
      const hwidResets = keys.reduce((sum, k) => sum + k.hwidResetCount, 0);

      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setTitle(`📊 Stats — ${user.username}`)
            .setColor(0x00d4aa)
            .addFields(
              { name: "Total Keys", value: String(keys.length), inline: true },
              { name: "Active Keys", value: String(activeKeys), inline: true },
              { name: "Total Uses", value: String(totalUses), inline: true },
              { name: "HWID Resets", value: String(hwidResets), inline: true },
              { name: "Role", value: user.role.charAt(0).toUpperCase() + user.role.slice(1), inline: true },
              { name: "Member Since", value: `<t:${Math.floor(user.createdAt.getTime() / 1000)}:D>`, inline: true },
            )
            .setTimestamp(),
        ],
      });
      break;
    }

    case "addkey": {
      await interaction.deferReply({ ephemeral: true });
      if (!(await isAdmin(discordId))) {
        await interaction.editReply({ content: "❌ You don't have permission to use this command." });
        return;
      }
      const scriptSlug = interaction.options.getString("script", true);
      const count = interaction.options.getInteger("count") ?? 1;
      const days = interaction.options.getInteger("days");
      const note = interaction.options.getString("note");

      const [script] = await db.select().from(scriptsTable).where(eq(scriptsTable.slug, scriptSlug));
      if (!script) {
        await interaction.editReply({ content: `❌ No script found with slug \`${scriptSlug}\`. Check the slug in your dashboard.` });
        return;
      }

      const expiresAt = days ? new Date(Date.now() + days * 24 * 60 * 60 * 1000) : null;
      const generatedKeys: string[] = [];

      for (let i = 0; i < count; i++) {
        const keyValue = generateKey();
        await db.insert(keysTable).values({
          key: keyValue,
          scriptId: script.id,
          note: note ?? null,
          expiresAt,
          active: true,
        });
        generatedKeys.push(keyValue);
      }

      const [adminUser] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
      await log({
        action: "key.created",
        userId: adminUser?.id,
        username: adminUser?.username ?? interaction.user.username,
        metadata: { count, scriptSlug, via: "discord_bot" },
      });

      const keyList = generatedKeys.map(k => `\`${k}\``).join("\n");
      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setTitle(`✅ ${count} Key${count > 1 ? "s" : ""} Generated`)
            .setColor(0x00d4aa)
            .setDescription(keyList.length > 3900 ? keyList.substring(0, 3900) + "\n..." : keyList)
            .addFields(
              { name: "Script", value: script.name, inline: true },
              { name: "Expires", value: days ? `In ${days} day${days !== 1 ? "s" : ""}` : "Never", inline: true },
            )
            .setTimestamp(),
        ],
      });
      break;
    }

    case "revokekey": {
      await interaction.deferReply({ ephemeral: true });
      if (!(await isAdmin(discordId))) {
        await interaction.editReply({ content: "❌ You don't have permission to use this command." });
        return;
      }
      const keyValue = interaction.options.getString("key", true).trim().toUpperCase();
      const [key] = await db.select().from(keysTable).where(eq(keysTable.key, keyValue));
      if (!key) {
        await interaction.editReply({ content: `❌ Key \`${keyValue}\` not found.` });
        return;
      }
      await db.update(keysTable).set({ active: false }).where(eq(keysTable.id, key.id));
      const [adminUser] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
      await log({ action: "key.revoked", userId: adminUser?.id, username: adminUser?.username, keyId: key.id, keyValue: key.key });
      await interaction.editReply({ content: `✅ Key \`${key.key}\` has been revoked and is now inactive.` });
      break;
    }

    case "lookup": {
      await interaction.deferReply({ ephemeral: true });
      if (!(await isAdmin(discordId))) {
        await interaction.editReply({ content: "❌ You don't have permission to use this command." });
        return;
      }
      const targetUser = interaction.options.getUser("user", true);
      const [dbUser] = await db.select().from(usersTable).where(eq(usersTable.discordId, targetUser.id));
      if (!dbUser) {
        await interaction.editReply({ content: `❌ No KeyAuth account found for <@${targetUser.id}>.` });
        return;
      }
      const keys = await db.select().from(keysTable).where(eq(keysTable.userId, dbUser.id));
      const activeKeys = keys.filter(k => k.active).length;
      const totalUses = keys.reduce((sum, k) => sum + k.uses, 0);

      const embed = new EmbedBuilder()
        .setTitle(`🔍 Lookup — ${dbUser.username}`)
        .setColor(dbUser.banned ? 0xff4444 : 0x00d4aa)
        .addFields(
          { name: "Discord", value: `<@${dbUser.discordId}>`, inline: true },
          { name: "Role", value: dbUser.role.charAt(0).toUpperCase() + dbUser.role.slice(1), inline: true },
          { name: "Status", value: dbUser.banned ? "🔴 Banned" : "🟢 Active", inline: true },
          { name: "Total Keys", value: String(keys.length), inline: true },
          { name: "Active Keys", value: String(activeKeys), inline: true },
          { name: "Total Uses", value: String(totalUses), inline: true },
          { name: "Member Since", value: `<t:${Math.floor(dbUser.createdAt.getTime() / 1000)}:D>`, inline: true },
        )
        .setTimestamp();

      if (keys.length > 0) {
        const keyList = keys.slice(0, 8)
          .map(k => `${k.active ? "🟢" : "🔴"} \`${k.key}\` — ${k.uses} uses`)
          .join("\n");
        embed.addFields({ name: `Keys (${keys.length} total)`, value: keyList, inline: false });
      }

      await interaction.editReply({ embeds: [embed] });
      break;
    }

    case "ban": {
      await interaction.deferReply({ ephemeral: true });
      if (!(await isAdmin(discordId))) {
        await interaction.editReply({ content: "❌ You don't have permission to use this command." });
        return;
      }
      const targetUser = interaction.options.getUser("user", true);
      const reason = interaction.options.getString("reason") ?? "No reason provided";
      const [dbUser] = await db.select().from(usersTable).where(eq(usersTable.discordId, targetUser.id));
      if (!dbUser) {
        await interaction.editReply({ content: `❌ No KeyAuth account found for <@${targetUser.id}>.` });
        return;
      }
      if (dbUser.role === "owner") {
        await interaction.editReply({ content: "❌ You cannot ban the owner." });
        return;
      }
      await db.update(usersTable).set({ banned: true }).where(eq(usersTable.id, dbUser.id));
      const [adminUser] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
      await log({
        action: "user.banned",
        userId: adminUser?.id,
        username: adminUser?.username,
        metadata: { targetDiscordId: targetUser.id, targetUsername: dbUser.username, reason },
      });
      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setTitle("🔨 User Banned")
            .setColor(0xff4444)
            .addFields(
              { name: "User", value: `${dbUser.username} (<@${dbUser.discordId}>)`, inline: false },
              { name: "Reason", value: reason, inline: false },
            )
            .setTimestamp(),
        ],
      });
      break;
    }

    case "unban": {
      await interaction.deferReply({ ephemeral: true });
      if (!(await isAdmin(discordId))) {
        await interaction.editReply({ content: "❌ You don't have permission to use this command." });
        return;
      }
      const targetUser = interaction.options.getUser("user", true);
      const [dbUser] = await db.select().from(usersTable).where(eq(usersTable.discordId, targetUser.id));
      if (!dbUser) {
        await interaction.editReply({ content: `❌ No KeyAuth account found for <@${targetUser.id}>.` });
        return;
      }
      await db.update(usersTable).set({ banned: false }).where(eq(usersTable.id, dbUser.id));
      const [adminUser] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
      await log({
        action: "user.unbanned",
        userId: adminUser?.id,
        username: adminUser?.username,
        metadata: { targetDiscordId: targetUser.id, targetUsername: dbUser.username },
      });
      await interaction.editReply({ content: `✅ **${dbUser.username}** has been unbanned and can now use KeyAuth again.` });
      break;
    }
  }
}

async function handleButton(btn: ButtonInteraction): Promise<void> {
  const discordId = btn.user.id;

  switch (btn.customId) {
    case "redeem_key": {
      await btn.reply({
        content: "To redeem a key, use the slash command:\n```\n/redeem key:YOUR-KEY-HERE\n```",
        ephemeral: true,
      });
      break;
    }

    case "get_script": {
      await btn.deferReply({ ephemeral: true });
      const [user] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
      if (!user) {
        await btn.editReply({ content: "No account found. Use `/redeem <key>` to get started." });
        return;
      }
      const keys = await db.select().from(keysTable).where(and(eq(keysTable.userId, user.id), eq(keysTable.active, true)));
      if (!keys.length) {
        await btn.editReply({ content: "No active keys on your account. Use `/redeem <key>` to link one." });
        return;
      }
      const key = keys[0];
      await btn.editReply({
        embeds: [
          new EmbedBuilder()
            .setTitle("📜 Your License Key")
            .setColor(0x00d4aa)
            .setDescription(`\`\`\`\n${key.key}\n\`\`\``)
            .addFields({ name: "Uses", value: String(key.uses), inline: true })
            .setFooter({ text: "Keep this key private! Do not share it." })
            .setTimestamp(),
        ],
      });
      break;
    }

    case "reset_hwid": {
      await btn.deferReply({ ephemeral: true });
      const [user] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
      if (!user) {
        await btn.editReply({ content: "No account found. Use `/redeem <key>` to get started." });
        return;
      }
      const keys = await db.select().from(keysTable).where(and(eq(keysTable.userId, user.id), eq(keysTable.active, true)));
      if (!keys.length) {
        await btn.editReply({ content: "No active keys found on your account." });
        return;
      }
      const key = keys[0];
      const cooldownMs = 24 * 60 * 60 * 1000;
      if (key.hwidResetAt && Date.now() - key.hwidResetAt.getTime() < cooldownMs) {
        const nextReset = new Date(key.hwidResetAt.getTime() + cooldownMs);
        await btn.editReply({ content: `⏳ HWID reset is on cooldown. You can reset again <t:${Math.floor(nextReset.getTime() / 1000)}:R>.` });
        return;
      }
      await db.update(keysTable)
        .set({ hwid: null, hwidResetCount: (key.hwidResetCount ?? 0) + 1, hwidResetAt: new Date() })
        .where(eq(keysTable.id, key.id));
      await log({ action: "hwid.reset", userId: user.id, username: user.username, keyId: key.id, keyValue: key.key });
      await btn.editReply({ content: "✅ Your HWID has been reset. Your key will lock to your next device automatically." });
      break;
    }

    case "my_stats": {
      await btn.deferReply({ ephemeral: true });
      const [user] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
      if (!user) {
        await btn.editReply({ content: "No account found. Use `/redeem <key>` to get started." });
        return;
      }
      const keys = await db.select().from(keysTable).where(eq(keysTable.userId, user.id));
      const totalUses = keys.reduce((sum, k) => sum + k.uses, 0);
      const activeKeys = keys.filter(k => k.active).length;
      const hwidResets = keys.reduce((sum, k) => sum + k.hwidResetCount, 0);

      await btn.editReply({
        embeds: [
          new EmbedBuilder()
            .setTitle(`📊 Stats — ${user.username}`)
            .setColor(0x00d4aa)
            .addFields(
              { name: "Total Keys", value: String(keys.length), inline: true },
              { name: "Active Keys", value: String(activeKeys), inline: true },
              { name: "Total Uses", value: String(totalUses), inline: true },
              { name: "HWID Resets", value: String(hwidResets), inline: true },
            )
            .setTimestamp(),
        ],
      });
      break;
    }
  }
}
