// Restricted presentation tree; never mount imported markup or executable attributes.
const tags = new Set(
  "table tbody thead tfoot tr td th colgroup col div span p h1 h2 h3 h4 h5 h6 a img br hr strong b em i u small ul ol li center font blockquote".split(
    " ",
  ),
);
const attrs = new Set(
  "align valign width height bgcolor background border cellspacing cellpadding colspan rowspan role alt title href src class color face size style".split(
    " ",
  ),
);
const voids = new Set(["img", "br", "hr", "col"]);
export const escape = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const allowedURL = (v, image = false) =>
  !v ||
  (!/[\s<>"'\\]/.test(v) &&
    (image
      ? /^https?:\/\//i
      : /^(?:https?:\/\/|mailto:|tel:|\{\{unsubscribe_url\}\}$)/i
    ).test(v));
function attr(k, v) {
  if (!attrs.has(k)) return "";
  if (["href", "src", "background"].includes(k) && !allowedURL(v, k !== "href"))
    return "";
  if (
    k === "style" &&
    /(?:expression|javascript|behavior:|@import|[-]moz-binding)/i.test(v)
  )
    return "";
  return ` ${k}="${escape(v)}"`;
}
export function treeHTML(n, path = "", interactive = false) {
  if (typeof n === "string") return escape(n);
  if (!n || !tags.has(n.t)) return "";
  let a = Object.entries(n.a || {})
    .map(([k, v]) => attr(k, v))
    .join("");
  return (
    `<${n.t}${a}${interactive ? ' data-path="' + path + '"' : ""}>` +
    (voids.has(n.t)
      ? ""
      : (n.c || [])
          .map((c, i) => treeHTML(c, path + "." + i, interactive))
          .join("") + `</${n.t}>`)
  );
}
function read(n) {
  if (n.nodeType === 3) return n.data;
  if (n.nodeType !== 1) return null;
  let t = n.localName;
  if (!tags.has(t)) return null;
  return {
    t,
    a: Object.fromEntries(
      Array.from(n.attributes)
        .filter(({ name, value }) => attr(name, value))
        .map((x) => [x.name, x.value]),
    ),
    c: Array.from(n.childNodes)
      .map(read)
      .filter((v) => v !== null),
  };
}
export function importMail(html) {
  let doc = new DOMParser().parseFromString(html, "text/html"),
    table =
      doc.querySelector("table.sheet") ||
      Array.from(doc.querySelectorAll("table")).find(
        (x) => x.style.maxWidth && x.closest("td"),
      ),
    rows = table
      ? Array.from(table.rows).filter((r) => r.closest("table") === table)
      : [],
    bg = doc.querySelector("table")?.getAttribute("bgcolor") || "#f3f4f1";
  let blocks = (
    rows.length
      ? rows.map((r) => (r.cells.length === 1 ? r.cells[0] : r))
      : Array.from(doc.body.children)
  )
    .map((el) => {
      let n = read(el);
      if (!n) return null;
      if (el.tagName === "TR") n = { t: "table", a: { width: "100%" }, c: [n] };
      if (n.t !== "td") n = { t: "td", a: {}, c: [n] };
      let style = el.style;
      let b = {
        type: "layout",
        id: Math.random().toString(36).slice(2),
        node: n,
        fill: el.getAttribute("bgcolor") || "",
        photo: el.getAttribute("background") || "",
      };
      for (let k of ["top", "right", "bottom", "left"])
        b[k] =
          parseFloat(style["padding" + k[0].toUpperCase() + k.slice(1)]) || 0;
      return b;
    })
    .filter(Boolean);
  if (!blocks.length && doc.body.textContent.trim())
    blocks.push({ type: "text", id: "legacy", text: doc.body.textContent });
  return {
    version: 2,
    width: Number(table?.getAttribute("width")) || 600,
    bg,
    paper: "#ffffff",
    preheader:
      doc.querySelector('body>span,body>div[style*="display:none"]')
        ?.textContent || "",
    blocks,
  };
}
export function root(b) {
  let n = b.node;
  let a = { ...n.a },
    s = (a.style || "")
      .split(";")
      .filter(
        (v) =>
          !/^\s*(padding(?:-[\w]+)?|background(?:-image|-color)?)\s*:/i.test(v),
      )
      .join(";");
  delete a.background;
  delete a.bgcolor;
  if (b.fill && /^#[\da-f]{3,6}$/i.test(b.fill)) a.bgcolor = b.fill;
  if (b.photo && allowedURL(b.photo, true) && !/[()]/.test(b.photo)) {
    a.background = b.photo;
    s += `;background-image:url('${b.photo}');background-size:cover;background-position:center`;
  }
  a.style =
    s +
    ";padding:" +
    ["top", "right", "bottom", "left"]
      .map((k) => Math.max(0, Math.min(900, +b[k] || 0)) + "px")
      .join(" ") +
    ";";
  return { ...n, a };
}
export const rowHTML = (b) => "<tr>" + treeHTML(root(b)) + "</tr>";
