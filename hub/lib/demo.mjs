// A production deployment cannot opt in. Vercel previews must opt in separately.
export function demoEnabled() {
  if (
    process.env.DEMO_DATA !== "true" ||
    process.env.VERCEL_TARGET_ENV === "production"
  )
    return false;
  if (process.env.VERCEL_ENV === "preview") return true;
  return (
    !process.env.VERCEL &&
    !process.env.VERCEL_ENV &&
    (!process.env.NODE_ENV || process.env.NODE_ENV === "development")
  );
}
