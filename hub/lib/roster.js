import { tidyPersonName } from "./person-name.mjs";
import "server-only";
import { demoEnabled } from "./demo.mjs";
import { fixture, viewerDatabase } from "./content";
import { parseRoster, roles, levels, manilaDay } from "./roster-input.mjs";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function rosterRows(query) {
  const { q, role, level, status, sort } = query;
  const active =
    status === "active" ? true : status === "archived" ? false : null;
  if (demoEnabled()) {
    const rows = (await fixture()).people ?? [];
    return rows
      .filter(
        (p) =>
          (!q || p.name.toLowerCase().includes(q.toLowerCase())) &&
          (!role || p.role === role) &&
          (!level || (p.level ?? "none") === level) &&
          (active === null || p.is_active === active),
      )
      .sort((a, b) =>
        sort === "new"
          ? b.created_at.localeCompare(a.created_at)
          : (sort === "za" ? -1 : 1) * a.name.localeCompare(b.name),
      );
  }
  const db = await viewerDatabase();
  const rows = [];
  let count;
  do {
    let request = db
      .from("people")
      .select("id,name,role,level,is_active,created_at,roster_version", {
        count: "exact",
      });
    if (q)
      request = request.ilike("name", "%" + q.replace(/[\\%_]/g, "\\$&") + "%");
    if (role) request = request.eq("role", role);
    if (level === "none") request = request.is("level", null);
    else if (level) request = request.eq("level", level);
    if (active !== null) request = request.eq("is_active", active);
    const result = await request
      .order(sort === "new" ? "created_at" : "name", {
        ascending: !["new", "za"].includes(sort),
      })
      .order("id")
      .range(rows.length, rows.length + 399);
    if (result.error) throw Error("Roster unavailable");
    if (!result.data.length) break;
    rows.push(...result.data);
    count = result.count;
  } while (rows.length < count);
  return rows;
}

export async function rosterPerson(id) {
  if (demoEnabled()) {
    const data = await fixture();
    const person = data.people?.find((row) => row.id === id);
    return person
      ? {
          person,
          history:
            data.level_history
              ?.filter((row) => row.person_id === id)
              .map((row) => ({
                ...row,
                effective_date:
                  row.effective_date ?? row.changed_at.slice(0, 10),
              }))
              .reverse() ?? [],
        }
      : null;
  }
  if (!uuid.test(id)) return null;
  const db = await viewerDatabase();
  const result = await db.from("people").select("*").eq("id", id).maybeSingle();
  if (result.error) throw Error("Roster unavailable");
  if (!result.data) return null;
  const history = [];
  for (;;) {
    const page = await db
      .from("level_history")
      .select("*")
      .eq("person_id", id)
      .order("effective_date", { ascending: false })
      .order("changed_at", { ascending: false })
      .order("id")
      .range(history.length, history.length + 399);
    if (page.error) throw Error("Level history unavailable");
    history.push(...page.data);
    if (page.data.length < 400) break;
  }
  history.sort(
    (a, b) =>
      (b.effective_date ?? manilaDay(b.changed_at)).localeCompare(
        a.effective_date ?? manilaDay(a.changed_at),
      ) || b.changed_at.localeCompare(a.changed_at),
  );
  return { person: result.data, history };
}

export async function rosterAction(user, input) {
  if (user?.role !== "Admin")
    return { status: 403, message: "Admin access required." };
  if (demoEnabled())
    return { status: 403, message: "Demo roster is read-only." };
  const action = input?.action;
  const invalid = (message) => ({ status: 400, message });
  let data;
  if (action === "preview" || action === "import") {
    if (typeof input.text !== "string" || !roles.includes(input.defaultRole))
      return invalid("Enter names and choose a default role.");
    const { mode, defaultLevel = "" } = input;
    if (mode !== undefined && !["names", "spreadsheet"].includes(mode))
      return invalid("Choose a way to add people.");
    if (defaultLevel !== "" && !levels.includes(defaultLevel))
      return invalid("Choose a valid leadership level.");
    try {
      data = {
        rows: parseRoster(input.text, input.defaultRole, {
          mode,
          defaultLevel,
        }),
      };
    } catch (error) {
      return invalid(error.message);
    }
  } else if (action === "create" || action === "edit") {
    if (
      typeof input.name !== "string" ||
      !input.name.trim() ||
      input.name.trim().length > 160 ||
      !roles.includes(input.role) ||
      (input.level !== "" && !levels.includes(input.level))
    )
      return invalid("Check the name, role and level.");
    data = {
      name: tidyPersonName(input.name),
      role: input.role,
      level: input.level,
    };
    const today = manilaDay();
    const validDay = (value) => {
      if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value > today
      )
        return false;
      const date = new Date(value);
      return (
        !Number.isNaN(+date) &&
        date.toISOString().slice(0, 10) === value &&
        !value.startsWith("0000")
      );
    };
    if (Object.hasOwn(input, "onRosterSince")) {
      const since = input.onRosterSince;
      if (since !== "" && !validDay(since))
        return invalid("Enter an On roster since date on or before today.");
      const { error } = await (
        await viewerDatabase()
      )
        .from("people")
        .select("on_roster_since", { head: true })
        .limit(1);
      if (error)
        return {
          status: 503,
          message: "Run 08-roster-dates.sql before saving On roster since.",
        };
      data.onRosterSince = since;
    }
    if (action === "edit") {
      const effectiveDate =
        input.effectiveDate === "" || input.effectiveDate === undefined
          ? today
          : input.effectiveDate;
      if (!validDay(effectiveDate))
        return invalid("Enter a valid effective date on or before today.");
      Object.assign(data, {
        effectiveDate,
        confirmDown: input.confirmDown === true,
      });
    }
  } else if (action === "archive" || action === "restore") {
    if (
      typeof input.reason !== "string" ||
      !input.reason.trim() ||
      input.reason.trim().length > 500
    )
      return invalid("Enter a reason of 1–500 characters.");
    data = { reason: input.reason.trim() };
  } else return invalid("Unknown roster action.");
  if (["edit", "archive", "restore"].includes(action)) {
    if (!uuid.test(input.id ?? "") || !uuid.test(input.version ?? ""))
      return invalid("Reload the roster before editing.");
    Object.assign(data, { id: input.id, version: input.version });
  }

  const result = await (
    await viewerDatabase()
  ).rpc("hub_roster", { p_action: action, p_actor: user.email, p_data: data });
  if (result.error?.code === "P0001")
    return { status: 409, message: result.error.message };
  if (result.error?.code === "22008" || result.error?.code === "22007")
    return invalid("Enter a valid date.");
  if (result.error)
    return {
      status: 503,
      message:
        "Roster is unavailable. Check that 04-roster.sql has been applied.",
    };
  if (action === "preview")
    return { status: 200, rows: data.rows, errors: result.data.errors };
  if (result.data.errors)
    return {
      status: 409,
      message: Object.values(result.data.errors)[0],
      errors: result.data.errors,
    };
  return {
    status: 200,
    message:
      action === "import" ? `Imported ${result.data.count} people.` : "Saved.",
    data: result.data,
  };
}
