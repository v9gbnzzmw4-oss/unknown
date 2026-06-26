import { Router, type IRouter } from "express";
import { db, usersTable, keysTable } from "@workspace/db";
import { eq, ilike, sql } from "drizzle-orm";
import {
  ListUsersQueryParams,
  GetUserParams,
  UpdateUserParams,
  UpdateUserBody,
  BanUserParams,
} from "@workspace/api-zod";
import { requireAuth, requireAdmin } from "../middleware/requireAuth";
import { log } from "../lib/audit";

const router: IRouter = Router();

router.get("/users", requireAdmin, async (req, res): Promise<void> => {
  const parsed = ListUsersQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { page, limit, search } = parsed.data;
  const offset = (page - 1) * limit;

  const where = search ? ilike(usersTable.username, `%${search}%`) : undefined;

  const [users, [{ count }]] = await Promise.all([
    db.select().from(usersTable).where(where).limit(limit).offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(usersTable).where(where),
  ]);

  res.json({
    users: users.map(u => ({
      id: u.id,
      discordId: u.discordId,
      username: u.username,
      avatar: u.avatar,
      role: u.role,
      banned: u.banned,
      createdAt: u.createdAt,
    })),
    total: count,
    page,
    limit,
  });
});

router.get("/users/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = GetUserParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, params.data.id));
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const [{ keyCount }] = await db.select({ keyCount: sql<number>`count(*)::int` }).from(keysTable).where(eq(keysTable.userId, user.id));
  const [{ totalUses }] = await db.select({ totalUses: sql<number>`coalesce(sum(uses), 0)::int` }).from(keysTable).where(eq(keysTable.userId, user.id));

  res.json({
    id: user.id,
    discordId: user.discordId,
    username: user.username,
    avatar: user.avatar,
    role: user.role,
    banned: user.banned,
    createdAt: user.createdAt,
    keyCount,
    totalUses,
  });
});

router.patch("/users/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = UpdateUserParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const updates: Partial<typeof usersTable.$inferInsert> = {};
  if (parsed.data.role !== undefined) updates.role = parsed.data.role;

  const [user] = await db.update(usersTable).set(updates).where(eq(usersTable.id, params.data.id)).returning();
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  await log({ action: "user.role_changed", userId: req.session.userId, username: req.session.username, metadata: { targetUserId: user.id, targetUsername: user.username, newRole: user.role } });
  res.json({ id: user.id, discordId: user.discordId, username: user.username, avatar: user.avatar, role: user.role, banned: user.banned, createdAt: user.createdAt });
});

router.post("/users/:id/ban", requireAdmin, async (req, res): Promise<void> => {
  const params = BanUserParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [existing] = await db.select().from(usersTable).where(eq(usersTable.id, params.data.id));
  if (!existing) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const [user] = await db.update(usersTable).set({ banned: !existing.banned }).where(eq(usersTable.id, params.data.id)).returning();
  await log({ action: user.banned ? "user.banned" : "user.unbanned", userId: req.session.userId, username: req.session.username, metadata: { targetUserId: user.id, targetUsername: user.username } });
  res.json({ id: user.id, discordId: user.discordId, username: user.username, avatar: user.avatar, role: user.role, banned: user.banned, createdAt: user.createdAt });
});

export default router;
