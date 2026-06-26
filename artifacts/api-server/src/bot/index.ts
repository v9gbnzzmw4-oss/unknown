import {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Events,
  type Interaction,
  type ButtonInteraction,
} from "discord.js";
import { db, keysTable, usersTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { logger } from "../lib/logger";
import { log } from "../lib/audit";

const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;

if (!BOT_TOKEN) {
  logger.warn("DISCORD_BOT_TOKEN not set — Discord bot will not start");
}

export function startBot(): void {
  if (!BOT_TOKEN) return;

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  client.once(Events.ClientReady, (c) => {
    logger.info({ tag: c.user.tag }, "Discord bot ready");
  });

  client.on(Events.InteractionCreate, async (interaction: Interaction) => {
    if (interaction.isCommand()) {
      const cmd = interaction.commandName;

      if (cmd === "panel") {
        const embed = new EmbedBuilder()
          .setTitle("KeyAuth — Script Panel")
          .setDescription(
            "Use the buttons below to manage your access:\n" +
            "• **Redeem Key** — link a license key to your account\n" +
            "• **Get Script** — retrieve your script loader\n" +
            "• **Reset HWID** — reset your hardware lock (cooldown applies)\n" +
            "• **My Stats** — view your usage statistics"
          )
          .setColor(0x00d4aa)
          .setTimestamp();

        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("redeem_key").setLabel("Redeem Key").setStyle(ButtonStyle.Primary).setEmoji("🔑"),
          new ButtonBuilder().setCustomId("get_script").setLabel("Get Script").setStyle(ButtonStyle.Secondary).setEmoji("📜"),
          new ButtonBuilder().setCustomId("reset_hwid").setLabel("Reset HWID").setStyle(ButtonStyle.Danger).setEmoji("🔄"),
          new ButtonBuilder().setCustomId("my_stats").setLabel("My Stats").setStyle(ButtonStyle.Secondary).setEmoji("📊"),
        );

        await interaction.reply({ embeds: [embed], components: [row] });
      }
    }

    if (interaction.isButton()) {
      const btn = interaction as ButtonInteraction;

      if (btn.customId === "redeem_key") {
        await btn.reply({
          content: "To redeem a key, send your key in this format:\n```/redeem YOUR-KEY-HERE```\n\nOr DM me with your key.",
          ephemeral: true,
        });
      }

      if (btn.customId === "get_script") {
        await btn.deferReply({ ephemeral: true });
        const discordId = btn.user.id;
        const [user] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
        if (!user) {
          await btn.editReply({ content: "You don't have an account yet. Please redeem a key first." });
          return;
        }
        const keys = await db.select().from(keysTable).where(and(eq(keysTable.userId, user.id), eq(keysTable.active, true)));
        if (!keys.length) {
          await btn.editReply({ content: "You don't have any active keys. Please redeem a key first." });
          return;
        }
        const key = keys[0];
        await btn.editReply({
          content: `Your loader key:\n\`\`\`\n${key.key}\n\`\`\`\nUse this in your script executor.`,
        });
      }

      if (btn.customId === "reset_hwid") {
        await btn.deferReply({ ephemeral: true });
        const discordId = btn.user.id;
        const [user] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
        if (!user) {
          await btn.editReply({ content: "You don't have an account. Please redeem a key first." });
          return;
        }

        const keys = await db.select().from(keysTable).where(and(eq(keysTable.userId, user.id), eq(keysTable.active, true)));
        if (!keys.length) {
          await btn.editReply({ content: "No active keys found on your account." });
          return;
        }

        const key = keys[0];
        const cooldownHours = 24;
        const cooldownMs = cooldownHours * 60 * 60 * 1000;
        if (key.hwidResetAt && Date.now() - key.hwidResetAt.getTime() < cooldownMs) {
          const nextReset = new Date(key.hwidResetAt.getTime() + cooldownMs);
          await btn.editReply({
            content: `HWID reset is on cooldown. You can reset again <t:${Math.floor(nextReset.getTime() / 1000)}:R>.`,
          });
          return;
        }

        await db.update(keysTable).set({
          hwid: null,
          hwidResetCount: (key.hwidResetCount ?? 0) + 1,
          hwidResetAt: new Date(),
        }).where(eq(keysTable.id, key.id));

        await log({ action: "hwid.reset", userId: user.id, username: user.username, keyId: key.id, keyValue: key.key });
        await btn.editReply({ content: "Your HWID has been reset. Your key will lock to your next device automatically." });
      }

      if (btn.customId === "my_stats") {
        await btn.deferReply({ ephemeral: true });
        const discordId = btn.user.id;
        const [user] = await db.select().from(usersTable).where(eq(usersTable.discordId, discordId));
        if (!user) {
          await btn.editReply({ content: "No account found. Please redeem a key first." });
          return;
        }
        const keys = await db.select().from(keysTable).where(eq(keysTable.userId, user.id));
        const totalUses = keys.reduce((sum, k) => sum + k.uses, 0);
        const activeKeys = keys.filter(k => k.active).length;

        const embed = new EmbedBuilder()
          .setTitle(`Stats for ${user.username}`)
          .setColor(0x00d4aa)
          .addFields(
            { name: "Total Keys", value: String(keys.length), inline: true },
            { name: "Active Keys", value: String(activeKeys), inline: true },
            { name: "Total Uses", value: String(totalUses), inline: true },
          )
          .setTimestamp();

        await btn.editReply({ embeds: [embed] });
      }
    }
  });

  client.login(BOT_TOKEN).catch((err) => {
    logger.error({ err }, "Failed to login Discord bot");
  });
}
