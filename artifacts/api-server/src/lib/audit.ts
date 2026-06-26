import { db, auditLogsTable } from "@workspace/db";

export async function log(opts: {
  action: string;
  userId?: number | null;
  username?: string | null;
  keyId?: number | null;
  keyValue?: string | null;
  metadata?: Record<string, unknown> | null;
  ip?: string | null;
}) {
  await db.insert(auditLogsTable).values({
    action: opts.action,
    userId: opts.userId ?? null,
    username: opts.username ?? null,
    keyId: opts.keyId ?? null,
    keyValue: opts.keyValue ?? null,
    metadata: opts.metadata ? JSON.stringify(opts.metadata) : null,
    ip: opts.ip ?? null,
  });
}
