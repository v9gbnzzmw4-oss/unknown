import { Router, type IRouter } from "express";
import { db, keysTable, scriptsTable, usersTable } from "@workspace/db";
import { eq, desc, ilike, and, or, sql, inArray, lt } from "drizzle-orm";
import {
  ListKeysQueryParams,
  CreateKeyBody,
  GetKeyParams,
  UpdateKeyParams,
  UpdateKeyBody,
  DeleteKeyParams,
  ResetKeyHwidParams,
  ToggleKeyParams,
  BulkDeleteKeysBody,
} from "@workspace/api-zod";
import { requireAuth, requireAdmin } from "../middleware/requireAuth";
import { generateKey } from "../lib/keygen";
import { log } from "../lib/audit";

const router: IRouter = Router();

type KeyRow = {
  id: number;
  key: string;
  scriptId: number | null;
  scriptName?: string | null;
  userId: number | null;
  username?: string | null;
  hwid: string | null;
  note: string | null;
  maxUses: number | null;
  uses: number;
  active: boolean;
  expiresAt: Date | null;
  createdAt: Date;
  lastUsedAt: Date | null;
  hwidResetCount: number;
  hwidResetAt: Date | null;
};

function formatKey(k: KeyRow) {
  return {
    id: k.id,
    key: k.key,
    scriptId: k.scriptId,
    scriptName: k.scriptName ?? null,
    userId: k.userId,
    username: k.username ?? null,
    hwid: k.hwid,
    note: k.note,
    maxUses: k.maxUses,
    uses: k.uses,
    active: k.active,
    expiresAt: k.expiresAt,
    createdAt: k.createdAt,
    lastUsedAt: k.lastUsedAt,
    hwidResetCount: k.hwidResetCount,
    hwidResetAt: k.hwidResetAt,
  };
}

