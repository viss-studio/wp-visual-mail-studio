import { importMail } from "./layout.mjs";
import React from "react";
import quantum from "../templates/quantumplay.html";
import slots from "./slots.json";
const sources = [quantum],
  titles = ["QuantumPlay — новинки игр"];
const esc = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function values(d) {
  return slots[d.tpl].map(
    ([a, b, k, v], i) =>
      d.edits[i] ??
      v.replace(
        /@@(ASSETS|HOME|SITE)@@/g,
        (_, x) =>
          ({
            ASSETS: DBZEW.images,
            HOME: DBZEW.home,
            SITE: DBZEW.site || "сайта",
          })[x],
      ),
  );
}
export function render(d, preview = false) {
  let s = sources[d.tpl],
    v = values(d),
    attrs = {};
  for (let i = v.length - 1; i >= 0; i--) {
    let [a, b, k] = slots[d.tpl][i],
      x = esc(v[i]);
    if (k === "mark") {
      x = preview ? ' data-ms-node="' + i + '"' : "";
    } else if (k === "text") {
      if (preview) x = `<span data-ms-text="${i}">${x}</span>`;
    }
    s = s.slice(0, a) + x + s.slice(b);
  }
  return s;
}
export function fields(d, id) {
  let r = {};
  for (let i = id - 1; i >= 0; i--) {
    let [, , k] = slots[d.tpl][i];
    if (["text", "mark"].includes(k)) break;
    r[k] = i;
  }
  return r;
}
export default function Templates({ apply, library = [] }) {
  return (
    <label>
      {wp.i18n.__("Email templates", "dimabozz-visual-email-workflows")}
      <select
        value=""
        onChange={(e) => {
          let k = e.target.value;
          if (!k) return;
          if (k.startsWith("u:")) {
            const x = library.find((x) => String(x.key) === k.slice(2));
            if (x) apply(structuredClone(x));
            return;
          }
          let tpl = Number(k);
          apply({
            subject: titles[tpl],
            design: importMail(render({ tpl, edits: {} })),
          });
        }}
      >
        <option value="">
          {wp.i18n.__("Choose a template…", "dimabozz-visual-email-workflows")}
        </option>
        <optgroup
          label={wp.i18n.__("Built-in", "dimabozz-visual-email-workflows")}
        >
          {titles.map((v, i) => (
            <option key={i} value={i}>
              {v}
            </option>
          ))}
        </optgroup>
        <optgroup
          label={wp.i18n.__("My templates", "dimabozz-visual-email-workflows")}
        >
          {library.map((x) => (
            <option key={x.key} value={"u:" + x.key}>
              {x.name}
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  );
}
