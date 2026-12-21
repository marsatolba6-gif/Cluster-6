import { expirePublicData } from "../../../../lib/public-cache";
import { csrfOK, identity } from "../../../../lib/admin";
import { writeContent } from "../../../../lib/admin-content";

const json = (data, status) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

export async function POST(request) {
  if (!csrfOK(request, "multipart/form-data"))
    return json({ message: "Reload this page and try again." }, 403);
  const user = await identity();
  if (!user) return json({ message: "Sign in required." }, 401);
  if (Number(request.headers.get("content-length")) > 3.5 * 1024 * 1024)
    return json({ message: "Choose a file no larger than 3 MB." }, 413);
  try {
    const form = await request.formData();
    const { status, ...data } = await writeContent(user, form);
    if (status >= 200 && status < 300) expirePublicData();
    return json(data, status);
  } catch {
    return json(
      {
        message:
          "Could not complete the request. Reload the section before retrying.",
      },
      503,
    );
  }
}
