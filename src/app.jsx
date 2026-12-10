import Letter from "./composer.jsx";
import React, {
  useState as S,
  useEffect as E,
  useContext,
  useRef,
  createContext,
} from "react";
import { createRoot } from "react-dom/client";
import {
  ReactFlow,
  Controls,
  Background,
  MiniMap,
  Handle,
  Position,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./style.css";
const titles = {
    trigger: wp.i18n.__("Start", "dimabozz-visual-email-workflows"),
    email: wp.i18n.__("Email", "dimabozz-visual-email-workflows"),
    delay: wp.i18n.__("Delay", "dimabozz-visual-email-workflows"),
    condition: wp.i18n.__("Condition", "dimabozz-visual-email-workflows"),
    webhook: wp.i18n.__("Webhook", "dimabozz-visual-email-workflows"),
  },
  events = {
    cf7: wp.i18n.__("Form submitted", "dimabozz-visual-email-workflows"),
    order: wp.i18n.__("Order placed", "dimabozz-visual-email-workflows"),
    status: wp.i18n.__(
      "Order status changed",
      "dimabozz-visual-email-workflows",
    ),
    register: wp.i18n.__("User registered", "dimabozz-visual-email-workflows"),
    campaign: wp.i18n.__("Manual campaign", "dimabozz-visual-email-workflows"),
    incoming: wp.i18n.__("Incoming webhook", "dimabozz-visual-email-workflows"),
  },
  fields = {
    user_id: wp.i18n.__("User ID", "dimabozz-visual-email-workflows"),
    total: wp.i18n.__("Order total", "dimabozz-visual-email-workflows"),
    status: wp.i18n.__("Order status", "dimabozz-visual-email-workflows"),
    form_id: wp.i18n.__("Form", "dimabozz-visual-email-workflows"),
    role: wp.i18n.__("User role", "dimabozz-visual-email-workflows"),
    email: "Email",
    name: wp.i18n.__("Name", "dimabozz-visual-email-workflows"),
    order_id: wp.i18n.__("Order number", "dimabozz-visual-email-workflows"),
  },
  sources = {
    cf7: "forms",
    register: "roles",
    order: "statuses",
    status: "statuses",
  },
  any = {
    forms: wp.i18n.__("Any form", "dimabozz-visual-email-workflows"),
    roles: wp.i18n.__("Any role", "dimabozz-visual-email-workflows"),
    statuses: wp.i18n.__("Any status", "dimabozz-visual-email-workflows"),
  },
  caption = {
    forms: wp.i18n.__("Contact Form 7 form", "dimabozz-visual-email-workflows"),
    roles: wp.i18n.__("User role", "dimabozz-visual-email-workflows"),
    statuses: wp.i18n.__("Order status", "dimabozz-visual-email-workflows"),
  },
  gone = {
    forms: wp.i18n.__(
      "Selected form unavailable",
      "dimabozz-visual-email-workflows",
    ),
    roles: wp.i18n.__(
      "Selected role unavailable",
      "dimabozz-visual-email-workflows",
    ),
    statuses: wp.i18n.__(
      "Selected status unavailable",
      "dimabozz-visual-email-workflows",
    ),
  },
  C = createContext(null);
const uid = () =>
  "n" + Math.random().toString(36).slice(2) + Date.now().toString(36);
const defs = {
  trigger: { event: "register", filter: "" },
  email: {
    subject: wp.i18n.__("Welcome!", "dimabozz-visual-email-workflows"),
    body: wp.i18n.__(
      "<p>Hello, {{name}}!</p>",
      "dimabozz-visual-email-workflows",
    ),
  },
  delay: { mode: "minutes", minutes: "60", at: "" },
  condition: { field: "total", op: "gt", value: "5000" },
  webhook: { url: "" },
};
function node(type, x, y) {
  return { id: uid(), type, position: { x, y }, data: { ...defs[type] } };
}
function fresh() {
  let a = node("trigger", 40, 100),
    b = node("email", 350, 100);
  return {
    nodes: [a, b],
    edges: [{ id: uid(), source: a.id, target: b.id, sourceHandle: "next" }],
  };
}
async function api(path, body, id) {
  let u = new URL(DBZEW.url + path);
  u.searchParams.set("_locale", "user");
  if (id) u.searchParams.set("id", id);
  let r = await fetch(u, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-WP-Nonce": DBZEW.nonce },
    body: body ? JSON.stringify(body) : undefined,
  });
  let j = await r.json();
  if (!r.ok)
    throw Error(
      j.message ||
        wp.i18n.__("Request failed", "dimabozz-visual-email-workflows"),
    );
  return j;
}
function label(c, s, v, old) {
  if (!v) return any[s];
  if (!c)
    return wp.i18n.__("Loading options…", "dimabozz-visual-email-workflows");
  return (
    c[s]?.find((o) => o.value === String(v))?.label ||
    [gone[s], old].filter(Boolean).join(": ")
  );
}
function offline(c, e) {
  return (
    !!c &&
    ((e === "cf7" && !c.cf7) || (["order", "status"].includes(e) && !c.woo))
  );
}
function Block({ type, data: d, selected }) {
  let c = useContext(C),
    s = sources[d.event],
    txt =
      type === "trigger"
        ? events[d.event]
        : type === "email"
          ? d.subject
          : type === "delay"
            ? d.mode === "until"
              ? d.at
              : d.minutes +
                wp.i18n.__(" min", "dimabozz-visual-email-workflows")
            : type === "condition"
              ? fields[d.field] ||
                wp.i18n.__("Condition", "dimabozz-visual-email-workflows")
              : d.url;
  return (
    <div className={"card " + type + (selected ? " chosen" : "")}>
      {type !== "trigger" && <Handle type="target" position={Position.Left} />}
      <small>{titles[type]}</small>
      <strong>{txt}</strong>
      {type === "trigger" && s && (
        <span>
          {d.event === "order" && (
            <small>
              {wp.i18n.__(
                "Runs only at checkout. For later changes, choose “Order status changed”.",
                "dimabozz-visual-email-workflows",
              )}
            </small>
          )}
          {offline(c, d.event)
            ? wp.i18n.__(
                "Integration disabled",
                "dimabozz-visual-email-workflows",
              )
            : label(c, s, d.filter, d.filterLabel)}
        </span>
      )}
      {(type === "condition" ? ["yes", "no"] : ["next"]).map((h, i) => (
        <React.Fragment key={h}>
          {type === "condition" && (
            <em style={{ top: i ? "65%" : "10%" }}>
              {i
                ? wp.i18n.__("No", "dimabozz-visual-email-workflows")
                : wp.i18n.__("Yes", "dimabozz-visual-email-workflows")}
            </em>
          )}
          <Handle
            type="source"
            id={h}
            position={Position.Right}
            style={{ top: type === "condition" ? (i ? "80%" : "25%") : "50%" }}
          />
        </React.Fragment>
      ))}
    </div>
  );
}
const types = Object.fromEntries(Object.keys(titles).map((k) => [k, Block]));
function Picker({ source: s, value: v, change, allowAll = true, old = "" }) {
  const c = useContext(C),
    [q, Q] = S("");
  if (!c)
    return (
      <p>
        {wp.i18n.__(
          "List unavailable. Refresh the available options.",
          "dimabozz-visual-email-workflows",
        )}
      </p>
    );
  let opts = c[s] || [],
    current = opts.find((o) => o.value === String(v)),
    filtered = opts.filter((o) =>
      o.label.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()),
    );
  if (current && !filtered.includes(current)) filtered = [current, ...filtered];
  return (
    <fieldset>
      <legend>{caption[s]}</legend>
      {(opts.length > 1 || q) && (
        <input
          aria-label={
            wp.i18n.__("Search: ", "dimabozz-visual-email-workflows") +
            caption[s]
          }
          placeholder={wp.i18n.__(
            "Find by name…",
            "dimabozz-visual-email-workflows",
          )}
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
      )}
      <select
        aria-label={caption[s]}
        value={String(v ?? "")}
        onChange={(e) => {
          let v = e.target.value;
          change(v, opts.find((o) => o.value === v)?.label || "");
          Q("");
        }}
      >
        <option value="" disabled={!allowAll}>
          {allowAll
            ? any[s]
            : wp.i18n.__(
                "Choose from the list",
                "dimabozz-visual-email-workflows",
              )}
        </option>
        {v && !current && (
          <option disabled value={v}>
            {gone[s]}
            {old ? " — " + old : ""}
          </option>
        )}
        {filtered.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
            {opts.some((p) => p !== o && p.label === o.label)
              ? " (#" + o.value + ")"
              : ""}
          </option>
        ))}
      </select>
      {v && !current && (
        <p className="warn">
          {gone[s]}
          {wp.i18n.__(
            ". Choose a replacement. The selection will not automatically change to “Any”.",
            "dimabozz-visual-email-workflows",
          )}
        </p>
      )}
      {!opts.length ? (
        <small>
          {s === "forms"
            ? wp.i18n.__(
                "No published forms. Create a form in Contact Form 7 and refresh the list.",
                "dimabozz-visual-email-workflows",
              )
            : wp.i18n.__(
                "No options available.",
                "dimabozz-visual-email-workflows",
              )}
        </small>
      ) : (
        q &&
        !opts.some((o) =>
          o.label.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()),
        ) && (
          <small>
            {wp.i18n.__("No matches.", "dimabozz-visual-email-workflows")}
          </small>
        )
      )}
    </fieldset>
  );
}
function Monitor({ id, active }) {
  const [x, X] = S(null),
    [err, Err] = S(""),
    [busy, B] = S(false),
    [seq, F] = S(0);
  E(() => {
    let alive = true,
      t;
    async function load() {
      try {
        let r = await api("diagnostics", null, id);
        if (alive) {
          X(r);
          Err("");
        }
      } catch (e) {
        if (alive) Err(e.message);
      } finally {
        if (alive) t = setTimeout(load, 6000);
      }
    }
    load();
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [id, seq]);
  let fmt = (t) =>
    Number(t)
      ? new Date(Number(t) * 1000).toLocaleString()
      : wp.i18n.__("Not yet", "dimabozz-visual-email-workflows");
  return (
    <section>
      <h2>
        {wp.i18n.__("Log and diagnostics", "dimabozz-visual-email-workflows")}
      </h2>
      <p>
        {wp.i18n.__(
          "Site events and workflow steps, newest first. Refreshes every 6 seconds.",
          "dimabozz-visual-email-workflows",
        )}
      </p>
      {err && <p className="warn">{err}</p>}
      {x && (
        <>
          <p>
            <b>
              {wp.i18n.__("Last cron run:", "dimabozz-visual-email-workflows")}
            </b>{" "}
            {fmt(x.cron)} ·{" "}
            <b>
              {wp.i18n.__(
                "Next scheduled run:",
                "dimabozz-visual-email-workflows",
              )}
            </b>{" "}
            {fmt(x.next)} ·{" "}
            <b>
              {wp.i18n.__(
                "Last manual run:",
                "dimabozz-visual-email-workflows",
              )}
            </b>{" "}
            {fmt(x.manual)}
          </p>
          <p>
            <b>
              {wp.i18n.__(
                "Ready to process:",
                "dimabozz-visual-email-workflows",
              )}
            </b>{" "}
            {x.ready} ·{" "}
            <b>{wp.i18n.__("Next job:", "dimabozz-visual-email-workflows")}</b>{" "}
            {x.first
              ? fmt(x.first)
              : wp.i18n.__("none", "dimabozz-visual-email-workflows")}
          </p>
          {(x.disabled ||
            !x.next ||
            Number(x.next) < x.server - 90 ||
            x.scheduleError) && (
            <p className="warn">
              {x.disabled
                ? wp.i18n.__(
                    "WP-Cron is disabled for page visits. Configure cron on your server. ",
                    "dimabozz-visual-email-workflows",
                  )
                : ""}
              {!x.next
                ? wp.i18n.__(
                    "The dbzew_tick event is not scheduled. ",
                    "dimabozz-visual-email-workflows",
                  )
                : Number(x.next) < x.server - 90
                  ? wp.i18n.__(
                      "The scheduler is late. Check cron on your server. ",
                      "dimabozz-visual-email-workflows",
                    )
                  : ""}
              {x.scheduleError}
            </p>
          )}
          <button
            disabled={busy || !active}
            onClick={async () => {
              if (
                !confirm(
                  wp.i18n.__(
                    "Process due jobs for this workflow? This may send real emails.",
                    "dimabozz-visual-email-workflows",
                  ),
                )
              )
                return;
              B(true);
              try {
                await api("run_due", { id });
                F((v) => v + 1);
              } catch (e) {
                Err(e.message);
              } finally {
                B(false);
              }
            }}
          >
            {wp.i18n.__(
              "Process due jobs now",
              "dimabozz-visual-email-workflows",
            )}
          </button>
          <p>
            {wp.i18n.__(
              "This does not bypass delays. Times use your browser’s time zone; delay deadlines in the log use the site’s time zone.",
              "dimabozz-visual-email-workflows",
            )}
          </p>
          {!x.rows.length ? (
            <p>
              {wp.i18n.__(
                "No events yet. Enable the workflow, then change the status of a test order.",
                "dimabozz-visual-email-workflows",
              )}
            </p>
          ) : (
            <table className="widefat striped">
              <thead>
                <tr>
                  <th>
                    {wp.i18n.__("Time", "dimabozz-visual-email-workflows")}
                  </th>
                  <th>
                    {wp.i18n.__(
                      "Order / run",
                      "dimabozz-visual-email-workflows",
                    )}
                  </th>
                  <th>
                    {wp.i18n.__(
                      "Event details",
                      "dimabozz-visual-email-workflows",
                    )}
                  </th>
                </tr>
              </thead>
              <tbody>
                {x.rows.map((r) => (
                  <tr key={r.id}>
                    <td>{fmt(r.ts)}</td>
                    <td>
                      {Number(r.order_id)
                        ? wp.i18n.__(
                            "Order #",
                            "dimabozz-visual-email-workflows",
                          ) + r.order_id
                        : "—"}{" "}
                      ·{" "}
                      {Number(r.job_id)
                        ? wp.i18n.__(
                            "run #",
                            "dimabozz-visual-email-workflows",
                          ) + r.job_id
                        : Number(r.flow_id)
                          ? wp.i18n.__(
                              "workflow",
                              "dimabozz-visual-email-workflows",
                            )
                          : wp.i18n.__(
                              "site",
                              "dimabozz-visual-email-workflows",
                            )}
                    </td>
                    <td>{r.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}
function splitEmails(v) {
  return [
    ...new Set(
      v
        .trim()
        .toLowerCase()
        .split(/[\s,;]+/)
        .filter(Boolean),
    ),
  ];
}
function Audience({ text, update, locked, enable, busy, id }) {
  const [interval, Set] = S("2"),
    [loading, Busy] = S(false),
    [message, Msg] = S(""),
    [list, L] = S([]),
    [tick, Tick] = S(0),
    [upload, Up] = S(0);
  let addresses = splitEmails(text),
    invalid = addresses.filter((x) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));
  async function refresh() {
    L(await api("campaign_list", null, id));
  }
  E(() => {
    if (!id) return;
    let live = true;
    const load = () =>
      api("campaign_list", null, id)
        .then((v) => {
          if (live) L(v);
        })
        .catch((e) => {
          if (live) Msg(e.message);
        });
    load();
    let t = setInterval(load, 5000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [id, tick]);
  async function control(cid, action) {
    Busy(true);
    try {
      await api("campaign_action", { id, campaign_id: cid, action });
      await refresh();
    } catch (e) {
      Msg(e.message);
    } finally {
      Busy(false);
    }
  }
  async function create() {
    if (
      !confirm(
        wp.i18n.sprintf(
          wp.i18n._n(
            "Create and start a campaign for %d recipient?",
            "Create and start a campaign for %d recipients?",
            addresses.length,
            "dimabozz-visual-email-workflows",
          ),
          addresses.length,
        ),
      )
    )
      return;
    Busy(true);
    Msg("");
    let key = uid(),
      cid;
    try {
      let r = await api("campaign_create", {
        id,
        batch: key,
        interval: Number(interval) * 60,
      });
      cid = r.campaign_id;
      for (let i = 0; i < addresses.length; i += 200) {
        await api("campaign_add", {
          id,
          campaign_id: cid,
          emails: addresses.slice(i, i + 200),
        });
        Up(Math.min(i + 200, addresses.length));
      }
      await api("campaign_action", { id, campaign_id: cid, action: "start" });
      Msg(
        wp.i18n.__(
          "Campaign started. The scheduler will process the first email.",
          "dimabozz-visual-email-workflows",
        ),
      );
      update("");
      Up(0);
      Tick((t) => t + 1);
    } catch (e) {
      Msg(
        wp.i18n.__("Error: ", "dimabozz-visual-email-workflows") +
          e.message +
          (cid
            ? wp.i18n.__(" Draft #", "dimabozz-visual-email-workflows") +
              cid +
              wp.i18n.__(
                " saved but not started.",
                "dimabozz-visual-email-workflows",
              )
            : ""),
      );
    } finally {
      Busy(false);
    }
  }
  return (
    <section>
      <h2>
        {wp.i18n.__(
          "Recipients and delivery",
          "dimabozz-visual-email-workflows",
        )}
      </h2>
      <p>
        {wp.i18n.__(
          "Paste addresses or upload a text file. Separate addresses with line breaks, commas, or semicolons. Duplicates are removed. Only email subscribers who have given consent.",
          "dimabozz-visual-email-workflows",
        )}
      </p>
      <label>
        {wp.i18n.__(
          "TXT / CSV file (addresses only) ",
          "dimabozz-visual-email-workflows",
        )}
        <input
          type="file"
          accept=".txt,.csv,text/plain,text/csv"
          onChange={async (e) => {
            let f = e.target.files[0];
            if (f) update(await f.text());
            e.target.value = "";
          }}
        />
      </label>
      <label>
        {wp.i18n.__("Addresses", "dimabozz-visual-email-workflows")}
        <textarea
          rows="7"
          placeholder="one@example.com&#10;two@example.com"
          value={text}
          onChange={(e) => update(e.target.value)}
        />
      </label>
      <p>
        {wp.i18n.__("Unique addresses: ", "dimabozz-visual-email-workflows")}
        <b>{addresses.length}</b>.{" "}
        {invalid.length
          ? wp.i18n.__("Invalid: ", "dimabozz-visual-email-workflows") +
            invalid.length +
            " — " +
            invalid.slice(0, 5).join(", ")
          : ""}
      </p>
      <label>
        {wp.i18n.__(
          "Minutes between emails ",
          "dimabozz-visual-email-workflows",
        )}
        <input
          type="number"
          min="1"
          max="1440"
          value={interval}
          onChange={(e) => Set(e.target.value)}
        />
      </label>
      <p>
        {wp.i18n.__(
          "Each wp_mail call uses one interval, including retries. An error automatically pauses the campaign.",
          "dimabozz-visual-email-workflows",
        )}
      </p>
      {locked && (
        <p>
          {wp.i18n.__(
            "Save and enable the workflow first. ",
            "dimabozz-visual-email-workflows",
          )}
          <button disabled={busy || loading} onClick={enable}>
            {wp.i18n.__("Save and enable", "dimabozz-visual-email-workflows")}
          </button>
        </p>
      )}
      <button
        className="primary"
        disabled={
          busy ||
          loading ||
          locked ||
          !addresses.length ||
          addresses.length > 20000 ||
          invalid.length ||
          interval < 1 ||
          interval > 1440 ||
          !Number.isInteger(Number(interval))
        }
        onClick={create}
      >
        {wp.i18n.__("Create and start · ", "dimabozz-visual-email-workflows")}
        {addresses.length}
      </button>
      {loading && (
        <p>
          {wp.i18n.__("Addresses loaded: ", "dimabozz-visual-email-workflows")}
          {upload}
          {wp.i18n.__(" of ", "dimabozz-visual-email-workflows")}
          {addresses.length}…
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <h2>
        {wp.i18n.__(
          "Campaigns in this workflow",
          "dimabozz-visual-email-workflows",
        )}
      </h2>
      {list.length === 0 && (
        <p>
          {wp.i18n.__("No campaigns yet.", "dimabozz-visual-email-workflows")}
        </p>
      )}
      {list.map((c) => {
        let counts = c.counts || {},
          n = (k) => Number(counts[k]?.n || 0),
          total = Object.values(counts).reduce((a, x) => a + Number(x.n), 0);
        return (
          <article key={c.id}>
            <b>
              {wp.i18n.__("Campaign #", "dimabozz-visual-email-workflows")}
              {c.id}
            </b>{" "}
            ·{" "}
            {(c.state === "running" &&
            total > 0 &&
            n("waiting") + n("working") === 0
              ? wp.i18n.__("Completed", "dimabozz-visual-email-workflows")
              : {
                  running: wp.i18n.__(
                    "Running",
                    "dimabozz-visual-email-workflows",
                  ),
                  paused: wp.i18n.__(
                    "Paused",
                    "dimabozz-visual-email-workflows",
                  ),
                  draft: wp.i18n.__("Draft", "dimabozz-visual-email-workflows"),
                }[c.state]) || c.state}
            {wp.i18n.__(" · interval: ", "dimabozz-visual-email-workflows")}
            {c.interval_sec / 60}
            {wp.i18n.__(" min", "dimabozz-visual-email-workflows")}
            <br />
            {wp.i18n.__("Total: ", "dimabozz-visual-email-workflows")}
            {total}
            {wp.i18n.__(" · completed: ", "dimabozz-visual-email-workflows")}
            {n("done")}
            {wp.i18n.__(" · waiting: ", "dimabozz-visual-email-workflows")}
            {n("waiting")}
            {wp.i18n.__(" · processing: ", "dimabozz-visual-email-workflows")}
            {n("working")}
            {wp.i18n.__(" · errors: ", "dimabozz-visual-email-workflows")}
            {n("failed") + n("uncertain")}
            {wp.i18n.__(" · unsubscribed: ", "dimabozz-visual-email-workflows")}
            {n("stopped")}
            <br />
            {wp.i18n.__(
              "Next delivery no earlier than: ",
              "dimabozz-visual-email-workflows",
            )}
            {Number(c.next_at)
              ? new Date(Number(c.next_at) * 1000).toLocaleString()
              : wp.i18n.__(
                  "after cron runs",
                  "dimabozz-visual-email-workflows",
                )}
            <br />
            {c.state === "running" && (
              <button disabled={loading} onClick={() => control(c.id, "pause")}>
                {wp.i18n.__("Pause", "dimabozz-visual-email-workflows")}
              </button>
            )}
            {c.state === "paused" && (
              <button
                disabled={loading || locked}
                onClick={() => control(c.id, "resume")}
              >
                {wp.i18n.__("Resume", "dimabozz-visual-email-workflows")}
              </button>
            )}
          </article>
        );
      })}
    </section>
  );
}
function IncomingSetup({ id }) {
  const [value, V] = S(null),
    [error, E] = S(""),
    [busy, B] = S(false);
  return (
    <div>
      <p>
        {wp.i18n.__(
          "Send a POST request to this workflow URL with email, name, and a unique event_id. Pass the key in the X-MSF-Token header.",
          "dimabozz-visual-email-workflows",
        )}
      </p>
      {!id ? (
        <p>
          {wp.i18n.__(
            "Save the workflow first.",
            "dimabozz-visual-email-workflows",
          )}
        </p>
      ) : (
        <>
          <code>{DBZEW.url + "webhook/" + id}</code>
          <p>
            <button
              disabled={busy}
              onClick={async () => {
                if (
                  !confirm(
                    wp.i18n.__(
                      "Generate a new key? The old key will stop working immediately.",
                      "dimabozz-visual-email-workflows",
                    ),
                  )
                )
                  return;
                B(true);
                try {
                  V(await api("webhook_key", { id }));
                  E("");
                } catch (e) {
                  E(e.message);
                } finally {
                  B(false);
                }
              }}
            >
              {wp.i18n.__(
                "Create / replace key",
                "dimabozz-visual-email-workflows",
              )}
            </button>
          </p>
          {value && (
            <>
              <label>
                {wp.i18n.__(
                  "Secret key — copy it now",
                  "dimabozz-visual-email-workflows",
                )}
                <input
                  readOnly
                  value={value.token}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <small>
                {wp.i18n.__(
                  "The key will not be shown after you close the editor. If you replace it, update the external service.",
                  "dimabozz-visual-email-workflows",
                )}
              </small>
            </>
          )}
          {error && <p className="warn">{error}</p>}
          <pre>
            {wp.i18n.__(
              '{"email":"client@example.com","name":"Alex","event_id":"form-123"}',
              "dimabozz-visual-email-workflows",
            )}
          </pre>
          <p>
            {wp.i18n.__(
              "Repeated requests with the same event_id and email are ignored. Use a new event_id for each submission.",
              "dimabozz-visual-email-workflows",
            )}
          </p>
        </>
      )}
    </div>
  );
}
function CF7Fields({ formId, onChoose }) {
  const [fields, F] = S([]),
    [error, SetError] = S(""),
    [loading, L] = S(false);
  E(() => {
    let alive = true;
    F([]);
    SetError("");
    if (!formId) return;
    L(true);
    let u = new URL(DBZEW.url + "cf7_fields");
    u.searchParams.set("form_id", formId);
    fetch(u, { headers: { "X-WP-Nonce": DBZEW.nonce }, cache: "no-store" })
      .then(async (r) => {
        let v = await r.json();
        if (!r.ok)
          throw Error(
            v.message ||
              wp.i18n.__(
                "Could not load form fields",
                "dimabozz-visual-email-workflows",
              ),
          );
        if (alive) F(Array.isArray(v) ? v : []);
      })
      .catch((e) => {
        if (alive) SetError(e.message);
      })
      .finally(() => {
        if (alive) L(false);
      });
    return () => {
      alive = false;
    };
  }, [formId]);
  return (
    <section>
      <b>
        {wp.i18n.__(
          "Fields in the selected form",
          "dimabozz-visual-email-workflows",
        )}
      </b>
      {loading && (
        <p>
          {wp.i18n.__("Loading fields…", "dimabozz-visual-email-workflows")}
        </p>
      )}
      {error && <p className="warn">{error}</p>}
      {!loading && !error && !fields.length && (
        <p>
          {wp.i18n.__(
            "No CF7 tags found. Check that the form has named fields.",
            "dimabozz-visual-email-workflows",
          )}
        </p>
      )}
      {!!fields.length && (
        <>
          <p>
            {wp.i18n.__(
              "Use these values in emails and outgoing webhooks. Fields are available only for this submission; no user metadata is created.",
              "dimabozz-visual-email-workflows",
            )}
          </p>
          <div className="cf7-map">
            {fields.map((f) => (
              <div key={f.key}>
                <code>{"{{" + f.token + "}}"}</code>
                <span>{f.label}</span>
                {onChoose ? (
                  <button
                    type="button"
                    onClick={() => onChoose(f.token)}
                    title={wp.i18n.__(
                      "Use in condition",
                      "dimabozz-visual-email-workflows",
                    )}
                  >
                    {wp.i18n.__("Select", "dimabozz-visual-email-workflows")}
                  </button>
                ) : (
                  <small>{f.type}</small>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
function App() {
  const [c, Cs] = S(null),
    [list, L] = S([]),
    [id, I] = S(null),
    [title, T] = S(""),
    [active, A] = S(false),
    [g, G] = S(fresh),
    [sel, Q] = S(""),
    [msg, M] = S(""),
    [busy, B] = S(false),
    [dirty, D] = S(false),
    [tab, V] = S("edit"),
    [jobs, J] = S([]),
    [emails, U] = S(""),
    [batch, H] = S(uid);
  let undoRef = useRef([]),
    redoRef = useRef([]);
  let n = g.nodes.find((x) => x.id === sel),
    d = n?.data || {},
    s = sources[d.event];
  async function catalogs() {
    try {
      let data = await api("catalog");
      Cs(data);
      return data;
    } catch (e) {
      Cs(null);
      throw e;
    }
  }
  async function act(fn) {
    if (busy) return;
    B(true);
    M("");
    try {
      await fn();
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  async function refresh() {
    L(await api("flows"));
  }
  E(() => {
    act(() => Promise.all([refresh(), catalogs()]));
  }, []);
  E(() => {
    let f = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [dirty]);
  function edit(fn) {
    undoRef.current.push(g);
    if (undoRef.current.length > 100) undoRef.current.shift();
    redoRef.current = [];
    D(true);
    G(fn);
  }
  function undo() {
    let v = undoRef.current.pop();
    if (!v) return;
    redoRef.current.push(g);
    G(v);
    D(true);
  }
  function redo() {
    let v = redoRef.current.pop();
    if (!v) return;
    undoRef.current.push(g);
    G(v);
    D(true);
  }
  function patch(data) {
    edit((g) => ({
      ...g,
      nodes: g.nodes.map((x) =>
        x.id === sel ? { ...x, data: { ...x.data, ...data } } : x,
      ),
    }));
  }
  function open(p) {
    I(p.id);
    G(p.graph);
    Q(p.graph.nodes.find((n) => n.type === "trigger")?.id || "");
    T(p.title);
    A(p.active);
    V("edit");
    D(false);
    U("");
    H(uid());
  }
  async function enter(p) {
    open(p);
    await catalogs();
  }
  async function save(live) {
    let r = await api("save", { id, title, active: live, graph: g });
    I(r.id);
    A(live);
    D(false);
    await refresh();
    M(
      live
        ? wp.i18n.__("Saved and enabled.", "dimabozz-visual-email-workflows")
        : wp.i18n.__("Saved and paused.", "dimabozz-visual-email-workflows"),
    );
  }
  function input(k, label, type = "text") {
    return (
      <label>
        {label}
        <input
          type={type}
          value={d[k] ?? ""}
          onChange={(e) => patch({ [k]: e.target.value })}
        />
      </label>
    );
  }
  function select(k, label, opts, onchange) {
    return (
      <label>
        {label}
        <select
          value={d[k]}
          onChange={(e) =>
            onchange ? onchange(e.target.value) : patch({ [k]: e.target.value })
          }
        >
          {Object.entries(opts).map(([v, l]) => (
            <option key={v} value={v} disabled={k === "event" && offline(c, v)}>
              {l}
              {k === "event" && offline(c, v)
                ? wp.i18n.__(
                    " — plugin inactive",
                    "dimabozz-visual-email-workflows",
                  )
                : ""}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <C.Provider value={c}>
      <main className="dbzew">
        <header>
          <small>
            {wp.i18n.__("EMAIL AUTOMATION", "dimabozz-visual-email-workflows")}
          </small>
          <h1>
            {wp.i18n.__(
              "Dimabozz Visual Email Workflows",
              "dimabozz-visual-email-workflows",
            )}
          </h1>
        </header>
        {msg && (
          <p role="status" className="noticebox">
            {msg}
          </p>
        )}
        {id === null ? (
          <>
            <button
              disabled={busy}
              onClick={() =>
                act(() =>
                  enter({
                    id: 0,
                    title: wp.i18n.__(
                      "New workflow",
                      "dimabozz-visual-email-workflows",
                    ),
                    active: false,
                    graph: fresh(),
                  }),
                )
              }
            >
              {wp.i18n.__(
                "＋ Create workflow",
                "dimabozz-visual-email-workflows",
              )}
            </button>
            {list.map((p) => (
              <article key={p.id}>
                <b>{p.title}</b> ·{" "}
                {p.active
                  ? wp.i18n.__("Running", "dimabozz-visual-email-workflows")
                  : wp.i18n.__(
                      "Paused",
                      "dimabozz-visual-email-workflows",
                    )}{" "}
                <button
                  onClick={() =>
                    act(async () => enter(await api("flows", null, p.id)))
                  }
                >
                  {wp.i18n.__("Open", "dimabozz-visual-email-workflows")}
                </button>
              </article>
            ))}
          </>
        ) : (
          <>
            <nav>
              <button
                onClick={() => {
                  if (
                    !dirty ||
                    confirm(
                      wp.i18n.__(
                        "Leave without saving?",
                        "dimabozz-visual-email-workflows",
                      ),
                    )
                  ) {
                    I(null);
                    D(false);
                    M("");
                  }
                }}
              >
                {wp.i18n.__("← Workflows", "dimabozz-visual-email-workflows")}
              </button>
              <input
                aria-label={wp.i18n.__(
                  "Title",
                  "dimabozz-visual-email-workflows",
                )}
                value={title}
                onChange={(e) => {
                  T(e.target.value);
                  D(true);
                }}
              />
              <b>
                {active
                  ? wp.i18n.__("Active", "dimabozz-visual-email-workflows")
                  : wp.i18n.__("Paused", "dimabozz-visual-email-workflows")}
                {dirty ? " •" : ""}
              </b>
              <button disabled={busy} onClick={() => act(() => save(false))}>
                {wp.i18n.__(
                  "Save and pause",
                  "dimabozz-visual-email-workflows",
                )}
              </button>
              <button
                className="primary"
                disabled={busy || !c}
                onClick={() => act(() => save(true))}
              >
                {wp.i18n.__(
                  "Save and enable",
                  "dimabozz-visual-email-workflows",
                )}
              </button>
            </nav>
            <nav>
              <button onClick={undo} disabled={!undoRef.current.length}>
                {wp.i18n.__("↶ Undo", "dimabozz-visual-email-workflows")}
              </button>
              <button onClick={redo} disabled={!redoRef.current.length}>
                {wp.i18n.__("↷ Redo", "dimabozz-visual-email-workflows")}
              </button>
              <button onClick={() => V("edit")}>
                {wp.i18n.__("Editor", "dimabozz-visual-email-workflows")}
              </button>
              {!!id && (
                <>
                  <button onClick={() => V("trace")}>
                    {wp.i18n.__(
                      "Log and diagnostics",
                      "dimabozz-visual-email-workflows",
                    )}
                  </button>
                  <button
                    onClick={() =>
                      act(async () => {
                        J(await api("jobs", null, id));
                        V("jobs");
                      })
                    }
                  >
                    {wp.i18n.__(
                      "Queue / refresh",
                      "dimabozz-visual-email-workflows",
                    )}
                  </button>
                  {g.nodes.some(
                    (n) => n.type === "trigger" && n.data.event === "campaign",
                  ) && (
                    <button onClick={() => V("send")}>
                      {wp.i18n.__(
                        "Recipients and delivery",
                        "dimabozz-visual-email-workflows",
                      )}
                    </button>
                  )}
                </>
              )}
            </nav>
            {tab === "edit" ? (
              <>
                <nav>
                  {Object.entries(titles).map(([k, t]) => (
                    <button
                      key={k}
                      onClick={() => {
                        let a = node(
                          k,
                          80 + (g.nodes.length % 4) * 65,
                          180 + (g.nodes.length % 5) * 45,
                        );
                        edit((g) => ({ ...g, nodes: [...g.nodes, a] }));
                        Q(a.id);
                      }}
                    >
                      ＋ {t}
                    </button>
                  ))}
                </nav>
                <div className="layout">
                  <div
                    className="canvas"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (
                        (e.ctrlKey || e.metaKey) &&
                        e.key.toLowerCase() === "z"
                      ) {
                        e.preventDefault();
                        e.shiftKey ? redo() : undo();
                      } else if (
                        (e.ctrlKey || e.metaKey) &&
                        e.key.toLowerCase() === "y"
                      ) {
                        e.preventDefault();
                        redo();
                      } else if (
                        (e.key === "Backspace" || e.key === "Delete") &&
                        !["INPUT", "TEXTAREA", "SELECT"].includes(
                          e.target.tagName,
                        )
                      ) {
                        e.preventDefault();
                        e.stopPropagation();
                      }
                    }}
                  >
                    <ReactFlow
                      fitView
                      nodes={g.nodes}
                      edges={g.edges}
                      nodeTypes={types}
                      onNodeClick={(_, n) => Q(n.id)}
                      onPaneClick={() => Q("")}
                      onNodesChange={(xs) => {
                        if (xs.some((x) => x.type === "remove")) return;
                        edit((g) => ({
                          ...g,
                          nodes: applyNodeChanges(xs, g.nodes),
                        }));
                      }}
                      onEdgesChange={(xs) => {
                        if (xs.some((x) => x.type === "remove")) return;
                        edit((g) => ({
                          ...g,
                          edges: applyEdgeChanges(xs, g.edges),
                        }));
                      }}
                      onConnect={(v) =>
                        edit((g) => ({
                          ...g,
                          edges: addEdge(
                            v,
                            g.edges.filter(
                              (e) =>
                                e.source !== v.source ||
                                e.sourceHandle !== v.sourceHandle,
                            ),
                          ),
                        }))
                      }
                    >
                      <Background />
                      <Controls />
                      <MiniMap pannable zoomable />
                    </ReactFlow>
                  </div>
                  <aside>
                    {n ? (
                      <>
                        <h2>{titles[n.type]}</h2>
                        {n.type === "trigger" && (
                          <>
                            {select(
                              "event",
                              wp.i18n.__(
                                "When should this workflow start?",
                                "dimabozz-visual-email-workflows",
                              ),
                              Object.fromEntries(
                                Object.entries(events).filter(
                                  ([k]) => k === d.event || !offline(c, k),
                                ),
                              ),
                              (v) =>
                                patch({
                                  event: v,
                                  filter: "",
                                  filterLabel: "",
                                }),
                            )}
                            <label>
                              {wp.i18n.__(
                                "Run limit per user",
                                "dimabozz-visual-email-workflows",
                              )}
                              <input
                                type="number"
                                min="0"
                                max="100000"
                                step="1"
                                value={d.user_limit ?? ""}
                                onChange={(e) =>
                                  patch({ user_limit: e.target.value })
                                }
                                placeholder={wp.i18n.__(
                                  "Unlimited",
                                  "dimabozz-visual-email-workflows",
                                )}
                              />
                            </label>
                            <small>
                              {wp.i18n.__(
                                "Leave blank or enter 0 for unlimited runs. All queued runs count, including past and unfinished runs.",
                                "dimabozz-visual-email-workflows",
                              )}
                            </small>
                            {d.event === "order" && (
                              <small>
                                {wp.i18n.__(
                                  "Runs only at checkout. For later changes, choose “Order status changed”.",
                                  "dimabozz-visual-email-workflows",
                                )}
                              </small>
                            )}
                            {offline(c, d.event) ? (
                              <p className="warn">
                                {wp.i18n.__(
                                  "Activate ",
                                  "dimabozz-visual-email-workflows",
                                )}
                                {d.event === "cf7"
                                  ? "Contact Form 7"
                                  : "WooCommerce"}
                                {wp.i18n.__(
                                  " and refresh the lists.",
                                  "dimabozz-visual-email-workflows",
                                )}
                              </p>
                            ) : (
                              s && (
                                <Picker
                                  key={n.id + d.event}
                                  source={s}
                                  value={d.filter}
                                  old={d.filterLabel}
                                  change={(filter, filterLabel) =>
                                    patch({ filter, filterLabel })
                                  }
                                />
                              )
                            )}
                            {s && (
                              <button
                                disabled={busy}
                                onClick={() =>
                                  act(async () => {
                                    let data = await catalogs();
                                    M(
                                      wp.i18n.__(
                                        "Updated: ",
                                        "dimabozz-visual-email-workflows",
                                      ) +
                                        {
                                          forms: wp.i18n.__(
                                            "forms",
                                            "dimabozz-visual-email-workflows",
                                          ),
                                          roles: wp.i18n.__(
                                            "roles",
                                            "dimabozz-visual-email-workflows",
                                          ),
                                          statuses: wp.i18n.__(
                                            "statuses",
                                            "dimabozz-visual-email-workflows",
                                          ),
                                        }[s] +
                                        " — " +
                                        data[s].length,
                                    );
                                  })
                                }
                              >
                                {busy
                                  ? wp.i18n.__(
                                      "Loading…",
                                      "dimabozz-visual-email-workflows",
                                    )
                                  : {
                                      forms: wp.i18n.__(
                                        "Refresh forms",
                                        "dimabozz-visual-email-workflows",
                                      ),
                                      roles: wp.i18n.__(
                                        "Refresh roles",
                                        "dimabozz-visual-email-workflows",
                                      ),
                                      statuses: wp.i18n.__(
                                        "Refresh statuses",
                                        "dimabozz-visual-email-workflows",
                                      ),
                                    }[s]}
                              </button>
                            )}
                            {d.event === "campaign" && (
                              <>
                                <p>
                                  {wp.i18n.__(
                                    "This workflow will run only for addresses you select and confirm.",
                                    "dimabozz-visual-email-workflows",
                                  )}
                                </p>
                                <button
                                  className="primary"
                                  onClick={() => V("send")}
                                >
                                  {wp.i18n.__(
                                    "Choose recipients →",
                                    "dimabozz-visual-email-workflows",
                                  )}
                                </button>
                              </>
                            )}
                            {d.event === "cf7" && d.filter && (
                              <CF7Fields key={d.filter} formId={d.filter} />
                            )}
                            {d.event === "incoming" && (
                              <IncomingSetup key={id} id={id} />
                            )}
                          </>
                        )}
                        {n.type === "delay" && (
                          <>
                            {select(
                              "mode",
                              wp.i18n.__(
                                "Wait",
                                "dimabozz-visual-email-workflows",
                              ),
                              {
                                minutes: wp.i18n.__(
                                  "Interval",
                                  "dimabozz-visual-email-workflows",
                                ),
                                until: wp.i18n.__(
                                  "Until date",
                                  "dimabozz-visual-email-workflows",
                                ),
                              },
                            )}
                            {d.mode === "until"
                              ? input(
                                  "at",
                                  wp.i18n.__(
                                    "Date and time · ",
                                    "dimabozz-visual-email-workflows",
                                  ) + DBZEW.timezone,
                                  "datetime-local",
                                )
                              : input(
                                  "minutes",
                                  wp.i18n.__(
                                    "Minutes",
                                    "dimabozz-visual-email-workflows",
                                  ),
                                  "number",
                                )}
                          </>
                        )}
                        {n.type === "condition" && (
                          <>
                            {select(
                              "field",
                              wp.i18n.__(
                                "Check",
                                "dimabozz-visual-email-workflows",
                              ),
                              fields,
                              (v) => patch({ field: v, op: "eq", value: "" }),
                            )}
                            {
                              <>
                                {g.nodes.some(
                                  (x) =>
                                    x.type === "trigger" &&
                                    x.data.event === "cf7" &&
                                    x.data.filter,
                                ) && (
                                  <CF7Fields
                                    formId={
                                      g.nodes.find(
                                        (x) =>
                                          x.type === "trigger" &&
                                          x.data.event === "cf7",
                                      ).data.filter
                                    }
                                    onChoose={(field) =>
                                      patch({ field, op: "eq", value: "" })
                                    }
                                  />
                                )}
                                {select(
                                  "op",
                                  wp.i18n.__(
                                    "Comparison",
                                    "dimabozz-visual-email-workflows",
                                  ),
                                  {
                                    eq: wp.i18n.__(
                                      "Equals",
                                      "dimabozz-visual-email-workflows",
                                    ),
                                    gt: wp.i18n.__(
                                      "Greater than",
                                      "dimabozz-visual-email-workflows",
                                    ),
                                    lt: wp.i18n.__(
                                      "Less than",
                                      "dimabozz-visual-email-workflows",
                                    ),
                                    contains: wp.i18n.__(
                                      "Contains",
                                      "dimabozz-visual-email-workflows",
                                    ),
                                  },
                                )}
                                {d.op === "eq" &&
                                ["form_id", "status", "role"].includes(
                                  d.field,
                                ) ? (
                                  <Picker
                                    key={d.field}
                                    allowAll={false}
                                    source={
                                      {
                                        form_id: "forms",
                                        role: "roles",
                                        status: "statuses",
                                      }[d.field]
                                    }
                                    value={d.value}
                                    change={(value) => patch({ value })}
                                  />
                                ) : (
                                  input(
                                    "value",
                                    wp.i18n.__(
                                      "Value",
                                      "dimabozz-visual-email-workflows",
                                    ),
                                  )
                                )}
                              </>
                            }
                          </>
                        )}
                        {n.type === "webhook" &&
                          input(
                            "url",
                            wp.i18n.__(
                              "Destination URL",
                              "dimabozz-visual-email-workflows",
                            ),
                            "url",
                          )}
                        {n.type === "email" && (
                          <Letter
                            key={n.id}
                            d={d}
                            patch={patch}
                            api={api}
                            formId={
                              g.nodes.find(
                                (x) =>
                                  x.type === "trigger" &&
                                  x.data.event === "cf7",
                              )?.data.filter
                            }
                          />
                        )}
                        <hr />
                        <button
                          onClick={() => {
                            edit((g) => ({
                              nodes: g.nodes.filter((x) => x.id !== sel),
                              edges: g.edges.filter(
                                (e) => e.source !== sel && e.target !== sel,
                              ),
                            }));
                            Q("");
                          }}
                        >
                          {wp.i18n.__(
                            "Delete block",
                            "dimabozz-visual-email-workflows",
                          )}
                        </button>
                      </>
                    ) : (
                      <p>
                        {wp.i18n.__(
                          "Select a block on the canvas.",
                          "dimabozz-visual-email-workflows",
                        )}
                      </p>
                    )}
                  </aside>
                </div>
              </>
            ) : tab === "trace" ? (
              <Monitor id={id} active={active} />
            ) : tab === "jobs" ? (
              <section>
                <h2>
                  {wp.i18n.__(
                    "Last 100 runs",
                    "dimabozz-visual-email-workflows",
                  )}
                </h2>
                {!jobs.length
                  ? wp.i18n.__(
                      "Queue is empty",
                      "dimabozz-visual-email-workflows",
                    )
                  : jobs.map((j) => (
                      <article key={j.id}>
                        #{j.id} · {JSON.parse(j.payload).email} · {j.state} ·{" "}
                        {j.note} · {new Date(j.due * 1000).toLocaleString()}
                      </article>
                    ))}
              </section>
            ) : (
              <Audience
                id={id}
                text={emails}
                update={U}
                locked={!id || dirty || !active}
                enable={() => act(() => save(true))}
                ready={!!c}
                busy={busy}
                send={(addresses) =>
                  act(async () => {
                    if (
                      !confirm(
                        wp.i18n.__(
                          "Queue this many addresses: ",
                          "dimabozz-visual-email-workflows",
                        ) +
                          addresses.length +
                          "?",
                      )
                    )
                      return;
                    let r = await api("campaign", {
                      id,
                      emails: addresses.join("\n"),
                      batch,
                    });
                    M(
                      wp.i18n.__(
                        "Queued: ",
                        "dimabozz-visual-email-workflows",
                      ) +
                        r.count +
                        wp.i18n.__(" of ", "dimabozz-visual-email-workflows") +
                        addresses.length +
                        wp.i18n.__(
                          ". See the log for results.",
                          "dimabozz-visual-email-workflows",
                        ),
                    );
                    U("");
                    H(uid());
                    V("trace");
                  })
                }
              />
            )}
            {!!id && !active && (
              <button
                onClick={() =>
                  act(async () => {
                    if (
                      confirm(
                        wp.i18n.__(
                          "Delete this workflow and its queue?",
                          "dimabozz-visual-email-workflows",
                        ),
                      )
                    ) {
                      await api("delete", { id });
                      I(null);
                      D(false);
                      await refresh();
                    }
                  })
                }
              >
                {wp.i18n.__(
                  "Delete workflow",
                  "dimabozz-visual-email-workflows",
                )}
              </button>
            )}
          </>
        )}
      </main>
    </C.Provider>
  );
}
createRoot(document.querySelector("#dbzew-root")).render(<App />);
