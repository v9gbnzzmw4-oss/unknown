import { Router, type IRouter } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID ?? "";
const DISCORD_CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET ?? "";
const OWNER_DISCORD_ID = process.env.OWNER_DISCORD_ID ?? "";

function getRedirectUri(req: { headers: { host?: string; "x-forwarded-proto"?: string } }): string {
  const domains = process.env.REPLIT_DOMAINS;
  if (domains) {
    const primary = domains.split(",")[0].trim();
    return `https://${primary}/api/auth/discord/callback`;
  }
  const proto = req.headers["x-forwarded-proto"] ?? "http";
  const host = req.headers["host"] ?? "localhost";
  return `${proto}://${host}/api/auth/discord/callback`;
}

router.get("/auth/me", async (req, res): Promise<void> => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.session.userId));
  if (!user) {
    req.session.destroy(() => {});
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  res.json({
    id: user.id,
    discordId: user.discordId,
    username: user.username,
    avatar: user.avatar,
    role: user.role,
    banned: user.banned,
    createdAt: user.createdAt,
  });
});

router.post("/auth/logout", (req, res): void => {
  req.session.destroy(() => {});
  res.json({ success: true, message: "Logged out" });
});

router.get("/auth/discord", (req, res): void => {
  if (!DISCORD_CLIENT_ID) {
    res.status(500).json({ error: "Discord OAuth not configured. Set DISCORD_CLIENT_ID." });
    return;
  }
  const redirectUri = getRedirectUri(req);
  logger.info({ redirectUri }, "Discord OAuth redirect URI");
  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "identify",
  });
  res.redirect(`https://discord.com/api/oauth2/authorize?${params.toString()}`);
});

router.get("/auth/discord/callback", async (req, res): Promise<void> => {
  const code = req.query["code"] as string | undefined;
  if (!code) {
    res.redirect("/?error=no_code");
    return;
  }

  const redirectUri = getRedirectUri(req);

  try {
    const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenRes.ok) {
      const body = await tokenRes.text();
      logger.error({ status: tokenRes.status, body }, "Discord token exchange failed");
      res.redirect("/?error=token_failed");
      return;
    }

    const tokenData = await tokenRes.json() as { access_token: string };

    const userRes = await fetch("https://discord.com/api/users/@me", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!userRes.ok) {
      res.redirect("/?error=user_fetch_failed");
      return;
    }

    const discordUser = await userRes.json() as {
      id: string;
      username: string;
      global_name?: string;
      avatar?: string;
    };

    const displayName = discordUser.global_name ?? discordUser.username;
    // Store just the avatar hash — frontend reconstructs the URL
    const avatarHash = discordUser.avatar ?? null;

    const existingUsers = await db.select().from(usersTable).where(eq(usersTable.discordId, discordUser.id));
    let user = existingUsers[0];

    if (!user) {
      const isOwner = OWNER_DISCORD_ID && discordUser.id === OWNER_DISCORD_ID;
      const [newUser] = await db.insert(usersTable).values({
        discordId: discordUser.id,
        username: displayName,
        avatar: avatarHash,
        role: isOwner ? "owner" : "user",
        banned: false,
      }).returning();
      user = newUser;
    } else {
      const [updated] = await db.update(usersTable)
        .set({ username: displayName, avatar: avatarHash })
        .where(eq(usersTable.id, user.id))
        .returning();
      user = updated;
    }

    if (user.banned) {
      res.redirect("/?error=banned");
      return;
    }

    req.session.userId = user.id;
    req.session.discordId = user.discordId;
    req.session.username = user.username;
    req.session.avatar = user.avatar;
    req.session.role = user.role;

    // Explicitly save session to DB before redirect — prevents race condition
    // where the browser follows the redirect before the async session write completes
    req.session.save((err) => {
      if (err) {
        logger.error({ err }, "Session save failed");
        res.redirect("/?error=session_error");
        return;
      }
      res.redirect("/dashboard");
    });
  } catch (err) {
    logger.error({ err }, "Discord OAuth callback error");
    res.redirect("/?error=server_error");
  }
});

export default router;