router.get("/keys", requireAuth, async (req, res): Promise<void> => {
  const parsed = ListKeysQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { page, limit, scriptId, status, search } = parsed.data;
  const offset = (page - 1) * limit;

  const conditions = [];
  if (scriptId != null) conditions.push(eq(keysTable.scriptId, scriptId));
  if (status === "active") conditions.push(eq(keysTable.active, true));
  if (status === "inactive") conditions.push(eq(keysTable.active, false));
  if (status === "expired") conditions.push(lt(keysTable.expiresAt, new Date()));
  if (search) {
    conditions.push(or(
      ilike(keysTable.key, `%${search}%`),
      ilike(keysTable.note, `%${search}%`),
    ));
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [keys, [{ count }]] = await Promise.all([
    db.select({
      id: keysTable.id,
      key: keysTable.key,
      scriptId: keysTable.scriptId,
      scriptName: scriptsTable.name,
      userId: keysTable.userId,
      username: usersTable.username,
      hwid: keysTable.hwid,
      note: keysTable.note,
      maxUses: keysTable.maxUses,
      uses: keysTable.uses,
      active: keysTable.active,
      expiresAt: keysTable.expiresAt,
      createdAt: keysTable.createdAt,
      lastUsedAt: keysTable.lastUsedAt,
      hwidResetCount: keysTable.hwidResetCount,
      hwidResetAt: keysTable.hwidResetAt,
    })
      .from(keysTable)
      .leftJoin(scriptsTable, eq(keysTable.scriptId, scriptsTable.id))
      .leftJoin(usersTable, eq(keysTable.userId, usersTable.id))
      .where(where)
      .orderBy(desc(keysTable.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(keysTable).where(where),
  ]);

  res.json({ keys: keys.map(formatKey), total: count, page, limit });
});

router.post("/keys", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateKeyBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { scriptId, prefix, count, note, maxUses, expiresAt, expiresInDays } = parsed.data;

  let expiry: Date | null = null;
  if (expiresAt) expiry = new Date(expiresAt);
  else if (expiresInDays) {
    expiry = new Date();
    expiry.setDate(expiry.getDate() + expiresInDays);
  }

  const newKeys = [];
  for (let i = 0; i < (count ?? 1); i++) {
    const keyStr = generateKey(prefix ?? "KEY");
    const [k] = await db.insert(keysTable).values({
      key: keyStr,
      scriptId: scriptId ?? null,
      note: note ?? null,
      maxUses: maxUses ?? null,
      expiresAt: expiry,
      active: true,
      uses: 0,
      hwidResetCount: 0,
    }).returning();
    newKeys.push(k);
  }

  await log({
    action: "keys.created",
    userId: req.session.userId,
    username: req.session.username,
    metadata: { count: newKeys.length, scriptId: scriptId ?? null },
  });

  res.status(201).json({ keys: newKeys.map(formatKey) });
});

router.get("/keys/:id", requireAuth, async (req, res): Promise<void> => {
  const params = GetKeyParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [key] = await db.select({
    id: keysTable.id,
    key: keysTable.key,
    scriptId: keysTable.scriptId,
    scriptName: scriptsTable.name,
    userId: keysTable.userId,
    username: usersTable.username,
    hwid: keysTable.hwid,
    note: keysTable.note,
    maxUses: keysTable.maxUses,
    uses: keysTable.uses,
    active: keysTable.active,
    expiresAt: keysTable.expiresAt,
    createdAt: keysTable.createdAt,
    lastUsedAt: keysTable.lastUsedAt,
    hwidResetCount: keysTable.hwidResetCount,
    hwidResetAt: keysTable.hwidResetAt,
  })
    .from(keysTable)
    .leftJoin(scriptsTable, eq(keysTable.scriptId, scriptsTable.id))
    .leftJoin(usersTable, eq(keysTable.userId, usersTable.id))
    .where(eq(keysTable.id, params.data.id));

  if (!key) {
    res.status(404).json({ error: "Key not found" });
    return;
  }
  res.json(formatKey(key));
});

router.patch("/keys/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = UpdateKeyParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateKeyBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updates: Partial<typeof keysTable.$inferInsert> = {};
  if (parsed.data.note !== undefined) updates.note = parsed.data.note;
  if (parsed.data.maxUses !== undefined) updates.maxUses = parsed.data.maxUses;
  if (parsed.data.active !== undefined) updates.active = parsed.data.active;
  if (parsed.data.expiresAt !== undefined) updates.expiresAt = parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null;
  if (parsed.data.scriptId !== undefined) updates.scriptId = parsed.data.scriptId;

  const [key] = await db.update(keysTable).set(updates).where(eq(keysTable.id, params.data.id)).returning();
  if (!key) {
    res.status(404).json({ error: "Key not found" });
    return;
  }
  res.json(formatKey(key));
});

router.delete("/keys/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = DeleteKeyParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [key] = await db.delete(keysTable).where(eq(keysTable.id, params.data.id)).returning();
  if (!key) {
    res.status(404).json({ error: "Key not found" });
    return;
  }
  await log({ action: "key.deleted", userId: req.session.userId, username: req.session.username, keyId: key.id, keyValue: key.key });
  res.sendStatus(204);
});

router.post("/keys/:id/reset-hwid", requireAdmin, async (req, res): Promise<void> => {
  const params = ResetKeyHwidParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [key] = await db.update(keysTable)
    .set({ hwid: null, hwidResetCount: sql`${keysTable.hwidResetCount} + 1`, hwidResetAt: new Date() })
    .where(eq(keysTable.id, params.data.id))
    .returning();
  if (!key) {
    res.status(404).json({ error: "Key not found" });
    return;
  }
  await log({ action: "hwid.reset", userId: req.session.userId, username: req.session.username, keyId: key.id, keyValue: key.key });
  res.json(formatKey(key));
});

router.post("/keys/:id/toggle", requireAdmin, async (req, res): Promise<void> => {
  const params = ToggleKeyParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const existing = await db.select().from(keysTable).where(eq(keysTable.id, params.data.id));
  if (!existing[0]) {
    res.status(404).json({ error: "Key not found" });
    return;
  }
  const [key] = await db.update(keysTable)
    .set({ active: !existing[0].active })
    .where(eq(keysTable.id, params.data.id))
    .returning();
  res.json(formatKey(key));
});

router.post("/keys/bulk-delete", requireAdmin, async (req, res): Promise<void> => {
  const parsed = BulkDeleteKeysBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  await db.delete(keysTable).where(inArray(keysTable.id, parsed.data.ids));
  await log({ action: "keys.bulk_deleted", userId: req.session.userId, username: req.session.username, metadata: { count: parsed.data.ids.length } });
  res.json({ success: true, message: `Deleted ${parsed.data.ids.length} key(s)` });
});

export default router;
