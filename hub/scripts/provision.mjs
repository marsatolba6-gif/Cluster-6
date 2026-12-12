// Temporary production-only migration. No credentials or record data in logs.
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
const env = process.env;
if (env.VERCEL_ENV !== "production") process.exit(0);
const ref = "zmwxawjnlyvqkafaehud";
let stage = "project",
  sql;
try {
  if (
    env.SUPABASE_PROJECT_REF !== ref ||
    new URL(env.SUPABASE_URL).origin !== "https://" + ref + ".supabase.co"
  )
    throw Error();
  const client = createClient(
    env.SUPABASE_URL,
    env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  stage = "connection";
  const uri = new URL(env.POSTGRES_URL);
  if (!uri.username.includes(ref) && !uri.hostname.includes(ref)) throw Error();
  uri.search = "";
  sql = postgres(uri.href, {
    max: 1,
    prepare: false,
    ssl: { rejectUnauthorized: true, ca: await readFile("scripts/supabase-ca.crt") },
    connect_timeout: 15,
    onnotice: () => {},
  });
  stage = "inventory";
  const tables =
    await sql`select tablename from pg_tables where schemaname='public'`;
  const buckets = await client.storage.listBuckets();
  if (
    buckets.error ||
    buckets.data.some((b) => b.name !== "cluster6-private" || b.public)
  )
    throw Error();
  const [existing] =
    await sql`select exists(select 1 from storage.objects) or exists(select 1 from auth.users) as occupied`;
  if (existing.occupied) throw Error();
  if (tables.length === 0) {
    stage = "schema";
    await sql.unsafe(await readFile("sql/01-schema.sql", "utf8")).simple();
  } else if (
    tables.length !== 7 ||
    !tables.some((t) => t.tablename === "level_history")
  )
    throw Error();
  stage = "storage";
  if (!buckets.data.length) {
    const { error } = await client.storage.createBucket("cluster6-private", {
      public: false,
    });
    if (error) throw error;
  }
  stage = "isolation";
  const checks = await sql.unsafe(await readFile("sql/02-check.sql", "utf8"));
  if (checks.length !== 11 || checks.some((c) => !c.ok)) throw Error();
  stage = "read";
  for (const name of [
    "people",
    "photos",
    "events",
    "materials",
    "lessons",
    "announcements",
    "level_history",
  ]) {
    const { error, data } = await client.from(name).select("id").limit(1);
    if (error || data.length) throw error || Error();
  }
  console.log("CLUSTER6 verified 11 checks and 7 server reads");
} catch (e) {
  const code = String(e?.code || e?.statusCode || "CHECK");
  console.error(
    "CLUSTER6 stopped",
    stage,
    /^[A-Z0-9_]+$/.test(code) ? code : "ERROR",
  );
  process.exitCode = 1;
} finally {
  if (sql) await sql.end({ timeout: 2 });
}
