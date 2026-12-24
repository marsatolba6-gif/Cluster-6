import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const widths = [320, 375, 768, 1267, 1920];
const directory = "test-results/quarterly-figures";
const options = {
  channel: "chromium",
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
};

async function check(page, url, state, size) {
  const response = await page.goto(url);
  assert.equal(response.status(), 200);
  await page.evaluate(() => document.fonts.ready);
  const section = page.locator("#seasons");
  const rows = section.locator(".growth-quarter-row");
  await section.screenshot({
    path: join(directory, state + "-" + size + ".png"),
    animations: "disabled",
  });
  assert.equal(await rows.count(), 4, "Expected all four quarter links.");
  assert.deepEqual(
    await rows.locator(".growth-quarter-numeral").allTextContents(),
    ["Q1", "Q2", "Q3", "Q4"],
  );
  const text = (
    await rows.locator(".growth-quarter-content").allTextContents()
  ).map((line) => line.replace(/\s+/g, " ").trim());
  if (state === "current") {
    assert.equal(text.filter((line) => line.includes("In progress")).length, 1);
    assert(text.includes("New people 0 · No level moves yet · In progress"));
  } else {
    assert.deepEqual(text, [
      "New people 1 · Level moves 1",
      "No records yet",
      "No records yet",
      "No records yet",
    ]);
  }

  const issues = await rows.evaluateAll((elements) => {
    const epsilon = 0.75;
    const overlaps = (a, b) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > epsilon &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > epsilon;
    const contains = (outer, inner) =>
      inner.left >= outer.left - epsilon &&
      inner.right <= outer.right + epsilon &&
      inner.top >= outer.top - epsilon &&
      inner.bottom <= outer.bottom + epsilon;

    return elements.flatMap((row, index) => {
      const issues = [];
      const label = "Q" + (index + 1);
      const boundary = row.getBoundingClientRect();
      const columns = Array.from(row.children);
      if (getComputedStyle(row).display !== "grid" || columns.length !== 3)
        issues.push(label + " needs three grid columns.");
      if (boundary.height < 44)
        issues.push(label + " tap target is too short.");

      // Check both element boxes and rendered text. Text can overflow a grid
      // cell even when its element box fits, as with the original numeral.
      const boxes = columns.map((column) => {
        const range = document.createRange();
        range.selectNodeContents(column);
        return [column.getBoundingClientRect(), ...range.getClientRects()];
      });
      for (let i = 0; i < boxes.length; i++) {
        if (boxes[i].some((box) => !contains(boundary, box)))
          issues.push(label + " column " + (i + 1) + " overflows the link.");
        for (let j = i + 1; j < boxes.length; j++) {
          if (boxes[i].some((a) => boxes[j].some((b) => overlaps(a, b))))
            issues.push(
              label + " columns " + (i + 1) + " and " + (j + 1) + " overlap.",
            );
        }
      }
      return issues;
    });
  });
  assert.deepEqual(
    issues,
    [],
    state + " at " + size + "\n" + issues.join("\n"),
  );
}

export async function checkQuarterLayout(url, state) {
  await mkdir(directory, { recursive: true });
  const browser = await chromium.launch(options);
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 });
      await check(page, url, state, width + "px");
    }
    if (process.env.QUARTER_EMULATE_ZOOM === "1") {
      // Headless shells without profiles can exercise the same CSS viewport
      // and pixel density as a 1267px window at 200% zoom.
      const zoomed = await browser.newPage({
        viewport: { width: 634, height: 500 },
        deviceScaleFactor: 2,
        reducedMotion: "reduce",
      });
      await check(zoomed, url, state, "1267px-zoom-200-emulated");
    }
  } finally {
    await browser.close();
  }

  if (process.env.QUARTER_EMULATE_ZOOM === "1") {
    console.log(
      "Quarter rows verified at all five widths and emulated 200% zoom (" +
        state +
        ").",
    );
    return;
  }
  const profile = await mkdtemp(join(tmpdir(), "hub-quarter-zoom-"));
  try {
    const defaults = join(profile, "Default");
    await mkdir(defaults);
    // Chromium stores browser zoom logarithmically in the default partition.
    await writeFile(
      join(defaults, "Preferences"),
      JSON.stringify({
        partition: { default_zoom_level: { x: Math.log(2) / Math.log(1.2) } },
      }),
    );
    const context = await chromium.launchPersistentContext(profile, {
      ...options,
      viewport: null,
      reducedMotion: "reduce",
      args: ["--window-size=1267,1000", "--force-device-scale-factor=1"],
    });
    try {
      const page = context.pages()[0] ?? (await context.newPage());
      await page.goto(url);
      assert(
        await page.evaluate(
          () =>
            Math.abs(window.devicePixelRatio - 2) < 0.01 &&
            Math.abs(window.outerWidth / window.innerWidth - 2) < 0.05,
        ),
        "Chromium did not apply 200% browser zoom.",
      );
      await check(page, url, state, "1267px-zoom-200");
    } finally {
      await context.close();
    }
  } finally {
    await rm(profile, { recursive: true, force: true });
  }
  console.log(
    "Quarter rows verified at all five widths and 200% zoom (" + state + ").",
  );
}
