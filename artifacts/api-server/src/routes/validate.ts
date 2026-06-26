import { Router, type IRouter } from "express";
import { db, keysTable, scriptsTable, usersTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { ValidateKeyBody } from "@workspace/api-zod";
import { log } from "../lib/audit";

const router: IRouter = Router();

router.post("/validate", async (req, res): Promise<void> => {
  const parsed = ValidateKeyBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { key: keyStr, scriptSlug, hwid } = parsed.data;

  if (!hwid || hwid.trim() === "") {
    res.json({ valid: false, message: "HWID is required", username: null, expiresAt: null, usesRemaining: null });
    return;
  }

  const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0] ?? req.socket.remoteAddress ?? null;

  const [script] = await db.select().from(scriptsTable).where(and(eq(scriptsTable.slug, scriptSlug), eq(scriptsTable.active, true)));
  if (!script) {
    res.json({ valid: false, message: "Script not found or inactive", username: null, expiresAt: null, usesRemaining: null });
    return;
  }

  const [key] = await db.select().from(keysTable).where(eq(keysTable.key, keyStr));
  if (!key) {
    res.json({ valid: false, message: "Invalid key", username: null, expiresAt: null, usesRemaining: null });
    return;
  }
  if (!key.active) {
    res.json({ valid: false, message: "Key is disabled", username: null, expiresAt: null, usesRemaining: null });
    return;
  }
  if (key.scriptId && key.scriptId !== script.id) {
    res.json({ valid: false, message: "Key not valid for this script", username: null, expiresAt: null, usesRemaining: null });
    return;
  }
  if (key.expiresAt && key.expiresAt < new Date()) {
    res.json({ valid: false, message: "Key has expired", username: null, expiresAt: key.expiresAt, usesRemaining: 0 });
    return;
  }
  if (key.maxUses !== null && key.uses >= key.maxUses) {
    res.json({ valid: false, message: "Key has reached max uses", username: null, expiresAt: key.expiresAt, usesRemaining: 0 });
    return;
  }
  if (key.hwid && key.hwid !== hwid.trim()) {
    res.json({ valid: false, message: "HWID mismatch — key is locked to another device", username: null, expiresAt: key.expiresAt, usesRemaining: null });
    return;
  }

  const updates: Partial<typeof keysTable.$inferInsert> = {
    uses: key.uses + 1,
    lastUsedAt: new Date(),
  };
  if (!key.hwid) updates.hwid = hwid.trim();

  await db.update(keysTable).set(updates).where(eq(keysTable.id, key.id));

  let username: string | null = null;
  if (key.userId) {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, key.userId));
    username = user?.username ?? null;
  }

  const usesRemaining = key.maxUses !== null ? key.maxUses - (key.uses + 1) : null;

  await log({
    action: "key.validated",
    keyId: key.id,
    keyValue: key.key,
    metadata: { scriptSlug, hwid: hwid.trim() },
    ip,
  });

  res.json({
    valid: true,
    message: "Key is valid",
    username,
    expiresAt: key.expiresAt,
    usesRemaining,
  });
});

export default router;
