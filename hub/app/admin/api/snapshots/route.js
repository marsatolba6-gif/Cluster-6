import { csrfOK, identity } from "../../../../lib/admin";
import { capture } from "../../../../lib/admin-safety";

const json = (data, status) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

export async function POST(request) {
  if (!csrfOK(request))
    return json({ message: "Reload the Overview and try again." }, 403);
  const user = await identity();
  if (!user) return json({ message: "Sign in required." }, 401);
  const { status, ...result } = await capture(user);
  return json(result, status);
}
