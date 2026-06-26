import { Router, type IRouter } from "express";
import { db, auditLogsTable } from "@workspace/db";
import { eq, and, sql, desc } from "drizzle-orm";
import { ListAuditLogsQueryParams } from "@workspace/api-zod";
import { requireAdmin } from "../middleware/requireAuth";

const router: IRouter = Router();

router.get("/audit-logs", requireAdmin, async (req, res): Promise<void> => {
  const parsed = ListAuditLogsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { page, limit, action, userId } = parsed.data;
  const offset = (page - 1) * limit;

  const conditions = [];
  if (action) conditions.push(eq(auditLogsTable.action, action));
  if (userId != null) conditions.push(eq(auditLogsTable.userId, userId));
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [logs, [{ count }]] = await Promise.all([
    db.select().from(auditLogsTable).where(where).orderBy(desc(auditLogsTable.createdAt)).limit(limit).offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(auditLogsTable).where(where),
  ]);

  res.json({ logs, total: count, page, limit });
});

export default router;
