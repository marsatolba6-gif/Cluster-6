import { requiresPassword } from "./lib/access";
import { site } from "./config/site";
import {
  archiveDescription,
  archiveTitle,
  brandAssets,
} from "./lib/site-metadata";
import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual, createHash } from "node:crypto";

const publicBrandAssets = new Set(Object.values(brandAssets));
const cookie = "hub_access";
const lifetime = 12 * 60 * 60;
const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};
function equal(a, b) {
  const digest = (value) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}
function gate(message = "", status = 401) {
  return new NextResponse(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Private archive · Cluster 6</title>
<meta name="description" content="${archiveDescription}">
<meta name="theme-color" content="${site.background}">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="manifest" href="${brandAssets.manifest}"><link rel="icon" href="${brandAssets.favicon}"><link rel="apple-touch-icon" href="${brandAssets.apple}">
<meta property="og:title" content="${archiveTitle}"><meta property="og:description" content="${archiveDescription}">
<meta property="og:image" content="${site.url + brandAssets.share}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${archiveTitle}"><meta name="twitter:description" content="${archiveDescription}"><meta name="twitter:image" content="${site.url + brandAssets.share}">
<style>body{background:#000000;color:#F7F2EC;display:grid;place-items:center;min-height:100svh;margin:0;font:16px Arial}form{width:min(84vw,420px)}small{letter-spacing:.2em;color:#B4B7C1}i{color:${site.primary}}h1{font:normal clamp(42px,7vw,68px) Georgia;letter-spacing:-.05em}input,button{display:block;width:100%;box-sizing:border-box;padding:16px 0;background:none;color:inherit;border:0;border-bottom:1px solid #303030;font:inherit}button{text-align:left;color:${site.accent};cursor:pointer;margin-top:18px}input:focus-visible,button:focus-visible{outline:2px solid ${site.accent};outline-offset:4px}p{color:#C1C3CA}</style>
<form method="post" action="/"><small>CLUSTER 6 / PRIVATE</small><h1>Leadership <i>Hub.</i></h1><label>Shared password<input name="password" type="password" autocomplete="current-password" required></label><button>Enter archive →</button><p role="alert">${message}</p></form></html>`,
    {
      status,
      headers: {
        ...headers,
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; img-src 'self'; manifest-src 'self'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
      },
    },
  );
}
// Keep noindex and cache controls in both access modes.
export async function proxy(request) {
  const h = new Headers(headers);
  // Public branding contains no archive records and must load on the gate.
  if (
    publicBrandAssets.has(request.nextUrl.pathname) &&
    ["GET", "HEAD"].includes(request.method)
  )
    return NextResponse.next({
      headers: { "X-Robots-Tag": headers["X-Robots-Tag"] },
    });
  const path = request.nextUrl.pathname;
  const admin = path === "/admin" || path.startsWith("/admin/");
  const libraryViewer =
    path === "/library" ||
    path.startsWith("/library/series/") ||
    path === "/admin/library" ||
    path.startsWith("/admin/library/");
  if (admin || libraryViewer) {
    h.set("X-Frame-Options", "DENY");
    h.set("Referrer-Policy", "no-referrer");
    h.set(
      "Content-Security-Policy",
      "frame-ancestors 'none'; base-uri 'self'; form-action 'self'" +
        (libraryViewer
          ? "; frame-src https://drive.google.com https://docs.google.com https://onedrive.live.com; worker-src 'self' blob:; object-src 'none'"
          : ""),
    );
  }
  if (!requiresPassword()) {
    // A browser may still have the previous login form open.
    if (request.method === "POST" && request.nextUrl.pathname === "/")
      return NextResponse.redirect(new URL("/", request.url), {
        status: 303,
        headers,
      });
    return NextResponse.next({ headers: h });
  }
  const password = process.env.HUB_PASSWORD;
  if (!password)
    return gate(
      "Access is unavailable until the owner sets HUB_PASSWORD.",
      503,
    );
  const sign = (expiry) =>
    createHmac("sha256", password)
      .update("hub:" + expiry)
      .digest("hex");
  const url = request.nextUrl;
  if (
    request.method === "POST" &&
    url.pathname === "/" &&
    request.headers
      .get("content-type")
      ?.startsWith("application/x-www-form-urlencoded")
  ) {
    const value = (await request.formData()).get("password");
    if (typeof value !== "string" || !equal(value, password))
      return gate("Incorrect password. Try again.");
    const expiry = String(Date.now() + lifetime * 1000);
    const response = new NextResponse(null, {
      status: 303,
      headers: { ...headers, Location: new URL("/", request.url).href },
    });
    response.cookies.set(cookie, expiry + "." + sign(expiry), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: lifetime,
      path: "/",
    });
    return response;
  }
  const [expiry, signature] = (request.cookies.get(cookie)?.value || "").split(
    ".",
  );
  if (!(
    Number(expiry) > Date.now() &&
    signature &&
    equal(signature, sign(expiry))
  ))
    return gate();
  return NextResponse.next({ headers: h });
}
