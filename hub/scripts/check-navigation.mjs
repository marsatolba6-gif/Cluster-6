import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "node-html-parser";
import { homeSectionHref, readHomeSections } from "../lib/home-navigation.mjs";

const project = fileURLToPath(new URL("../", import.meta.url));
const next = join(
  dirname(fileURLToPath(import.meta.resolve("next/package.json"))),
  "dist/bin/next",
);
const cwd = await mkdtemp(join(tmpdir(), "hub-navigation-"));
let server;

function checkNavigation(html, url, expected) {
  const document = parse(html);
  const main = document.querySelector("#main");
  const nav = document.querySelector("#navigation");
  assert(
    main && nav,
    "The page is missing its main content or top navigation.",
  );
  // These are the same links the header will add after hydration.
  const sections = new URL(url).pathname === "/" ? readHomeSections(main) : [];
  assert.deepEqual(
    sections.map(({ name }) => name),
    expected,
  );
  for (const { id, name } of sections) {
    assert(
      id && name,
      "Every section offered in the top navigation needs an id and label.",
    );
  }
  const hrefs = [
    ...sections.map(({ id }) => homeSectionHref(id, new URL(url).search)),
    ...nav.querySelectorAll("a[href]").map((link) => link.getAttribute("href")),
  ];
  const ids = main
    .querySelectorAll("[id]")
    .map((node) => node.getAttribute("id"));
  for (const href of hrefs) {
    const target = new URL(href, url);
    if (target.origin !== new URL(url).origin || !target.hash) continue;
    assert.equal(
      target.pathname,
      new URL(url).pathname,
      "Section links belong on their own page.",
    );
    const id = decodeURIComponent(target.hash.slice(1));
    assert.equal(
      ids.filter((value) => value === id).length,
      1,
      href + " must point to exactly one rendered section.",
    );
  }
}

try {
  for (const path of [".next", "node_modules", "next.config.mjs", "public"]) {
    await symlink(join(project, path), join(cwd, path));
  }
  // Only this temporary server uses demo records. Never read production data.
  server = spawn(
    process.execPath,
    [next, "start", "-H", "127.0.0.1", "-p", "0"],
    {
      cwd,
      env: {
        ...process.env,
        DEMO_DATA: "true",
        VERCEL_ENV: "preview",
        VERCEL_TARGET_ENV: "preview",
        HUB_REQUIRE_PASSWORD: "false",
        SUPABASE_URL: "",
        SUPABASE_SECRET_KEY: "",
        SUPABASE_SERVICE_ROLE_KEY: "",
      },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  server.stdout.setEncoding("utf8");
  const base = await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(Error("Navigation check server did not start.")),
      15000,
    );
    let output = "";
    server.stdout.on("data", (chunk) => {
      output += chunk;
      const origin = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (origin && output.includes("Ready")) {
        clearTimeout(timeout);
        resolve(origin);
      }
    });
    server.once("exit", (code) => {
      clearTimeout(timeout);
      reject(Error("Navigation check server exited with code " + code));
    });
    server.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
  });
  async function visit(path, expected) {
    const url = base + path;
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    assert.equal(response.status, 200, "Could not render " + path);
    checkNavigation(await response.text(), url, expected);
  }
  const quarterCheck = process.argv.includes("--quarters")
    ? (await import("./check-quarter-layout.mjs")).checkQuarterLayout
    : null;
  await visit("/", ["Overview", "Seasons"]);
  if (quarterCheck) await quarterCheck(base + "/", "current");
  for (const path of [
    "/about",
    "/data",
    "/library",
    "/photos",
    "/seasons/q4",
  ]) {
    await visit(path, []);
  }
  await writeFile(
    join(cwd, ".demo.json"),
    JSON.stringify({
      people: [
        {
          id: "sample",
          role: "Leader",
          level: "Developing",
          is_active: true,
          created_at: "2024-01-01T00:00:00Z",
        },
      ],
      level_history: [
        {
          person_id: "sample",
          from_level: "Emerging",
          to_level: "Developing",
          effective_date: "2024-02-01",
          changed_at: "2024-02-01T00:00:00Z",
        },
      ],
    }),
  );
  await visit("/?year=2024", ["Overview", "Seasons", "Promotions"]);
  if (quarterCheck) await quarterCheck(base + "/?year=2024", "archive");
  console.log(
    "Top navigation links verified for empty and populated homepages and a secondary page.",
  );
} finally {
  if (server?.pid && server.exitCode === null && server.signalCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
  await rm(cwd, { recursive: true, force: true });
}
