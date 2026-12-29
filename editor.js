import { allowed, element, explain } from "./view.js";

const KINDS = { eq: "дорівнює", min: "не менше", max: "не більше", range: "від і до", one_of: "одне з", any: "без вимоги" };
const YES_NO = [["true", "так"], ["false", "ні"]];

const numeric = (v) => v.type === "number" || v.type === "int" || (Array.isArray(v.value) && v.value.length > 0 && v.value.every((item) => typeof item === "number"));
const many = (v, kind) => kind === "one_of" || (v.type === "list" && kind !== "range");

export function editable(v) {
  const parts = [v.value].flat();
  return v.type !== "block" && v.kind !== "any" && v.kinds.length > 0 && !parts.some((item) => item !== null && typeof item === "object");
}

export function parse(v, kind, raw) {
  const one = (text) => {
    if (v.type === "bool") return text === "true";
    if (!numeric(v)) return text;
    const number = Number(text.trim().replace(",", "."));
    if (!text.trim() || !Number.isFinite(number)) throw new Error("Потрібне число.");
    return number;
  };
  if (kind === "range") return [one(raw[0] ?? ""), one(raw[1] ?? "")];
  if (!many(v, kind)) return one(raw[0] ?? "");
  const found = raw.filter((text) => text !== "").map(one);
  if (kind === "one_of" && !found.length) throw new Error("Потрібне хоча б одне значення.");
  return found;
}

export function unchanged(v, { kind, unit, value }) {
  return kind === v.kind && unit === v.unit && JSON.stringify(value) === JSON.stringify(v.value);
}

export function inOrder(picked, was) {
  const place = (name) => (was.includes(name) ? was.indexOf(name) : was.length);
  return [...picked].sort((a, b) => place(a) - place(b));
}

const MAX_LINK = 7000;
const NOTE = "Values only: no document and no personal data in this request.";

export function request(issues, description, text) {
  const config = JSON.parse(text);
  const make = (shown) => {
    const link = new URL(issues);
    link.searchParams.set("title", `Preset request: based on ${config.meta.extends?.[0] ?? "a preset"}`);
    link.searchParams.set("body", `${description.trim()}\n\n${NOTE}\n\n${shown}`);
    return link.href;
  };
  const full = make("```json\n" + JSON.stringify(config, null, 2) + "\n```");
  return full.length <= MAX_LINK ? full : make("The config is too long for a link: attach the downloaded file to this request.");
}

export function configOf(base, id, edits, day) {
  const config = { meta: { ...base.meta, id } };
  for (const [path, { v, kind, unit, value }] of edits) {
    const leaf = { [kind]: value, src: `owner:${day}` };
    if (unit) leaf.unit = unit;
    if (v.severity) leaf.severity = v.severity;
    if (v.tol !== null && kind === v.kind && unit === v.unit) leaf.tol = v.tol;
    let names = path.split(".");
    let table = config;
    if (names[0] === "structure" && names[1] === "element") {
      const entries = ((config.structure ??= {}).element ??= []);
      table = entries.find((entry) => entry.id === names[2]);
      if (!table) entries.push((table = { id: names[2] }));
      names = names.slice(3);
    }
    for (const name of names.slice(0, -1)) table = table[name] ??= {};
    table[names.at(-1)] = leaf;
  }
  return config;
}

function choose(options, picked, several = false) {
  const made = element("select", "form-select form-select-sm");
  made.multiple = several;
  made.append(...options.map(([value, label]) => new Option(label, value, false, picked.includes(value))));
  return made;
}

function input(v, text, label) {
  const made = element("input", "form-control form-control-sm");
  if (numeric(v)) made.inputMode = "decimal";
  made.value = text;
  made.setAttribute("aria-label", label);
  return made;
}

function fields(v, kind) {
  const said = v.value === null ? [] : [v.value].flat().map(String);
  const options = v.type === "bool" ? YES_NO : v.choices.map((name) => [name, v.choice_labels[name] ?? name]);
  if (options.length && kind !== "range") {
    const made = choose(options, said, many(v, kind));
    made.setAttribute("aria-label", "Значення");
    return { nodes: [made], read: () => inOrder([...made.selectedOptions].map((option) => option.value), said) };
  }
  if (kind === "range") {
    const pair = [input(v, said[0] ?? "", "Від"), input(v, said[1] ?? said[0] ?? "", "До")];
    return { nodes: pair, read: () => pair.map((made) => made.value) };
  }
  if (many(v, kind)) {
    const area = element("textarea", "form-control form-control-sm");
    area.value = said.join("\n");
    area.setAttribute("aria-label", "Значення, по одному в рядку");
    return { nodes: [element("small", "text-body-secondary", "По одному значенню в рядку."), area], read: () => area.value.split("\n") };
  }
  const made = input(v, said[0] ?? "", "Значення");
  return { nodes: [made], read: () => [made.value] };
}

function form(v, shown, apply, close) {
  const kinds = choose(v.kinds.map((name) => [name, KINDS[name] ?? name]), [shown.kind]);
  kinds.setAttribute("aria-label", "Вид вимоги");
  kinds.hidden = v.kinds.length < 2;
  const units = v.units.length ? choose(v.units.map((name) => [name, v.unit_labels[name] ?? name]), [shown.unit]) : null;
  units?.setAttribute("aria-label", "Одиниця");
  const values = element("div", "d-grid gap-1");
  let current;
  const draw = () => {
    current = fields(shown, kinds.value);
    values.replaceChildren(...current.nodes);
  };
  kinds.addEventListener("change", draw);
  draw();
  const refused = element("div", "text-danger small text-break");
  refused.setAttribute("role", "alert");
  const save = element("button", "btn btn-sm btn-primary", "Застосувати");
  const cancel = element("button", "btn btn-sm btn-outline-secondary", "Закрити");
  save.type = cancel.type = "button";
  cancel.addEventListener("click", close);
  save.addEventListener("click", async () => {
    save.disabled = true;
    refused.textContent = "";
    try {
      const kind = kinds.value;
      await apply(v, { kind, unit: units ? units.value : v.unit, value: parse(v, kind, current.read()) });
      close();
    } catch (error) {
      refused.textContent = explain(error).replaceAll(v.path, v.label || "це значення");
    } finally {
      save.disabled = false;
    }
  });
  return element("div", "d-grid gap-1 my-1", kinds, values, units, element("div", "d-flex gap-2", save, cancel), refused);
}

export function control(v, edit, apply) {
  if (!editable(v)) return null;
  const holder = element("div", "");
  const open = element("button", "btn btn-sm btn-link p-0", "Змінити");
  open.type = "button";
  let drawn;
  const close = () => {
    drawn = edit();
    const now = drawn ? `Стало: ${allowed({ ...v, ...drawn }, v.choice_labels)}.` : "";
    holder.replaceChildren(...[now && element("span", "fw-semibold me-2", now), open].filter(Boolean));
  };
  open.addEventListener("click", () => holder.replaceChildren(form(v, { ...v, ...edit() }, apply, close)));
  close();
  holder.redraw = () => edit() !== drawn && close();
  return holder;
}

const controls = new Set();

export const redraw = () => controls.forEach((made) => made.redraw());

export function editing(start, edits, amend) {
  controls.clear();
  if (!start) return null;
  const change = (v, made) => {
    const next = new Map(edits()).set(v.path, { v, ...made });
    if (unchanged(v, made)) next.delete(v.path);
    return amend(start, next);
  };
  return (value) => {
    const made = control(value, () => edits().get(value.path), change);
    if (made) controls.add(made);
    return made;
  };
}
