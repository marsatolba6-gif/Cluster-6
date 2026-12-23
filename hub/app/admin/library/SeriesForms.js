"use client";

import {
  createContext,
  useActionState,
  useContext,
  useRef,
  useState,
} from "react";
import { saveSeries } from "./series-action";

const Selection = createContext(null);

export function SeriesForm({ children, className }) {
  const [state, action, pending] = useActionState(saveSeries, {});
  return (
    <form action={action} className={className}>
      <fieldset disabled={pending}>{children}</fieldset>
      {pending && <p role="status">Saving series…</p>}
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}

export function SeriesFields({ entry, published = false }) {
  return (
    <div className="series-admin-fields">
      <label>
        Series title
        <input
          name="title"
          required
          maxLength={160}
          defaultValue={entry?.title}
        />
      </label>
      <label>
        Speaker (optional)
        <input
          name="speaker"
          maxLength={120}
          defaultValue={entry?.speaker ?? ""}
        />
      </label>
      <label>
        Description
        <textarea
          name="description"
          rows={2}
          maxLength={280}
          defaultValue={entry?.description}
        />
      </label>
      <label>
        Cover (optional, up to 750 KB)
        <input
          type="file"
          name="cover"
          accept="image/jpeg,image/png,image/webp"
        />
      </label>
      <label>
        Sort order
        <input
          type="number"
          name="sort"
          min={0}
          max={99999}
          defaultValue={entry?.sort_order ?? 0}
        />
      </label>
      <label className="series-checkbox">
        <input
          name="published"
          type="checkbox"
          defaultChecked={entry?.is_published ?? published}
        />{" "}
        Published
      </label>
      <p className="fine">
        A draft series and its items are hidden from viewers. Each item keeps
        its own publication setting.
      </p>
    </div>
  );
}

function move(order, from, to) {
  if (from === to || from < 0 || to < 0 || to >= order.length) return order;
  const next = [...order];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}

export function OrderRows({ items, order, setOrder }) {
  const dragging = useRef(null);
  const byId = new Map(items.map((item) => [item.id, item.title]));
  const [changed, setChanged] = useState("");
  function reposition(from, to) {
    const next = move(order, from, to);
    setOrder(next);
    if (next !== order)
      setChanged(byId.get(next[to]) + " moved to position " + (to + 1));
  }
  return (
    <>
      <ol className="series-order-rows">
        {order.map((id, index) => (
          <li
            key={id}
            draggable
            onDragStart={(event) => {
              dragging.current = id;
              event.dataTransfer.setData("text/plain", id);
              event.dataTransfer.effectAllowed = "move";
            }}
            onDragEnd={() => {
              dragging.current = null;
            }}
            onDragOver={(event) => {
              if (dragging.current) event.preventDefault();
            }}
            onDrop={(event) => {
              event.preventDefault();
              reposition(order.indexOf(dragging.current), index);
              dragging.current = null;
            }}
          >
            <span aria-hidden="true">⋮⋮</span>
            <span>
              {index + 1}. {byId.get(id)}
            </span>
            <button
              type="button"
              disabled={!index}
              aria-label={"Move " + byId.get(id) + " up"}
              onClick={() => reposition(index, index - 1)}
            >
              ↑
            </button>
            <button
              type="button"
              disabled={index === order.length - 1}
              aria-label={"Move " + byId.get(id) + " down"}
              onClick={() => reposition(index, index + 1)}
            >
              ↓
            </button>
          </li>
        ))}
      </ol>
      <span className="sr-only" aria-live="polite">
        {changed}
      </span>
    </>
  );
}

export function ItemSelection({ item }) {
  const { order, setOrder } = useContext(Selection);
  return (
    <label className="series-checkbox">
      <input
        type="checkbox"
        aria-label={"Select " + item.title}
        checked={order.includes(item.id)}
        onChange={(event) => {
          const checked = event.target.checked;
          setOrder((value) =>
            checked
              ? [...value, item.id]
              : value.filter((id) => id !== item.id),
          );
        }}
      />{" "}
      Select
    </label>
  );
}

export function SeriesSelection({ series, items, children }) {
  const [order, setOrder] = useState([]);
  const [target, setTarget] = useState("");
  const [task, setTask] = useState("move");
  const create = task === "move" && target === "new";
  const grouped = new Set(
    items.filter((entry) => entry.series_id).map((entry) => entry.id),
  );
  return (
    <Selection.Provider value={{ order, setOrder }}>
      {order.length > 0 && (
        <SeriesForm className="series-admin-panel">
          <h2>{order.length} selected</h2>
          <input type="hidden" name="items" value={order.join(",")} />
          <input type="hidden" name="action" value={create ? "create" : task} />
          <label>
            Bulk action
            <select
              value={task}
              onChange={(event) => setTask(event.target.value)}
            >
              <option value="move">Move into series</option>
              <option
                value="remove"
                disabled={!order.every((id) => grouped.has(id))}
              >
                Remove from series
              </option>
            </select>
          </label>
          {task === "move" && (
            <label>
              Destination
              <select
                required
                name="id"
                value={target}
                onChange={(event) => setTarget(event.target.value)}
              >
                <option value="">Choose series</option>
                <option value="new">Create new series</option>
                {series.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {create && <SeriesFields published />}
          {task === "move" && (
            <OrderRows items={items} order={order} setOrder={setOrder} />
          )}
          <div className="library-row-actions">
            <button
              type="button"
              onClick={() => {
                setOrder([]);
                setTask("move");
              }}
            >
              Clear selection
            </button>
            <button
              type="submit"
              disabled={
                task === "remove" && !order.every((id) => grouped.has(id))
              }
            >
              {task === "remove"
                ? "Remove from series"
                : create
                  ? "Create series and move items"
                  : "Move into series"}
            </button>
          </div>
        </SeriesForm>
      )}
      {children}
    </Selection.Provider>
  );
}

export function SaveOrder({ id, items }) {
  const initial = items.map((item) => item.id);
  const [order, setOrder] = useState(initial);
  if (!items.length)
    return (
      <p className="empty">
        No items in this series yet. Select existing items from the Library.
      </p>
    );
  return (
    <SeriesForm className="series-admin-panel">
      <h2>Item order</h2>
      <p className="fine">
        Drag items or use the arrow buttons, then save the order.
      </p>
      <input type="hidden" name="action" value="reorder" />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="expectedOrder" value={initial.join(",")} />
      <input type="hidden" name="items" value={order.join(",")} />
      <OrderRows items={items} order={order} setOrder={setOrder} />
      <button type="submit" disabled={order.join(",") === initial.join(",")}>
        Save order
      </button>
    </SeriesForm>
  );
}
