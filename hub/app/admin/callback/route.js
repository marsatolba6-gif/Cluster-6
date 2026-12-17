import { NextResponse } from "next/server";
import { redeem, origin } from "../../../lib/admin";
export async function GET(request) {
  let ok = false;
  try {
    ok = await redeem(request.nextUrl.searchParams.get("code"));
  } catch {
    /* No auth details in URLs or logs. */
  }
  return NextResponse.redirect(
    new URL(ok ? "/admin?welcome=1" : "/admin/login?error=link", origin),
    {
      status: 303,
      headers: {
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    },
  );
}
