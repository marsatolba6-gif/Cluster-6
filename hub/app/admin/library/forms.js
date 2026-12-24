"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import LibraryPreview from "../../../components/LibraryPreview";
import { maxLibraryUpload } from "../../../lib/library-config.mjs";

async function request(data) {
  const response = await fetch("/admin/api/library", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Hub-Action": "1" },
    body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result)
    throw Error(result?.message || "Could not finish the request.");
  return result;
}

async function upload(id, slot, file) {
  if (!file?.size) return null;
  if (file.size > maxLibraryUpload) throw Error("Choose a file up to 25 MB.");
  const { ticket, url, mime } = await request({
    action: "sign",
    id,
    slot,
    name: file.name,
    bytes: file.size,
  });
  // The file bytes go directly from the browser to the signed Storage URL.
  const response = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": mime, "x-upsert": "false" },
    body: file,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok)
    throw Error("The file upload failed. Check your connection and retry.");
  return ticket;
}

export function LibraryForm({ item, categories, initialKind, today, series }) {
  const router = useRouter();
  const [kind, setKind] = useState(item?.kind || initialKind);
  const [source, setSource] = useState(
    item?.source_type === "upload"
      ? "upload"
      : !item || item.source_type === "link"
        ? "other"
        : "provider",
  );
  const [category, setCategory] = useState(
    item?.category || categories[0] || "",
  );
  const newCategory = !category;
  const [folder, setFolder] = useState(item?.series_id || "");
  const cancel = item?.series_id
    ? "/admin/library/series/" + item.series_id
    : "/admin/library";
  const [busy, setBusy] = useState("");
  const [failure, setFailure] = useState("");
  const operation = useRef(null);
  const recordId = useRef(item?.id ?? null);

  async function save(event) {
    event.preventDefault();
    if (operation.current) return;
    const fields = new FormData(event.currentTarget);
    const id = (recordId.current ??= crypto.randomUUID());
    operation.current = id;
    setFailure("");
    setBusy(
      source === "upload" &&
        (fields.get("file")?.size || fields.get("preview")?.size)
        ? "Uploading directly to storage…"
        : "Saving…",
    );
    try {
      const fileTicket =
        source === "upload"
          ? await upload(id, "file", fields.get("file"))
          : null;
      const previewTicket =
        source === "upload"
          ? await upload(id, "preview", fields.get("preview"))
          : null;
      setBusy("Saving…");
      const saved = await request({
        id,
        version: item?.content_version ?? null,
        action: "save",
        series: folder === "new" ? null : folder,
        newSeries: fields.get("newSeries"),
        kind,
        source,
        title: fields.get("title"),
        description: fields.get("description"),
        category: fields.get(newCategory ? "newCategory" : "category"),
        itemDate: fields.get("itemDate"),
        speaker: fields.get("speaker"),
        url: fields.get("url"),
        fileTicket,
        previewTicket,
        removePreview: fields.has("removePreview"),
        published: fields.has("published"),
        pinned: fields.has("pinned"),
      });
      router.push(
        (saved.series
          ? "/admin/library/series/" + saved.series
          : "/admin/library") + "?saved=1",
      );
      router.refresh();
    } catch (error) {
      setFailure(error.message);
    } finally {
      operation.current = null;
      setBusy("");
    }
  }

  return (
    <form className="content-form library-admin-form" onSubmit={save}>
      <fieldset disabled={Boolean(busy)}>
        <legend className="sr-only">Library item details</legend>
        <fieldset className="library-segments">
          <legend className="label">Kind</legend>
          {["lesson", "material"].map((option) => (
            <label key={option}>
              <input
                type="radio"
                name="kind"
                value={option}
                checked={kind === option}
                onChange={() => setKind(option)}
              />
              {option === "lesson" ? "Lesson" : "Material"}
            </label>
          ))}
        </fieldset>
        <label>
          Title
          <input
            name="title"
            required
            maxLength={180}
            defaultValue={item?.title}
          />
        </label>
        <FolderSelect series={series} value={folder} onChange={setFolder} />
        <div className="library-admin-pair">
          <label>
            Category
            <select
              name="category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
              <option value="">New category</option>
            </select>
          </label>
          {newCategory && (
            <label>
              New category
              <input name="newCategory" required maxLength={60} />
            </label>
          )}
          <label>
            {kind === "lesson" ? "Lesson date" : "Date added"}
            <input
              type="date"
              name="itemDate"
              required
              defaultValue={item?.item_date || today}
            />
          </label>
        </div>
        {kind === "lesson" && (
          <label>
            Speaker (optional)
            <input
              name="speaker"
              maxLength={120}
              defaultValue={item?.speaker || ""}
            />
          </label>
        )}
        <label>
          Description (optional, up to 140 characters)
          <input
            name="description"
            maxLength={140}
            defaultValue={item?.description}
          />
        </label>
        <label>
          Source
          <select
            value={source}
            onChange={(event) => setSource(event.target.value)}
          >
            <option value="upload">Upload</option>
            <option value="provider">Drive / Slides / OneDrive link</option>
            <option value="other">Other link</option>
          </select>
        </label>
        {source === "upload" ? (
          <>
            <label>
              {item?.storage_path ? "Replace file (optional)" : "File"}
              <input
                name="file"
                type="file"
                accept=".pdf,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.doc,.docx"
                required={!item?.storage_path}
              />
            </label>
            <p className="meta">
              PDF, PowerPoint, Word, or image files up to 25 MB. Uploads are
              downloaded as attachments.
            </p>
            <label>
              Optional preview PDF
              <input type="file" name="preview" accept=".pdf,application/pdf" />
            </label>
            {item?.preview_path && (
              <label className="content-check">
                <input type="checkbox" name="removePreview" /> Remove current
                preview PDF
              </label>
            )}
          </>
        ) : (
          <label>
            HTTPS link
            <input
              name="url"
              type="url"
              required
              maxLength={2048}
              defaultValue={item?.source_url || ""}
            />
          </label>
        )}
        <div className="library-admin-pair">
          <label className="content-check">
            <input
              type="checkbox"
              name="published"
              defaultChecked={item?.is_published ?? true}
            />{" "}
            Published
          </label>
          <label className="content-check">
            <input
              type="checkbox"
              name="pinned"
              defaultChecked={item?.is_pinned ?? false}
            />{" "}
            Pin to top
          </label>
        </div>
      </fieldset>
      <div className="library-admin-save">
        {busy && <p role="status">{busy}</p>}
        {failure && <p role="alert">{failure}</p>}
        <button type="submit" disabled={Boolean(busy)}>
          Save item
        </button>
        <Link href={cancel}>Cancel</Link>
      </div>
    </form>
  );
}

