import { expirePublicData } from "../../../../lib/public-cache";
import { csrfOK, identity } from "../../../../lib/admin";
import { libraryEnabled } from "../../../../lib/library-config.mjs";
import { demoEnabled } from "../../../../lib/demo.mjs";
import {
  libraryFileUrl,
  libraryRecord,
  saveLibrary,
  signLibraryUpload,
  startSeriesBatch,
  saveSeriesLesson,
} from "../../../../lib/admin-library";

const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

export async function POST(request) {
  if (!csrfOK(request))
    return json({ message: "Reload this page and try again." }, 403);
  const user = await identity();
  if (!user) return json({ message: "Sign in required." }, 401);
  if (
    !["Admin", "Editor"].includes(user.role) ||
    !libraryEnabled() ||
    demoEnabled()
  )
    return json({ message: "Library editing is unavailable." }, 403);
  if (Number(request.headers.get("content-length")) > 12000)
    return json(
      { message: "Request too large. Send file data directly to storage." },
      413,
    );
  try {
    const body = await request.text();
    if (body.length > 12000)
      return json({ message: "Request too large." }, 413);
    const input = JSON.parse(body);
    if (input.action === "series-batch")
      return json(await startSeriesBatch(user, input));
    if (input.action === "series-lesson") {
      const result = await saveSeriesLesson(user, input);
      expirePublicData();
      return json(result);
    }
    if (input.action === "sign")
      return json(await signLibraryUpload(user, input));
    if (["preview", "download"].includes(input.action)) {
      const file = await libraryFileUrl(
        await libraryRecord(input.id),
        input.action,
      );
      return file
        ? json(file)
        : json({ message: "This file or preview is unavailable." }, 404);
    }
    const result = await saveLibrary(user, input);
    expirePublicData();
    return json(result);
  } catch (error) {
    return json(
      {
        message:
          error instanceof SyntaxError ? "Invalid request." : error.message,
      },
      400,
    );
  }
}
