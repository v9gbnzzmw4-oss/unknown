import { Router, type IRouter } from "express";
import { db, keysTable, usersTable, scriptsTable, auditLogsTable } from "@workspace/db";
import { eq, sql, desc, gte, and } from "drizzle-orm";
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
  const since = new Date();
  since.setDate(since.getDate() - 29);
  since.setHours(0, 0, 0, 0);

  const [auditRows, keyRows] = await Promise.all([
    db.execute(sql`
      SELECT
        DATE_TRUNC('day', created_at)::date AS day,
        COUNT(*) FILTER (WHERE action = 'key.validated')::int AS redemptions,
        COUNT(*) FILTER (WHERE action = 'hwid.reset')::int AS hwid_resets
      FROM audit_logs
      WHERE created_at >= ${since}
      GROUP BY DATE_TRUNC('day', created_at)
    `),
    db.execute(sql`
      SELECT DATE_TRUNC('day', created_at)::date AS day, COUNT(*)::int AS new_keys
      FROM keys
      WHERE created_at >= ${since}
      GROUP BY DATE_TRUNC('day', created_at)
    `),
  ]);

  const auditMap = new Map<string, { redemptions: number; hwidResets: number }>();
  for (const row of auditRows.rows as Array<{ day: string; redemptions: number; hwid_resets: number }>) {
    const d = String(row.day).split("T")[0];
    auditMap.set(d, { redemptions: row.redemptions, hwidResets: row.hwid_resets });
  }

  const keyMap = new Map<string, number>();
  for (const row of keyRows.rows as Array<{ day: string; new_keys: number }>) {
    const d = String(row.day).split("T")[0];
    keyMap.set(d, row.new_keys);
  }

  const result = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split("T")[0];
    const audit = auditMap.get(dateStr);
    result.push({
      date: dateStr,
      redemptions: audit?.redemptions ?? 0,
      hwidResets: audit?.hwidResets ?? 0,
      newKeys: keyMap.get(dateStr) ?? 0,
    });
  }

  res.json(result);
});

export default router;
