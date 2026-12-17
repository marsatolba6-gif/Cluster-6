import "server-only";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { viewerDatabase } from "./content";
import { demoEnabled } from "./demo.mjs";

export const origin =
  process.env.ADMIN_ORIGIN ||
  (process.env.VERCEL_ENV === "production"
    ? "https://cluster-6.vercel.app"
    : "http://localhost:3000");
const secure = origin.startsWith("https://");
export const sessionName = secure ? "__Host-hub-admin" : "hub-admin";
export const challengeName = sessionName + "-pkce";
export const options = { httpOnly: true, secure, sameSite: "lax", path: "/" };
export const token = () => randomBytes(32).toString("base64url");
export const hash = (s) => createHash("sha256").update(s).digest("hex");
const sessionHash = (s) =>
  hash(origin + "|" + (demoEnabled() ? "demo" : "live") + "|" + s);
export function roleFor(email) {
  if (!email) return null;
  const has = (list) =>
    (list || "").split(",").some((s) => s.trim().toLowerCase() === email);
  return has(process.env.ADMIN_EMAILS)
    ? "Admin"
    : has(process.env.EDITOR_EMAILS)
      ? "Editor"
      : null;
}
export function csrfOK(request, mediaType = "application/json") {
  return (
    request.headers.get("origin") === origin &&
    request.headers.get("x-hub-action") === "1" &&
    request.headers.get("content-type")?.split(";")[0] === mediaType &&
    (!process.env.VERCEL || secure)
  );
}
export async function identity(touch = false) {
  const raw = (await cookies()).get(sessionName)?.value;
  if (!raw || !/^[\w-]{43}$/.test(raw)) return null;
  const db = await viewerDatabase();
  const digest = sessionHash(raw);
  const { data: email, error } = await db.rpc("hub_identity", {
    p_hash: digest,
    p_touch: touch,
  });
  if (error) return null;
  const role = roleFor(email);
  return role ? { email, role, digest } : null;
}
export async function signOut(user) {
  const db = await viewerDatabase();
  const { error } = await db
    .from("hub_sessions")
    .delete()
    .eq("token_hash", user.digest);
  if (error) throw Error("Cannot revoke session");
  (await cookies()).delete(sessionName);
  (await cookies()).delete(challengeName);
}
async function limit(key, max) {
  const db = await viewerDatabase();
  const { data, error } = await db.rpc("hub_attempt", {
    p_bucket: hash(key),
    p_limit: max,
  });
  if (error) throw Error("Admin migration required");
  return data === true;
}
export function limitSource(request) {
  const ip = process.env.VERCEL
    ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0] || "shared"
    : "local";
  return limit("source:" + ip, 20);
}

// Supabase Auth PKCE. No access/refresh token is ever returned to the browser.
async function auth(path, body) {
  const apikey =
    process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!apikey) throw Error("Auth configuration missing");
  return fetch(process.env.SUPABASE_URL + "/auth/v1/" + path, {
    method: "POST",
    headers: { apikey, "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
}
export async function sendLink(email) {
  if (!roleFor(email)) return 403;
  if (!(await limit("mail:" + email, 4))) return 429;
  const verifier = token();
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const result = await auth(
    "otp?redirect_to=" + encodeURIComponent(origin + "/admin/callback"),
    {
      email,
      create_user: false,
      code_challenge: challenge,
      code_challenge_method: "s256",
    },
  );
  if (!result.ok) return result.status === 429 ? 429 : 503;
  (await cookies()).set(challengeName, verifier + "." + hash(email), {
    ...options,
    maxAge: 3600,
  });
  return 200;
}
export async function redeem(code) {
  const jar = await cookies();
  const pending = jar.get(challengeName)?.value;
  if (!pending || !code || code.length > 512) return false;
  const [verifier, expected] = pending.split(".");
  const result = await auth("token?grant_type=pkce", {
    auth_code: code,
    code_verifier: verifier,
  });
  if (!result.ok) return false;
  const { user, access_token } = await result.json();
  const email = user?.email?.toLowerCase();
  if (
    !access_token ||
    !user?.email_confirmed_at ||
    !roleFor(email) ||
    hash(email) !== expected
  )
    return false;
  const raw = token();
  const db = await viewerDatabase();
  await db
    .from("hub_sessions")
    .delete()
    .lt("last_seen", new Date(Date.now() - 43200000).toISOString());
  const { error } = await db
    .from("hub_sessions")
    .insert({ token_hash: sessionHash(raw), user_id: user.id, email });
  if (error) throw Error("Session unavailable");
  jar.delete(challengeName);
  // The DB enforces the rolling deadline. The cookie carries only a random reference.
  jar.set(sessionName, raw, { ...options, maxAge: 43200 });
  return true;
}
export async function renewCookie() {
  const jar = await cookies();
  jar.set(sessionName, jar.get(sessionName).value, {
    ...options,
    maxAge: 43200,
  });
}
