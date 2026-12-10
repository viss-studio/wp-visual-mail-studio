import { rowHTML, allowedURL } from "./layout.mjs";
export const names = {
  heading: wp.i18n.__("Heading", "dimabozz-visual-email-workflows"),
  text: wp.i18n.__("Text", "dimabozz-visual-email-workflows"),
  image: wp.i18n.__("Image", "dimabozz-visual-email-workflows"),
  button: wp.i18n.__("Button", "dimabozz-visual-email-workflows"),
  panel: wp.i18n.__("Callout", "dimabozz-visual-email-workflows"),
  line: wp.i18n.__("Divider", "dimabozz-visual-email-workflows"),
  space: wp.i18n.__("Spacer", "dimabozz-visual-email-workflows"),
  columns: wp.i18n.__("Two columns", "dimabozz-visual-email-workflows"),
};
const id = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
export function block(type, props = {}) {
  return {
    id: id(),
    type,
    text:
      {
        heading: wp.i18n.__("Email heading", "dimabozz-visual-email-workflows"),
        text: wp.i18n.__("Your text", "dimabozz-visual-email-workflows"),
        panel: wp.i18n.__(
          "Important information",
          "dimabozz-visual-email-workflows",
        ),
        button: wp.i18n.__("Learn more", "dimabozz-visual-email-workflows"),
      }[type] || "",
    align: ["image", "button"].includes(type) ? "center" : "left",
    color: type === "button" ? "#ffffff" : "#171a18",
    bg: type === "button" ? "#e9512b" : "#f5f6f3",
    size: type === "heading" ? 30 : 16,
    pad: 12,
    width: 170,
    url: "",
    src: "",
    alt: "",
    icon: "",
    ...(type === "columns"
      ? { cells: [block("button"), block("button")] }
      : {}),
    ...props,
  };
}
export const empty = () => ({
  version: 1,
  lang: String(DBZEW.locale || "en_US").startsWith("ru") ? "ru" : "en",
  unsubscribeLabel: wp.i18n.__(
    "Unsubscribe from emails",
    "dimabozz-visual-email-workflows",
  ),
  bg: "#f3f4f1",
  paper: "#ffffff",
  preheader: "",
  blocks: [],
});
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const color = (x, d) => (/^#[a-f0-9]{6}$/i.test(x) ? x : d),
  num = (x, a, b) => Math.max(a, Math.min(b, Number(x) || a));
export const validUrl = (x, img = false) =>
  !x ||
  (!/[\s<>"']/u.test(x) &&
    (img
      ? /^https:\/\/[^/]+/i.test(x)
      : /^(?:https?:\/\/[^/]+|mailto:[^@]+@|tel:\+?\d)/i.test(x) ||
        x === "{{unsubscribe_url}}"));
const table = 'role="presentation" cellpadding="0" cellspacing="0" border="0"',
  font = "font-family:Arial,Helvetica,sans-serif;",
  addr = (x, img) => (validUrl(x, img) ? esc(x) : "");
export function content(b) {
  let a = ["left", "center", "right"].includes(b.align) ? b.align : "left",
    c = color(b.color, "#171a18"),
    bg = color(b.bg, "#f5f6f3"),
    sz = num(b.size, 10, 54),
    st = `${font}text-align:${a};color:${c};font-size:${sz}px;line-height:${Math.round(sz * 1.45)}px;`,
    t = esc(b.text)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/wp.i18n.__([^_]+)__/g, "<em>$1</em>")
      .replace(/\n/g, "<br>"),
    url = addr(b.url),
    wrap = (h) => (url ? `<a href="${url}" style="color:${c}">${h}</a>` : h);
  switch (b.type) {
    case "columns":
      return `<table ${table} width="100%"><tr>${b.cells.map((x, i) => `<td class="${b.stack === false ? "keep" : "col"}" width="${widths(b)[i]}%" valign="top" style="padding:${num(b.gap ?? 8, 0, 80) / 2}px">${content(x)}</td>`).join("")}</tr></table>`;
    case "heading":
      return `<h1 style="margin:0;${st}">${wrap(t)}</h1>`;
    case "image":
      return `<div style="text-align:${a}">${b.src ? wrap(`<img src="${addr(b.src, true)}" alt="${esc(b.alt)}" width="${num(b.width, 16, 600)}" style="max-width:100%;height:auto;border:0;vertical-align:middle">`) : ""}</div>`;
    case "button":
      return `<table ${table} align="${a}"><tr><td align="center" bgcolor="${bg}" style="border-radius:${num(b.radius ?? 8, 0, 100)}px;mso-padding-alt:14px 20px"><a href="${url}" style="display:inline-block;padding:14px 20px;${st}font-weight:bold;text-decoration:none">${b.icon ? `<img src="${addr(b.icon, true)}" width="20" alt="" style="vertical-align:middle;border:0">&nbsp;` : ""}${t}</a></td></tr></table>`;
    case "panel":
      return `<table ${table} width="100%"><tr><td bgcolor="${bg}" style="padding:18px;border-left:4px solid #e9512b;${st}">${wrap(t)}</td></tr></table>`;
    case "line":
      return `<table ${table} width="100%"><tr><td style="border-top:1px solid ${c};font-size:1px;line-height:1px">&nbsp;</td></tr></table>`;
    case "space":
      return `<div style="font-size:1px;line-height:${num(b.size, 1, 80)}px">&nbsp;</div>`;
    default:
      return `<p style="margin:0;${st}">${wrap(t)}</p>`;
  }
}
export function widths(b) {
  return b.cells.length === 2
    ? [num(b.split ?? 50, 10, 90), 100 - num(b.split ?? 50, 10, 90)]
    : [33, 34, 33];
}
export function pads(b) {
  return ["top", "right", "bottom", "left"].map((k, i) =>
    num(b[k] ?? (i % 2 ? 36 : (b.pad ?? 12)), 0, i % 2 ? 250 : 900),
  );
}
export function sectionStyle(b) {
  let photo =
    validUrl(b.photo, true) && /^https:\/\//i.test(b.photo || "")
      ? encodeURI(b.photo).replace(
          /['()]/g,
          (c) => "%" + c.charCodeAt(0).toString(16),
        )
      : "";
  return `padding:${pads(b)
    .map((n) => n + "px")
    .join(
      " ",
    )};${b.fill ? "background-color:" + color(b.fill, "#ffffff") + ";" : ""}${photo ? "background-image:url(" + photo + ");background-size:cover;background-position:center;" : ""}`;
}
export function compile(m, subject) {
  let bg = color(m.bg, "#f3f4f1"),
    paper = color(m.paper, "#ffffff");
  return `<!DOCTYPE html PUBLIC "-//W3C//DTD HTML 4.01 Transitional//EN" "http://www.w3.org/TR/html4/loose.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office" lang="${m.lang === "en" ? "en" : "ru"}"><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="X-UA-Compatible" content="IE=edge"><meta name="x-apple-disable-message-reformatting"><title>${esc(subject)}</title><style type="text/css">table,td{mso-table-lspace:0pt;mso-table-rspace:0pt}img{-ms-interpolation-mode:bicubic}table{border-spacing:0}img{max-width:100%;height:auto}@media only screen and (max-width:660px){.section{padding-left:20px!important;padding-right:20px!important}.col{display:block!important;width:100%!important}.gap{height:16px;display:block}}@media only screen and (max-width:480px){.in{padding-left:20px!important;padding-right:20px!important}.col{display:block!important;width:auto!important}}</style><!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]--></head><body style="margin:0;padding:0;background-color:${bg}"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all;opacity:0">${esc(m.preheader)}</div><table ${table} width="100%" bgcolor="${bg}"><tr><td align="center" style="padding:28px 8px"><!--[if mso]><table ${table} width="${num(m.width ?? 600, 320, 900)}"><tr><td><![endif]--><table ${table} width="${num(m.width ?? 600, 320, 900)}" bgcolor="${paper}" style="width:100%;max-width:${num(m.width ?? 600, 320, 900)}px">${m.blocks.map((b) => (b.type === "layout" ? rowHTML(b) : `<tr><td class="${b.left != null || b.right != null ? "custom-in" : "in"}" style="${sectionStyle(b)}">${content(b)}</td></tr>`)).join("")}${m.blocks.some((b) => b.type === "layout" && rowHTML(b).includes('href="{{unsubscribe_url}}"')) ? "" : `<tr><td align="center" style="padding:20px;${font}font-size:12px"><a href="{{unsubscribe_url}}" style="color:#626963">${esc(m.unsubscribeLabel || "Отписаться от рассылки")}</a></td></tr>`}</table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
}
export function issue(m) {
  if (
    m.blocks.some(
      (b) =>
        !(b.type === "layout"
          ? allowedURL(b.photo, true)
          : validUrl(b.photo, true)),
    )
  )
    return wp.i18n.__(
      "Use an HTTPS URL for the background.",
      "dimabozz-visual-email-workflows",
    );
  if (!m.blocks.length)
    return wp.i18n.__(
      "Add at least one block.",
      "dimabozz-visual-email-workflows",
    );
  for (let b of m.blocks.flatMap((x) => x.cells || [x])) {
    if (b.type === "image" && !b.src)
      return wp.i18n.__("Choose an image.", "dimabozz-visual-email-workflows");
    if (b.type === "button" && (!b.url || !b.text.trim()))
      return wp.i18n.__(
        "Enter a label and link for every button.",
        "dimabozz-visual-email-workflows",
      );
    if (!validUrl(b.url) || !validUrl(b.src, true) || !validUrl(b.icon, true))
      return wp.i18n.__(
        "Check the links. Images must use HTTPS URLs.",
        "dimabozz-visual-email-workflows",
      );
  }
  return "";
}
