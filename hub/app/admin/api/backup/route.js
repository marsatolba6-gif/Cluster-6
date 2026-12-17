import { identity } from "../../../../lib/admin";
import { canUseSafety, snapshots } from "../../../../lib/admin-safety";
import { viewerDatabase } from "../../../../lib/content";
import { csvBackup } from "../../../../lib/csv-backup.mjs";
import { manilaDay } from "../../../../lib/roster-input.mjs";

export const runtime = "nodejs";

export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  const user = await identity();
  if (!user) return new Response("Sign in required.", { status: 401, headers });
  if (!canUseSafety(user))
    return new Response("Admin access is required.", { status: 403, headers });
  if (!(await snapshots(user)))
    return new Response("Run 06-data-safety.sql before exporting.", {
      status: 503,
      headers,
    });

  const archive = csvBackup(await viewerDatabase());
  const body = new ReadableStream({
    async pull(controller) {
      try {
        const next = await archive.next();
        if (next.done) controller.close();
        else controller.enqueue(next.value);
      } catch (error) {
        controller.error(error);
      }
    },
    async cancel() {
      await archive.return();
    },
  });
  return new Response(body, {
    headers: {
      ...headers,
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="cluster-6-backup-${manilaDay()}.zip"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
