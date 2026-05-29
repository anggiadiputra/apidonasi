import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as dotenv from "dotenv";
import { sql } from "drizzle-orm";
import * as schema from "./schema.js";

dotenv.config();

const connectionString = process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/saasdonasi";

export const pool = new pg.Pool({
  connectionString,
});

export const db = drizzle(pool, { schema });

// Helper to run query inside tenant transaction securely enforcing RLS via SET LOCAL
export async function withTenantTransaction<T>(
  tenantId: string,
  callback: (tx: any) => Promise<T>
): Promise<T> {
  return await db.transaction(async (tx) => {
    // Set local session variable app.current_tenant_id which is reset when this transaction ends (COMMIT/ROLLBACK)
    await tx.execute(sql.raw(`SET LOCAL app.current_tenant_id = '${tenantId}'`));
    return await callback(tx);
  });
}

// Helper to run query bypassing tenant RLS context securely (Super Admin/Gateway Webhook context)
export async function withBypassRLSTransaction<T>(
  callback: (tx: any) => Promise<T>
): Promise<T> {
  return await db.transaction(async (tx) => {
    await tx.execute(sql.raw("SET LOCAL ROLE service_role"));
    try {
      return await callback(tx);
    } finally {
      await tx.execute(sql.raw("RESET ROLE"));
    }
  });
}