function FolderSelect({ series, value, onChange }) {
  return (
    <>
      <label>
        Series
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">None</option>
          {series.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.title}
            </option>
          ))}
          <option value="new">+ New series</option>
        </select>
      </label>
      {value === "new" && (
        <label>
          New series title
          <input name="newSeries" maxLength={160} required />
        </label>
      )}
    </>
  );
}

export function LibraryActions({
  item,
  preview,
  series,
  folder,
  moveUp,
  moveDown,
}) {
  const router = useRouter();
  const dialog = useRef(null);
  const menu = useRef(null);
  const menuButton = useRef(null);
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const picker = useRef(null);
  const confirm = useRef(null);
  const [file, setFile] = useState(null);
  const [removed, setRemoved] = useState(false);
  const [version, setVersion] = useState(null);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  useEffect(() => {
    if (!menuOpen) return;
    const mobile = window.matchMedia("(max-width: 40rem)");
    function clickAway(event) {
      if (
        !mobile.matches &&
        !menu.current?.contains(event.target) &&
        !menuButton.current?.contains(event.target)
      )
        menu.current?.close();
    }
    function viewportChanged() {
      menu.current?.close();
      menuButton.current?.focus();
    }
    document.addEventListener("pointerdown", clickAway);
    mobile.addEventListener("change", viewportChanged);
    return () => {
      document.removeEventListener("pointerdown", clickAway);
      mobile.removeEventListener("change", viewportChanged);
    };
  }, [menuOpen]);

  function closeMenu() {
    menu.current?.close();
    menuButton.current?.focus();
  }

  function toggleMenu() {
    const popup = menu.current;
    if (popup.open) {
      closeMenu();
      return;
    }
    if (window.matchMedia("(max-width: 40rem)").matches) popup.showModal();
    else popup.show();
    setMenuOpen(true);
  }
  async function run(action, extra) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await request({
        id: item.id,
        version: removed ? version : item.content_version,
        action,
        ...extra,
      });
      if (action === "preview") {
        setFile(result);
        dialog.current.showModal();
      } else if (action === "download") {
        window.location.assign(result.url);
      } else {
        setVersion(result.version);
        setRemoved(action === "delete");
        picker.current?.close();
        confirm.current?.close();
        if (action !== "delete") router.refresh();
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  function execute(action) {
    closeMenu();
    run(action);
  }
  function open(ref) {
    closeMenu();
    setError("");
    ref.current.showModal();
  }
  return (
    <>
      {removed ? (
        <button disabled={busy} onClick={() => run("restore")}>
          Undo delete
        </button>
      ) : (
        <div className="folder-row-menu">
          <button
            type="button"
            ref={menuButton}
            aria-label={"Actions for " + item.title}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={toggleMenu}
          >
            ⋯
          </button>
          <dialog
            className="folder-menu folder-action-sheet"
            id={menuId}
            ref={menu}
            aria-label={"Actions for " + item.title}
            onClose={() => setMenuOpen(false)}
            onCancel={(event) => {
              event.preventDefault();
              closeMenu();
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                closeMenu();
              }
            }}
            onClick={(event) => {
              if (
                event.target === event.currentTarget &&
                event.currentTarget.matches(":modal")
              ) {
                const rect = event.currentTarget.getBoundingClientRect();
                if (event.clientY < rect.top) closeMenu();
              }
            }}
          >
            <div className="folder-action-head">
              <strong>{item.title}</strong>
              <button
                type="button"
                aria-label="Close actions"
                onClick={closeMenu}
              >
                ×
              </button>
            </div>
            <Link
              href={"/admin/library/" + item.id + "/edit"}
              onClick={closeMenu}
            >
              Edit
            </Link>
            {preview && (
              <button disabled={busy} onClick={() => execute("preview")}>
                Preview
              </button>
            )}
            <button disabled={busy} onClick={() => execute("download")}>
              {item.source_type === "upload" ? "Download" : "Open link"}
            </button>
            {folder ? (
              <>
                <button
                  disabled={!moveUp || busy}
                  onClick={() => {
                    closeMenu();
                    moveUp();
                  }}
                >
                  Move up
                </button>
                <button
                  disabled={!moveDown || busy}
                  onClick={() => {
                    closeMenu();
                    moveDown();
                  }}
                >
                  Move down
                </button>
              </>
            ) : (
              <button disabled={busy} onClick={() => execute("pin")}>
                {item.is_pinned ? "Unpin" : "Pin"}
              </button>
            )}
            <button disabled={busy} onClick={() => execute("publish")}>
              {item.is_published ? "Unpublish" : "Publish"}
            </button>
            {folder ? (
              <button
                disabled={busy}
                onClick={() => {
                  confirm.current.dataset.task = "remove";
                  open(confirm);
                }}
              >
                Remove from series
              </button>
            ) : (
              <button disabled={busy} onClick={() => open(picker)}>
                Move to series…
              </button>
            )}
            <button
              disabled={busy}
              onClick={() => {
                closeMenu();
                setError("");
                confirm.current.dataset.task = "delete";
                confirm.current.showModal();
              }}
            >
              Delete
            </button>
          </dialog>
        </div>
      )}
      <dialog
        className="folder-dialog"
        ref={picker}
        aria-label="Move to series"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            run("move", {
              series: target === "new" ? null : target,
              newSeries: new FormData(event.currentTarget).get("newSeries"),
            });
          }}
        >
          <h2>Move to series</h2>
          <FolderSelect series={series} value={target} onChange={setTarget} />
          <div className="library-row-actions">
            <button disabled={!target || busy} type="submit">
              Move item
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => picker.current.close()}
            >
              Cancel
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
        </form>
      </dialog>
      <dialog
        className="folder-dialog"
        ref={confirm}
        aria-label="Confirm item change"
        onClose={() => {
          delete confirm.current.dataset.task;
        }}
      >
        <div className="folder-delete-copy">
          <h2>Delete item?</h2>
          <button disabled={busy} onClick={() => run("delete")}>
            Delete item
          </button>
        </div>
        <div className="folder-remove-copy">
          <h2>Remove from series?</h2>
          <p>The item will appear under Single items.</p>
          <button disabled={busy} onClick={() => run("move", { series: null })}>
            Remove from series
          </button>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => confirm.current.close()}
        >
          Cancel
        </button>
        {error && <p role="alert">{error}</p>}
      </dialog>
      {error && (
        <p className="folder-row-message" role="alert">
          {error}
        </p>
      )}
      <LibraryPreview
        dialogRef={dialog}
        title={item.title}
        file={file}
        onClose={() => setFile(null)}
      />
    </>
  );
}
