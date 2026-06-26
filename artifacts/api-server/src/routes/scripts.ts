import { Router, type IRouter } from "express";
import { db, scriptsTable, keysTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import {
  CreateScriptBody,
  GetScriptParams,
  UpdateScriptParams,
  UpdateScriptBody,
  DeleteScriptParams,
} from "@workspace/api-zod";
import { requireAuth, requireAdmin } from "../middleware/requireAuth";
import { log } from "../lib/audit";

const router: IRouter = Router();

router.get("/scripts", requireAuth, async (_req, res): Promise<void> => {
  const scripts = await db.select({
    id: scriptsTable.id,
    name: scriptsTable.name,
    slug: scriptsTable.slug,
    description: scriptsTable.description,
    loaderCode: scriptsTable.loaderCode,
    version: scriptsTable.version,
    active: scriptsTable.active,
    keyCount: sql<number>`(SELECT count(*) FROM keys WHERE keys.script_id = ${scriptsTable.id})::int`,
    createdAt: scriptsTable.createdAt,
    updatedAt: scriptsTable.updatedAt,
  }).from(scriptsTable);

  res.json(scripts);
});

router.post("/scripts", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateScriptBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [script] = await db.insert(scriptsTable).values({
    name: parsed.data.name,
    slug: parsed.data.slug,
    description: parsed.data.description ?? null,
    loaderCode: parsed.data.loaderCode,
    version: parsed.data.version ?? "1.0.0",
    active: true,
  }).returning();

  const keyCount = 0;
  await log({ action: "script.created", userId: req.session.userId, username: req.session.username, metadata: { scriptId: script.id, name: script.name } });
  res.status(201).json({ ...script, keyCount });
});

router.get("/scripts/:id", requireAuth, async (req, res): Promise<void> => {
  const params = GetScriptParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [script] = await db.select({
    id: scriptsTable.id,
    name: scriptsTable.name,
    slug: scriptsTable.slug,
    description: scriptsTable.description,
    loaderCode: scriptsTable.loaderCode,
    version: scriptsTable.version,
    active: scriptsTable.active,
    keyCount: sql<number>`(SELECT count(*) FROM keys WHERE keys.script_id = ${scriptsTable.id})::int`,
    createdAt: scriptsTable.createdAt,
    updatedAt: scriptsTable.updatedAt,
  }).from(scriptsTable).where(eq(scriptsTable.id, params.data.id));

  if (!script) {
    res.status(404).json({ error: "Script not found" });
    return;
  }
  res.json(script);
});

router.patch("/scripts/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = UpdateScriptParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateScriptBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updates: Partial<typeof scriptsTable.$inferInsert> = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.description !== undefined) updates.description = parsed.data.description;
  if (parsed.data.loaderCode !== undefined) updates.loaderCode = parsed.data.loaderCode;
  if (parsed.data.version !== undefined) updates.version = parsed.data.version;
  if (parsed.data.active !== undefined) updates.active = parsed.data.active;

  const [script] = await db.update(scriptsTable).set(updates).where(eq(scriptsTable.id, params.data.id)).returning();
  if (!script) {
    res.status(404).json({ error: "Script not found" });
    return;
  }
  await log({ action: "script.updated", userId: req.session.userId, username: req.session.username, metadata: { scriptId: script.id, name: script.name } });
  const keyCount = await db.select({ count: sql<number>`count(*)::int` }).from(keysTable).where(eq(keysTable.scriptId, script.id));
  res.json({ ...script, keyCount: keyCount[0]?.count ?? 0 });
});

router.delete("/scripts/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = DeleteScriptParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [script] = await db.delete(scriptsTable).where(eq(scriptsTable.id, params.data.id)).returning();
  if (!script) {
    res.status(404).json({ error: "Script not found" });
    return;
  }
  await log({ action: "script.deleted", userId: req.session.userId, username: req.session.username, metadata: { scriptId: script.id, name: script.name } });
  res.sendStatus(204);
});

export default router;
