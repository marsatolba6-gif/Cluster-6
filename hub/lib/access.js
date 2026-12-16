// Public during setup. Set HUB_REQUIRE_PASSWORD=true in Vercel and redeploy
// to restore the gate using the existing HUB_PASSWORD.
export function requiresPassword() {
  const setting = process.env.HUB_REQUIRE_PASSWORD;
  return setting !== undefined && setting !== "false";
}
