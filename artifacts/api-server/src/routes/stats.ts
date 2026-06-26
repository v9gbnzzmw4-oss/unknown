import { Router, type IRouter } from "express";
import { db, keysTable, usersTable, scriptsTable, auditLogsTable } from "@workspace/db";
import { eq, sql, desc, gte, and, lt } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router: IRouter = Router();

router.get("/stats/overview", requireAuth, async (_req, res): Promise<void> => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [
    keyStats,
    [{ totalUsers }],
    [{ totalScripts }],
    [{ totalUses }],
    [{ keysCreatedToday }],
    hwidResetsToday,
    recentKeys,
    recentLogs,
  ] = await Promise.all([
    db.select({
      totalKeys: sql<number>`count(*)::int`,
      activeKeys: sql<number>`count(*) filter (where active = true and (expires_at is null or expires_at > now()))::int`,
      inactiveKeys: sql<number>`count(*) filter (where active = false)::int`,
      expiredKeys: sql<number>`count(*) filter (where expires_at is not null and expires_at < now())::int`,
    }).from(keysTable),
    db.select({ totalUsers: sql<number>`count(*)::int` }).from(usersTable),
    db.select({ totalScripts: sql<number>`count(*)::int` }).from(scriptsTable),
    db.select({ totalUses: sql<number>`coalesce(sum(uses), 0)::int` }).from(keysTable),
    db.select({ keysCreatedToday: sql<number>`count(*)::int` }).from(keysTable).where(gte(keysTable.createdAt, today)),
    db.select({ count: sql<number>`count(*)::int` }).from(auditLogsTable).where(and(eq(auditLogsTable.action, "hwid.reset"), gte(auditLogsTable.createdAt, today))),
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
    }).from(keysTable)
      .leftJoin(scriptsTable, eq(keysTable.scriptId, scriptsTable.id))
      .leftJoin(usersTable, eq(keysTable.userId, usersTable.id))
      .orderBy(desc(keysTable.createdAt))
      .limit(5),
    db.select().from(auditLogsTable).orderBy(desc(auditLogsTable.createdAt)).limit(10),
  ]);

  res.json({
    totalKeys: keyStats[0]?.totalKeys ?? 0,
    activeKeys: keyStats[0]?.activeKeys ?? 0,
    inactiveKeys: keyStats[0]?.inactiveKeys ?? 0,
    expiredKeys: keyStats[0]?.expiredKeys ?? 0,
    totalUsers,
    totalScripts,
    totalUses,
    keysCreatedToday,
    hwidResetsToday: hwidResetsToday[0]?.count ?? 0,
    recentKeys: recentKeys.map(k => ({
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
    })),
    recentLogs,
  });
});

router.get("/stats/activity", requireAuth, async (_req, res): Promise<void> => {
  const days = 30;
  const result = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    date.setHours(0, 0, 0, 0);
    const nextDate = new Date(date);
    nextDate.setDate(nextDate.getDate() + 1);

    const [redemptions, hwidResets, newKeys] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(auditLogsTable)
        .where(and(eq(auditLogsTable.action, "key.validated"), gte(auditLogsTable.createdAt, date), lt(auditLogsTable.createdAt, nextDate))),
      db.select({ count: sql<number>`count(*)::int` }).from(auditLogsTable)
        .where(and(eq(auditLogsTable.action, "hwid.reset"), gte(auditLogsTable.createdAt, date), lt(auditLogsTable.createdAt, nextDate))),
      db.select({ count: sql<number>`count(*)::int` }).from(keysTable)
        .where(and(gte(keysTable.createdAt, date), lt(keysTable.createdAt, nextDate))),
    ]);

    result.push({
      date: date.toISOString().split("T")[0],
      redemptions: redemptions[0]?.count ?? 0,
      hwidResets: hwidResets[0]?.count ?? 0,
      newKeys: newKeys[0]?.count ?? 0,
    });
  }
  res.json(result);
});

export default router;
