import { expirePublicData } from "../../../../lib/public-cache";
import {
  csrfOK,
  identity,
  limitSource,
  renewCookie,
  sendLink,
  signOut,
} from "../../../../lib/admin";
import { rosterAction } from "../../../../lib/roster";
import { overview } from "../../../../lib/overview";
function answer(status, message) {
  return Response.json(
    { message },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function GET(request, { params }) {
  const user = await identity();
  if (!user) return answer(401, "Sign in required.");
  const { action } = await params;
  if (action === "overview")
    return Response.json(await overview(user), {
      headers: { "Cache-Control": "private, no-store" },
    });
  return answer(404, "Unknown endpoint.");
}
export async function POST(request, { params }) {
  if (!csrfOK(request))
    return answer(403, "Please reload this page and try again.");
  const { action } = await params;
  try {
    if (action === "login") {
      if (!(await limitSource(request)))
        return answer(429, "Too many attempts. Try again in 15 minutes.");
      const body = await request.json().catch(() => null);
      const email =
        typeof body?.email === "string" ? body.email.toLowerCase().trim() : "";
      if (email.length > 254 || !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email))
        return answer(400, "Enter a valid email address.");
      const status = await sendLink(email);
      return answer(
        status,
        {
          200: "Check your inbox. Open the link in this browser.",
          403: "This email does not have access.",
          429: "Please wait before requesting another link.",
          503: "Unable to send a link. Check the Auth user and email settings.",
        }[status],
      );
    }
    const user = await identity(action === "session");
    if (!user) return answer(401, "Sign in required.");
    if (action === "logout") {
      await signOut(user);
      return answer(200, "Signed out.");
    }
    if (action === "session") {
      await renewCookie();
      return answer(200, "Active.");
    }
    if (action === "roster") {
      if (user.role !== "Admin") return answer(403, "Admin access required.");
      const body = await request.json().catch(() => null);
      const { status, ...result } = await rosterAction(user, body);
      if (status === 200 && body?.action !== "preview") expirePublicData();
      return Response.json(result, {
        status,
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    return answer(404, "Unknown action.");
  } catch {
    return answer(
      503,
      "Admin access is unavailable. Check the database setup and try again.",
    );
  }
}
