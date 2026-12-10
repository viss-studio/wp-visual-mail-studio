import { LayoutView } from "./layout-ui.jsx";
import React, { useState } from "react";
import { content, pads, widths, names, validUrl } from "./letter.mjs";
const limit = (n, min, max) => Math.min(max, Math.max(min, Math.round(n)));
function Handle({
  name,
  axis,
  value,
  sign = 1,
  scale = 1,
  max,
  min = 0,
  change,
  style,
  kind = "",
}) {
  let [held, H] = useState(false);
  let ref = React.useRef(null);
  return (
    <button
      type="button"
      title={name + " · " + value}
      aria-label={name}
      className={"grip " + kind + (held ? " held" : "")}
      style={style}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        ref.current = [axis === "x" ? e.clientX : e.clientY, value];
        e.currentTarget.setPointerCapture(e.pointerId);
        H(true);
      }}
      onPointerMove={(e) => {
        if (ref.current)
          change(
            limit(
              ref.current[1] +
                ((axis === "x" ? e.clientX : e.clientY) - ref.current[0]) *
                  sign *
                  scale,
              min,
              max,
            ),
          );
      }}
      onLostPointerCapture={() => {
        ref.current = null;
        H(false);
      }}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (
          ["ArrowUp", "ArrowRight", "ArrowLeft", "ArrowDown"].includes(e.key)
        ) {
          e.preventDefault();
          change(
            limit(
              value + (["ArrowRight", "ArrowUp"].includes(e.key) ? 1 : -1),
              min,
              max,
            ),
          );
        }
      }}
    >
      {held ? (
        <em>
          {value}
          {kind === "split" ? "%" : " px"}
        </em>
      ) : null}
    </button>
  );
}
function Atom({ b, select, active, set }) {
  let [ed, E] = useState(false);
  let editable = ["heading", "button", "text", "panel"].includes(b.type);
  if (ed && active)
    return (
      <textarea
        className="liveText"
        aria-label={wp.i18n.__(
          "Canvas text",
          "dimabozz-visual-email-workflows",
        )}
        autoFocus
        style={{ fontSize: b.size, textAlign: b.align }}
        rows={Math.min(12, Math.max(1, b.text.split("\n").length))}
        value={b.text}
        onChange={(e) => set({ ...b, text: e.target.value })}
        onBlur={() => E(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") E(false);
        }}
      />
    );
  let markup = content(b)
    .replace(/<a\b[^>]*style="([^"]*)"[^>]*>/g, '<span style="$1">')
    .replace(/<\/a>/g, "</span>");
  return (
    <div
      className="atom"
      tabIndex={0}
      onClick={select}
      onDoubleClick={() => editable && E(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          select();
          if (editable) E(true);
        }
      }}
      dangerouslySetInnerHTML={{
        __html:
          b.type === "image" && !b.src
            ? '<div class="placeholder">' +
              wp.escapeHtml.escapeHTML(
                wp.i18n.__("＋ Image", "dimabozz-visual-email-workflows"),
              ) +
              "</div>"
            : markup,
      }}
    />
  );
}
export default function Surface({
  m,
  ix,
  cell,
  choose,
  edit,
  mobile,
  add,
  move,
}) {
  let drag = React.useRef(null),
    grid = React.useRef(null);
  return (
    <div className="workspace" style={{ backgroundColor: m.bg }}>
      <div
        className={"paper " + (mobile ? "narrow" : "")}
        style={{ background: m.paper, width: mobile ? 375 : m.width || 600 }}
      >
        {m.blocks.map((b, i) => {
          let p = pads(b),
            sel = i === ix,
            assign = (x) => edit(i, x),
            cc = (j, x) =>
              assign({ ...b, cells: b.cells.map((c, k) => (k === j ? x : c)) }),
            split = b.cells && widths(b);
          return (
            <div
              key={b.id}
              className={"sheetrow " + (sel ? "on" : "")}
              onClick={() => choose(i, -1)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (drag.current != null) {
                  move(drag.current, i);
                  drag.current = null;
                }
              }}
              style={{
                padding:
                  b.type === "layout"
                    ? 0
                    : p
                        .map(
                          (v, k) =>
                            (mobile &&
                            k % 2 &&
                            b.left == null &&
                            b.right == null
                              ? 20
                              : v) + "px",
                        )
                        .join(" "),
                backgroundColor: b.fill,
                backgroundImage:
                  b.photo && validUrl(b.photo, true)
                    ? `url("${b.photo}")`
                    : undefined,
              }}
            >
              {sel && (
                <div
                  className="badge"
                  draggable
                  onDragStart={() => (drag.current = i)}
                  onDragEnd={() => (drag.current = null)}
                >
                  ⠿ {names[b.type]}
                </div>
              )}
              {b.type === "layout" ? (
                <LayoutView b={b} choose={(path) => choose(i, path)} />
              ) : b.cells ? (
                <div
                  className={
                    "cells " + (mobile && b.stack !== false ? "stack" : "")
                  }
                  ref={sel ? grid : null}
                  style={{
                    gridTemplateColumns: split
                      .map((v) => `minmax(0,${v}fr)`)
                      .join(" "),
                  }}
                >
                  {b.cells.map((c, j) => (
                    <div
                      className={sel && cell === j ? "chosenCell" : ""}
                      key={j}
                      style={{ padding: (b.gap ?? 8) / 2 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        choose(i, j);
                      }}
                    >
                      <Atom
                        b={c}
                        active={sel && cell === j}
                        select={() => choose(i, j)}
                        set={(x) => cc(j, x)}
                      />
                    </div>
                  ))}
                  {sel &&
                    b.cells.length === 2 &&
                    !(mobile && b.stack !== false) && (
                      <Handle
                        kind="split"
                        axis="x"
                        name={wp.i18n.__(
                          "Column width",
                          "dimabozz-visual-email-workflows",
                        )}
                        value={split[0]}
                        scale={100 / (grid.current?.offsetWidth || 500)}
                        min={10}
                        max={90}
                        style={{ left: split[0] + "%" }}
                        change={(v) => assign({ ...b, split: v })}
                      />
                    )}
                </div>
              ) : (
                <Atom
                  b={b}
                  active={sel}
                  select={() => choose(i, -1)}
                  set={assign}
                />
              )}{" "}
              {sel && (
                <div className="bands" aria-hidden="true">
                  {p.map((v, j) => (
                    <i
                      key={j}
                      className={"band b" + j}
                      style={j % 2 ? { width: v } : { height: v }}
                    />
                  ))}
                </div>
              )}
              {sel &&
                ["top", "right", "bottom", "left"].map((k, j) => (
                  <Handle
                    key={k}
                    kind={k}
                    axis={j % 2 ? "x" : "y"}
                    name={
                      wp.i18n.__(
                        "Padding: ",
                        "dimabozz-visual-email-workflows",
                      ) +
                      [
                        wp.i18n.__("top", "dimabozz-visual-email-workflows"),
                        wp.i18n.__("right", "dimabozz-visual-email-workflows"),
                        wp.i18n.__("bottom", "dimabozz-visual-email-workflows"),
                        wp.i18n.__("left", "dimabozz-visual-email-workflows"),
                      ][j]
                    }
                    value={p[j]}
                    sign={j === 1 || j === 2 ? -1 : 1}
                    max={j % 2 ? 250 : 900}
                    change={(v) => assign({ ...b, [k]: v })}
                  />
                ))}
            </div>
          );
        })}
        <button className="addmore" onClick={add}>
          {wp.i18n.__("＋ Add block", "dimabozz-visual-email-workflows")}
        </button>
      </div>
    </div>
  );
}
