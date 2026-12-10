import { LayoutForm } from "./layout-ui.jsx";
import { render } from "./templates.jsx";
import { importMail } from "./layout.mjs";
import Templates from "./templates.jsx";
import Surface from "./surface.jsx";
import { pads } from "./letter.mjs";
import React, { useState as S, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { names, block, empty, compile, issue } from "./letter.mjs";
import "./composer.css";
const tags = {
  name: wp.i18n.__("Name", "dimabozz-visual-email-workflows"),
  email: "Email",
  order_id: wp.i18n.__("Order number", "dimabozz-visual-email-workflows"),
  total: wp.i18n.__("Order total", "dimabozz-visual-email-workflows"),
  status: wp.i18n.__("Status", "dimabozz-visual-email-workflows"),
  role: wp.i18n.__("Role", "dimabozz-visual-email-workflows"),
  form_id: wp.i18n.__("Form", "dimabozz-visual-email-workflows"),
  unsubscribe_url: wp.i18n.__("Unsubscribe", "dimabozz-visual-email-workflows"),
};
function Pick({ onPick, extra }) {
  return (
    <select
      aria-label={wp.i18n.__(
        "Insert variable",
        "dimabozz-visual-email-workflows",
      )}
      value=""
      onChange={(e) => onPick("{{" + e.target.value + "}}")}
    >
      <option value="">
        {wp.i18n.__("Insert variable…", "dimabozz-visual-email-workflows")}
      </option>
      {Object.entries({ ...tags, ...extra }).map(([k, v]) => (
        <option value={k} key={k}>
          {v}
        </option>
      ))}
    </select>
  );
}
function Text({ label, value, change, extra, rich = false }) {
  let ref = useRef(null);
  function insert(a, z = "") {
    let el = ref.current,
      l = el.selectionStart,
      r = el.selectionEnd,
      has = r > l;
    if (!has) {
      el.focus();
      return;
    }
    let mid = value.slice(l, r);
    change(value.slice(0, l) + a + mid + z + value.slice(r));
    requestAnimationFrame(() => {
      el.focus();
      let pos = l + a.length + mid.length + z.length;
      el.setSelectionRange(pos, pos);
    });
  }
  return (
    <div>
      <label>
        {label}
        <textarea
          ref={ref}
          rows={rich ? 4 : 1}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <div className="tools">
        {rich && (
          <>
            <button onClick={() => insert("**", "**")}>
              <b>{wp.i18n.__("Bold", "dimabozz-visual-email-workflows")}</b>
            </button>
            <button onClick={() => insert("__", "__")}>
              <i>{wp.i18n.__("Italic", "dimabozz-visual-email-workflows")}</i>
            </button>
          </>
        )}
        <Pick
          extra={extra}
          onPick={(t) => {
            let el = ref.current;
            let l = el.selectionStart,
              r = el.selectionEnd;
            change(value.slice(0, l) + t + value.slice(r));
            requestAnimationFrame(() => {
              el.focus();
              el.setSelectionRange(l + t.length, l + t.length);
            });
          }}
        />
      </div>
    </div>
  );
}
function Form({ b, set, extra }) {
  let f = (key, label, type = "text") => (
    <label>
      {label}
      <input
        type={type}
        value={b[key] ?? ""}
        onChange={(e) => set({ ...b, [key]: e.target.value })}
      />
    </label>
  );
  function media(key) {
    let picker = window.wp?.media;
    if (!picker)
      return alert(
        wp.i18n.__(
          "Media library unavailable. Paste an HTTPS image URL.",
          "dimabozz-visual-email-workflows",
        ),
      );
    let frame = picker({
      title: wp.i18n.__("Select an image", "dimabozz-visual-email-workflows"),
      library: { type: "image" },
      multiple: false,
    });
    frame.on("select", () => {
      let v = frame.state().get("selection").first().toJSON();
      set({
        ...b,
        [key]: v.url,
        ...(key === "src" ? { alt: v.alt || b.alt } : {}),
      });
    });
    frame.open();
  }
  return (
    <>
      {b.type === "columns" ? (
        b.cells.map((c, i) => {
          let up = (x) =>
            set({ ...b, cells: b.cells.map((v, j) => (j === i ? x : v)) });
          return (
            <fieldset key={i}>
              <legend>
                {wp.i18n.__("Column ", "dimabozz-visual-email-workflows")}
                {i + 1}
              </legend>
              <select
                aria-label={wp.i18n.__(
                  "Column type",
                  "dimabozz-visual-email-workflows",
                )}
                value={c.type}
                onChange={(e) => up(block(e.target.value))}
              >
                {["button", "image", "text", "heading", "panel"].map((k) => (
                  <option key={k} value={k}>
                    {names[k]}
                  </option>
                ))}
              </select>
              <Form b={c} set={up} extra={extra} />
            </fieldset>
          );
        })
      ) : (
        <>
          {!["image", "line", "space"].includes(b.type) && (
            <Text
              label={wp.i18n.__(
                "Block text",
                "dimabozz-visual-email-workflows",
              )}
              value={b.text}
              change={(text) => set({ ...b, text })}
              rich
              extra={extra}
            />
          )}{" "}
          {b.type === "image" && (
            <>
              {f(
                "src",
                wp.i18n.__(
                  "Image URL (HTTPS)",
                  "dimabozz-visual-email-workflows",
                ),
              )}
              <button onClick={() => media("src")}>
                {wp.i18n.__(
                  "Choose from media library",
                  "dimabozz-visual-email-workflows",
                )}
              </button>
              {f(
                "alt",
                wp.i18n.__(
                  "Image description",
                  "dimabozz-visual-email-workflows",
                ),
              )}
              {f(
                "width",
                wp.i18n.__("Width, px", "dimabozz-visual-email-workflows"),
                "number",
              )}
            </>
          )}
          {!["line", "space"].includes(b.type) && (
            <>
              {f(
                "url",
                wp.i18n.__(
                  "Link (required for buttons)",
                  "dimabozz-visual-email-workflows",
                ),
              )}
              <label>
                {wp.i18n.__("Alignment", "dimabozz-visual-email-workflows")}
                <select
                  value={b.align}
                  onChange={(e) => set({ ...b, align: e.target.value })}
                >
                  <option value="left">
                    {wp.i18n.__("Left", "dimabozz-visual-email-workflows")}
                  </option>
                  <option value="center">
                    {wp.i18n.__("Center", "dimabozz-visual-email-workflows")}
                  </option>
                  <option value="right">
                    {wp.i18n.__("Right", "dimabozz-visual-email-workflows")}
                  </option>
                </select>
              </label>
            </>
          )}
          {b.type === "button" && (
            <>
              {f(
                "radius",
                wp.i18n.__(
                  "Corner radius, px",
                  "dimabozz-visual-email-workflows",
                ),
                "number",
              )}
              {f(
                "icon",
                wp.i18n.__(
                  "Button icon (HTTPS)",
                  "dimabozz-visual-email-workflows",
                ),
              )}
              <button onClick={() => media("icon")}>
                {wp.i18n.__("Choose icon", "dimabozz-visual-email-workflows")}
              </button>
            </>
          )}
          {b.type !== "image" && (
            <>
              {f(
                "color",
                wp.i18n.__("Color", "dimabozz-visual-email-workflows"),
                "color",
              )}
              {b.type !== "line" &&
                f(
                  "size",
                  b.type === "space"
                    ? wp.i18n.__(
                        "Height, px",
                        "dimabozz-visual-email-workflows",
                      )
                    : wp.i18n.__(
                        "Font size, px",
                        "dimabozz-visual-email-workflows",
                      ),
                  "number",
                )}
            </>
          )}
          {["panel", "button"].includes(b.type) &&
            f(
              "bg",
              wp.i18n.__("Background color", "dimabozz-visual-email-workflows"),
              "color",
            )}
        </>
      )}
    </>
  );
}
const demo = {
  name: wp.i18n.__("Anna", "dimabozz-visual-email-workflows"),
  email: "demo@example.org",
  order_id: "12345",
  total: "3 500",
  status: "completed",
  role: "customer",
  form_id: "1",
  unsubscribe_url: "https://example.org/",
};
function Studio({
  d,
  patch,
  api,
  close,
  formId,
  initial,
  swap,
  library,
  remember,
}) {
  let [m, M] = S(
      () =>
        initial?.design ||
        ((d.design?.tpl != null || !d.design) && d.body
          ? importMail(d.body)
          : d.design) ||
        empty(),
    ),
    [subject, T] = S(initial?.subject || d.subject || ""),
    [ix, I] = S(0),
    [mobile, P] = S(false),
    [kind, K] = S("text"),
    [email, A] = S(""),
    [msg, N] = S(""),
    [busy, B] = S(false),
    [extra, X] = S({});
  let [tab, Tab] = S(wp.i18n.__("Elements", "dimabozz-visual-email-workflows")),
    [cell, Cell] = S(-1);
  let [path, Path] = S("");
  let b = m.blocks[ix],
    drag = useRef(null),
    dirty = useRef(!!initial),
    past = useRef([]),
    future = useRef([]);
  function update(v) {
    past.current.push(m);
    if (past.current.length > 100) past.current.shift();
    future.current = [];
    dirty.current = true;
    M(v);
    N("");
  }
  function undo() {
    let v = past.current.pop();
    if (!v) return;
    future.current.push(m);
    M(v);
  }
  function redo() {
    let v = future.current.pop();
    if (!v) return;
    past.current.push(m);
    M(v);
  }
  function blocks(bs) {
    update({ ...m, blocks: bs });
  }
  function put(x) {
    blocks(m.blocks.map((v, j) => (j === ix ? x : v)));
  }
  function move(i, j) {
    if (i === null || j < 0 || j >= m.blocks.length) return;
    let arr = [...m.blocks];
    arr.splice(j, 0, arr.splice(i, 1)[0]);
    blocks(arr);
    I(j);
  }
  function leave() {
    if (
      !dirty.current ||
      confirm(
        wp.i18n.__(
          "Close without applying changes?",
          "dimabozz-visual-email-workflows",
        ),
      )
    )
      close();
  }
  useEffect(() => {
    let key = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (
        (e.key === "Backspace" || e.key === "Delete") &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) &&
        !e.target.isContentEditable
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    let root = document.querySelector(".dbzew-compose[role=dialog]");
    root?.addEventListener("keydown", key, true);
    return () => root?.removeEventListener("keydown", key, true);
  }, [m]);
  useEffect(() => {
    let leavePage = (e) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", leavePage);
    return () => window.removeEventListener("beforeunload", leavePage);
  }, []);
  useEffect(() => {
    if (!formId) return;
    let live = true,
      u = new URL(DBZEW.url + "cf7_fields");
    u.searchParams.set("_locale", "user");
    u.searchParams.set("form_id", formId);
    fetch(u, { headers: { "X-WP-Nonce": DBZEW.nonce } })
      .then((r) => r.json())
      .then((rows) => {
        if (live && Array.isArray(rows))
          X(Object.fromEntries(rows.map((r) => [r.token, r.label])));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [formId]);
  let html = compile(m, subject);
  let pre = html.replace(
    /\{\{([\w-]+)\}\}/g,
    (_, k) =>
      demo[k] || wp.i18n.__("Example", "dimabozz-visual-email-workflows"),
  );
  let validate = () =>
    !subject.trim()
      ? wp.i18n.__("Enter a subject.", "dimabozz-visual-email-workflows")
      : issue(m);
  function tpl(which) {
    if (
      m.blocks.length &&
      !confirm(
        wp.i18n.__(
          "Replace the current blocks in the editor?",
          "dimabozz-visual-email-workflows",
        ),
      )
    )
      return;
    update(empty());
    I(0);
  }
  async function test() {
    let err = validate();
    if (err) return N(err);
    if (!email.trim())
      return N(
        wp.i18n.__(
          "Enter the test recipient’s email address.",
          "dimabozz-visual-email-workflows",
        ),
      );
    B(true);
    try {
      await api("test_mail", { id: 0, email, subject, body: html });
      N(
        wp.i18n.__(
          "wp_mail accepted the test email. Check your inbox.",
          "dimabozz-visual-email-workflows",
        ),
      );
    } catch (e) {
      N(e.message);
    } finally {
      B(false);
    }
  }
  return createPortal(
    <div
      className="dbzew dbzew-compose"
      role="dialog"
      aria-modal="true"
      aria-label={wp.i18n.__(
        "Email builder",
        "dimabozz-visual-email-workflows",
      )}
    >
      <header>
        <strong>
          {wp.i18n.__("Email builder", "dimabozz-visual-email-workflows")}
        </strong>
        <button type="button" onClick={undo} disabled={!past.current.length}>
          {wp.i18n.__("↶ Undo", "dimabozz-visual-email-workflows")}
        </button>
        <button type="button" onClick={redo} disabled={!future.current.length}>
          {wp.i18n.__("↷ Redo", "dimabozz-visual-email-workflows")}
        </button>
        <button
          disabled={busy}
          onClick={async () => {
            let err = validate();
            if (err) return N(err);
            let name = prompt(
              wp.i18n.__(
                "Custom template name",
                "dimabozz-visual-email-workflows",
              ),
              subject,
            );
            if (!name?.trim()) return;
            B(true);
            try {
              await remember({ name: name.trim(), subject, design: m });
              N(
                wp.i18n.__(
                  "Saved to My templates.",
                  "dimabozz-visual-email-workflows",
                ),
              );
            } catch (e) {
              N(e.message);
            } finally {
              B(false);
            }
          }}
        >
          {wp.i18n.__("Save as template", "dimabozz-visual-email-workflows")}
        </button>
        <button onClick={leave}>
          {wp.i18n.__("Close", "dimabozz-visual-email-workflows")}
        </button>
        <button
          className="primary"
          onClick={() => {
            let err = validate();
            if (err) return N(err);
            if (
              !d.design &&
              d.body &&
              !confirm(
                wp.i18n.__(
                  "Replace this block’s HTML with the new layout? You can restore the original HTML later.",
                  "dimabozz-visual-email-workflows",
                ),
              )
            )
              return;
            patch({
              design: m,
              subject,
              body: html,
              ...(!d.design
                ? { previousHtml: d.body, previousSubject: d.subject }
                : {}),
            });
            close();
          }}
        >
          {wp.i18n.__("Apply to block", "dimabozz-visual-email-workflows")}
        </button>
      </header>
      {msg && (
        <div role="status" className="noticebox">
          {msg}
        </div>
      )}
      <div className="workgrid">
        <main className="sheetarea">
          <div className="viewtools">
            <button className={!mobile ? "sel" : ""} onClick={() => P(false)}>
              {wp.i18n.__("Desktop", "dimabozz-visual-email-workflows")}
            </button>
            <button className={mobile ? "sel" : ""} onClick={() => P(true)}>
              {wp.i18n.__("Phone", "dimabozz-visual-email-workflows")}
            </button>
            <small>
              {wp.i18n.__(
                "Click to select · Double-click to edit text",
                "dimabozz-visual-email-workflows",
              )}
            </small>
          </div>
          <Surface
            m={m}
            ix={ix}
            cell={cell}
            mobile={mobile}
            choose={(i, j) => {
              I(i);
              Path(typeof j === "string" ? j : "");
              Cell(typeof j === "number" ? j : -1);
              Tab(wp.i18n.__("Settings", "dimabozz-visual-email-workflows"));
            }}
            edit={(i, x) => blocks(m.blocks.map((v, j) => (j === i ? x : v)))}
            add={() =>
              Tab(wp.i18n.__("Elements", "dimabozz-visual-email-workflows"))
            }
            move={move}
          />
        </main>
        <div className="rail">
          <nav>
            {[
              wp.i18n.__("Elements", "dimabozz-visual-email-workflows"),
              wp.i18n.__("Settings", "dimabozz-visual-email-workflows"),
              wp.i18n.__("Email", "dimabozz-visual-email-workflows"),
            ].map((v) => (
              <button
                key={v}
                className={tab === v ? "sel" : ""}
                onClick={() => Tab(v)}
              >
                {v}
              </button>
            ))}
          </nav>
          {tab === wp.i18n.__("Elements", "dimabozz-visual-email-workflows") ? (
            <>
              <h3>
                {wp.i18n.__("Add to canvas", "dimabozz-visual-email-workflows")}
              </h3>
              <div className="tiles">
                {Object.entries({
                  ...names,
                  trio: wp.i18n.__(
                    "Three columns",
                    "dimabozz-visual-email-workflows",
                  ),
                  hero: wp.i18n.__("Cover", "dimabozz-visual-email-workflows"),
                }).map(([k, v], j) => (
                  <button
                    key={k}
                    onClick={() => {
                      let x =
                        k === "trio"
                          ? block("columns", {
                              cells: [
                                block("image"),
                                block("image"),
                                block("image"),
                              ],
                            })
                          : k === "hero"
                            ? block("heading", {
                                text: wp.i18n.__(
                                  "Your headline",
                                  "dimabozz-visual-email-workflows",
                                ),
                                fill: "#244d3b",
                                color: "#ffffff",
                                top: 180,
                                bottom: 30,
                                align: "center",
                              })
                            : block(k);
                      let at = m.blocks.length ? ix + 1 : 0,
                        bs = [...m.blocks];
                      bs.splice(at, 0, x);
                      blocks(bs);
                      I(at);
                      Cell(-1);
                      Tab(
                        wp.i18n.__(
                          "Settings",
                          "dimabozz-visual-email-workflows",
                        ),
                      );
                    }}
                  >
                    <b>
                      {["H", "¶", "▧", "▣", "❝", "─", "↕", "◫", "▥", "▨"][j]}
                    </b>
                    {v}
                  </button>
                ))}
              </div>
              <hr />
              <Templates
                library={library}
                apply={(v) => {
                  if (
                    !dirty.current ||
                    confirm(
                      wp.i18n.__(
                        "Replace the current draft?",
                        "dimabozz-visual-email-workflows",
                      ),
                    )
                  )
                    swap(v);
                }}
              />
            </>
          ) : tab === wp.i18n.__("Email", "dimabozz-visual-email-workflows") ? (
            <>
              <Text
                label={wp.i18n.__(
                  "Email subject",
                  "dimabozz-visual-email-workflows",
                )}
                value={subject}
                change={(v) => {
                  dirty.current = true;
                  T(v);
                }}
                extra={extra}
              />
              <Text
                label={wp.i18n.__(
                  "Preheader",
                  "dimabozz-visual-email-workflows",
                )}
                value={m.preheader}
                change={(v) => update({ ...m, preheader: v })}
                extra={extra}
              />
              <label>
                {wp.i18n.__(
                  "Email width, px",
                  "dimabozz-visual-email-workflows",
                )}
                <input
                  type="number"
                  min="320"
                  max="900"
                  value={m.width ?? 600}
                  onChange={(e) =>
                    update({
                      ...m,
                      width: Math.max(
                        320,
                        Math.min(900, Number(e.target.value)),
                      ),
                    })
                  }
                />
              </label>
              {["bg", "paper"].map((k, j) => (
                <label key={k}>
                  {j
                    ? wp.i18n.__(
                        "Email background",
                        "dimabozz-visual-email-workflows",
                      )
                    : wp.i18n.__(
                        "Page background",
                        "dimabozz-visual-email-workflows",
                      )}
                  <input
                    type="color"
                    value={m[k]}
                    onChange={(e) => update({ ...m, [k]: e.target.value })}
                  />
                </label>
              ))}
              <label>
                {wp.i18n.__(
                  "Test email address",
                  "dimabozz-visual-email-workflows",
                )}
                <input
                  type="email"
                  value={email}
                  onChange={(e) => A(e.target.value)}
                />
              </label>
              <button disabled={busy} onClick={test}>
                {wp.i18n.__("Send test", "dimabozz-visual-email-workflows")}
              </button>
              <hr />
              <button onClick={() => tpl(0)}>
                {wp.i18n.__("Clear canvas", "dimabozz-visual-email-workflows")}
              </button>
            </>
          ) : !b ? (
            <p>
              {wp.i18n.__(
                "Add your first element.",
                "dimabozz-visual-email-workflows",
              )}
            </p>
          ) : (
            <>
              <h3>
                {cell >= 0 && b.cells
                  ? wp.i18n.__("Column ", "dimabozz-visual-email-workflows") +
                    (cell + 1)
                  : names[b.type] ||
                    wp.i18n.__(
                      "Template section",
                      "dimabozz-visual-email-workflows",
                    )}
              </h3>
              <div className="actions">
                <button onClick={() => move(ix, ix - 1)}>↑</button>
                <button onClick={() => move(ix, ix + 1)}>↓</button>
                <button
                  onClick={() => {
                    let bs = [...m.blocks];
                    bs.splice(ix + 1, 0, { ...b, id: block(b.type).id });
                    blocks(bs);
                    I(ix + 1);
                  }}
                >
                  {wp.i18n.__("Duplicate", "dimabozz-visual-email-workflows")}
                </button>
                <button
                  onClick={() => {
                    if (
                      confirm(
                        wp.i18n.__(
                          "Delete this section?",
                          "dimabozz-visual-email-workflows",
                        ),
                      )
                    ) {
                      blocks(m.blocks.filter((_, j) => j !== ix));
                      I(Math.max(0, ix - 1));
                      Cell(-1);
                    }
                  }}
                >
                  {wp.i18n.__("Delete", "dimabozz-visual-email-workflows")}
                </button>
              </div>
              {b.type === "layout" ? (
                <LayoutForm b={b} set={put} path={path} select={Path} />
              ) : b.cells ? (
                <>
                  <label>
                    {wp.i18n.__(
                      "Column element",
                      "dimabozz-visual-email-workflows",
                    )}
                    <select
                      value={cell}
                      onChange={(e) => Cell(Number(e.target.value))}
                    >
                      <option value={-1}>
                        {wp.i18n.__(
                          "Row settings",
                          "dimabozz-visual-email-workflows",
                        )}
                      </option>
                      {b.cells.map((x, j) => (
                        <option value={j} key={j}>
                          {j + 1}. {names[x.type]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {cell >= 0 && b.cells[cell] && (
                    <>
                      <select
                        aria-label={wp.i18n.__(
                          "Element type",
                          "dimabozz-visual-email-workflows",
                        )}
                        value={b.cells[cell].type}
                        onChange={(e) =>
                          put({
                            ...b,
                            cells: b.cells.map((v, j) =>
                              j === cell ? block(e.target.value) : v,
                            ),
                          })
                        }
                      >
                        {["text", "button", "heading", "image", "panel"].map(
                          (k) => (
                            <option key={k} value={k}>
                              {names[k]}
                            </option>
                          ),
                        )}
                      </select>
                      <Form
                        b={b.cells[cell]}
                        set={(x) =>
                          put({
                            ...b,
                            cells: b.cells.map((v, j) => (j === cell ? x : v)),
                          })
                        }
                        extra={extra}
                      />
                    </>
                  )}
                  {b.cells.length === 2 && (
                    <label>
                      {wp.i18n.__(
                        "Left column, %",
                        "dimabozz-visual-email-workflows",
                      )}
                      <input
                        type="range"
                        min="10"
                        max="90"
                        value={b.split ?? 50}
                        onChange={(e) =>
                          put({ ...b, split: Number(e.target.value) })
                        }
                      />
                    </label>
                  )}
                  <label>
                    {wp.i18n.__("Gap, px", "dimabozz-visual-email-workflows")}
                    <input
                      type="number"
                      min="0"
                      max="80"
                      value={b.gap ?? 8}
                      onChange={(e) =>
                        put({
                          ...b,
                          gap: Math.min(80, Math.max(0, +e.target.value)),
                        })
                      }
                    />
                  </label>
                  <label>
                    <span>
                      <input
                        type="checkbox"
                        checked={b.stack !== false}
                        onChange={(e) => put({ ...b, stack: e.target.checked })}
                      />
                      {wp.i18n.__(
                        " Stack on mobile",
                        "dimabozz-visual-email-workflows",
                      )}
                    </span>
                  </label>
                </>
              ) : (
                <Form b={b} extra={extra} set={put} />
              )}
              <hr />
              <h3>
                {wp.i18n.__("Section", "dimabozz-visual-email-workflows")}
              </h3>
              <label>
                {wp.i18n.__(
                  "Background color",
                  "dimabozz-visual-email-workflows",
                )}
                <input
                  type="color"
                  value={b.fill || m.paper}
                  onChange={(e) => put({ ...b, fill: e.target.value })}
                />
              </label>
              <label>
                {wp.i18n.__(
                  "Background image · HTTPS",
                  "dimabozz-visual-email-workflows",
                )}
                <input
                  value={b.photo || ""}
                  onChange={(e) => put({ ...b, photo: e.target.value })}
                />
              </label>
              <button
                onClick={() => {
                  if (!window.wp?.media)
                    return N(
                      wp.i18n.__(
                        "Paste an HTTPS image URL.",
                        "dimabozz-visual-email-workflows",
                      ),
                    );
                  let frame = wp.media({
                    title: wp.i18n.__(
                      "Section background",
                      "dimabozz-visual-email-workflows",
                    ),
                    library: { type: "image" },
                    multiple: false,
                  });
                  frame.on("select", () =>
                    put({
                      ...b,
                      photo: frame.state().get("selection").first().toJSON()
                        .url,
                    }),
                  );
                  frame.open();
                }}
              >
                {wp.i18n.__(
                  "Choose background from media library",
                  "dimabozz-visual-email-workflows",
                )}
              </button>
              <div className="padfields">
                {["top", "right", "bottom", "left"].map((k, j) => (
                  <label key={k}>
                    {
                      [
                        wp.i18n.__("Top", "dimabozz-visual-email-workflows"),
                        wp.i18n.__("Right", "dimabozz-visual-email-workflows"),
                        wp.i18n.__("Bottom", "dimabozz-visual-email-workflows"),
                        wp.i18n.__("Left", "dimabozz-visual-email-workflows"),
                      ][j]
                    }
                    <input
                      type="number"
                      value={pads(b)[j]}
                      onChange={(e) =>
                        put({ ...b, [k]: Number(e.target.value) })
                      }
                    />
                  </label>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
function inertPreview(raw) {
  let doc = new DOMParser().parseFromString(raw, "text/html");
  doc
    .querySelectorAll(
      "base,meta[http-equiv],script,iframe,object,embed,form,area,svg,link",
    )
    .forEach((x) => x.remove());
  doc.querySelectorAll("a").forEach((x) => {
    x.removeAttribute("href");
    x.removeAttribute("target");
  });
  return "<!doctype html>" + doc.documentElement.outerHTML;
}
function RawTest({ d, api }) {
  let [email, A] = S(""),
    [msg, N] = S(""),
    [busy, B] = S(false);
  return (
    <fieldset>
      <legend>
        {wp.i18n.__("HTML email test", "dimabozz-visual-email-workflows")}
      </legend>
      <label>
        {wp.i18n.__("Recipient address", "dimabozz-visual-email-workflows")}
        <input type="email" value={email} onChange={(e) => A(e.target.value)} />
      </label>
      <button
        disabled={busy || !email.trim()}
        onClick={async () => {
          B(true);
          try {
            await api("test_mail", {
              id: 0,
              email,
              subject: d.subject,
              body: d.body,
            });
            N(
              wp.i18n.__(
                "wp_mail accepted the test email. Check your inbox.",
                "dimabozz-visual-email-workflows",
              ),
            );
          } catch (e) {
            N(e.message);
          } finally {
            B(false);
          }
        }}
      >
        {wp.i18n.__("Send test", "dimabozz-visual-email-workflows")}
      </button>
      <p role="status">{msg}</p>
    </fieldset>
  );
}
export default function Letter({ d, patch, api, formId }) {
  let [open, O] = S(false),
    [draft, Draft] = S(null);
  let [rev, R] = S(0),
    [library, L] = S([]),
    [err, Err] = S("");
  useEffect(() => {
    let active = true;
    api("letter_templates")
      .then((x) => {
        if (active) L(x);
      })
      .catch((e) => {
        if (active) Err(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function remember(v) {
    const x = await api("letter_template_save", v);
    L((old) => [x, ...old]);
  }
  function swap(v) {
    Draft(v);
    R((n) => n + 1);
    O(true);
  }
  let end = () => {
    O(false);
    Draft(null);
  };
  return (
    <>
      <Templates library={library} apply={swap} />
      {err && <p role="status">{err}</p>}
      <p>
        <button className="primary" onClick={() => O(true)}>
          {wp.i18n.__("Open email builder", "dimabozz-visual-email-workflows")}
        </button>
      </p>
      {open && (
        <Studio
          key={rev}
          swap={swap}
          {...{ d, patch, api, formId, library, remember }}
          initial={draft}
          close={end}
        />
      )}{" "}
      {d.design ? (
        <>
          <b>{d.subject}</b>
          <p>
            {d.design.tpl != null
              ? wp.i18n.__(
                  "Editable template",
                  "dimabozz-visual-email-workflows",
                )
              : wp.i18n.sprintf(
                  wp.i18n._n(
                    "Visual layout · %d block",
                    "Visual layout · %d blocks",
                    d.design.blocks.length,
                    "dimabozz-visual-email-workflows",
                  ),
                  d.design.blocks.length,
                )}
          </p>
          <details>
            <summary>
              {wp.i18n.__("Compiled HTML", "dimabozz-visual-email-workflows")}
            </summary>
            <textarea readOnly rows="8" value={d.body} />
          </details>
          {d.previousHtml && (
            <button
              onClick={() => {
                if (
                  confirm(
                    wp.i18n.__(
                      "Restore the email from before you used the builder?",
                      "dimabozz-visual-email-workflows",
                    ),
                  )
                )
                  patch({
                    body: d.previousHtml,
                    subject: d.previousSubject,
                    design: null,
                    previousHtml: null,
                  });
              }}
            >
              {wp.i18n.__(
                "Restore original email",
                "dimabozz-visual-email-workflows",
              )}
            </button>
          )}
        </>
      ) : (
        <>
          <label>
            {wp.i18n.__("Subject", "dimabozz-visual-email-workflows")}
            <input
              value={d.subject}
              onChange={(e) => patch({ subject: e.target.value })}
            />
          </label>
          <label>
            HTML + CSS
            <textarea
              rows="12"
              value={d.body}
              onChange={(e) => patch({ body: e.target.value })}
            />
          </label>
          <details>
            <summary>
              {wp.i18n.__("HTML preview", "dimabozz-visual-email-workflows")}
            </summary>
            <iframe
              sandbox=""
              style={{ pointerEvents: "none" }}
              tabIndex={-1}
              title={wp.i18n.__(
                "HTML preview",
                "dimabozz-visual-email-workflows",
              )}
              srcDoc={
                '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; img-src https: data:">' +
                inertPreview(d.body)
              }
            />
          </details>
          <RawTest d={d} api={api} />
        </>
      )}
    </>
  );
}
