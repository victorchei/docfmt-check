const LEVELS = { bachelor: "бакалавр", master: "магістр", junior: "молодший бакалавр" };
const SEVERITY = { ERROR: ["помилка", "text-bg-danger"], WARN: ["попередження", "text-bg-warning"], INFO: ["порада", "text-bg-info"] };
const STATES = {
  judged: "Перевіряється в браузері",
  needs_render: "Потребує верстки сторінок: у браузері не перевіряється",
  not_implemented: "Ще не перевіряється",
  na: "Не стосується цього типу роботи",
};
const OPEN_UP_TO = 5;

export const levelName = (name) => LEVELS[name] ?? name;

export function presets(entries) {
  const named = entries.filter((entry) => entry.title).sort((a, b) => a.title.localeCompare(b.title, "uk"));
  const generic = entries.filter((entry) => !entry.title);
  const option = (entry) => new Option(`${entry.title || entry.id}${entry.status === "draft" ? " — чернетка" : ""}`, entry.id);
  return [["Роботи кафедри", named], ["Загальні за ДСТУ", generic]].filter(([, found]) => found.length).map(([label, found]) => {
    const made = element("optgroup", "", ...found.map(option));
    made.label = label;
    return made;
  });
}

function grouped(items, key) {
  const found = new Map();
  for (const item of items) found.set(key(item), [...(found.get(key(item)) ?? []), item]);
  return [...found];
}

export function element(tag, classes, ...content) {
  const made = document.createElement(tag);
  if (classes) made.className = classes;
  made.append(...content.filter((part) => part !== null && part !== ""));
  return made;
}

function fold(title, body, open = false, classes = "card card-body p-2 mb-2") {
  const made = element("details", classes, element("summary", "fw-semibold", ...[title].flat()), ...body);
  made.open = open;
  return made;
}

function word(value) {
  if (value === true) return "так";
  if (value === false) return "ні";
  if (Array.isArray(value)) return value.map(word).join(", ");
  return value === null ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value);
}

export function allowed({ kind, value, unit }) {
  const said = kind === "range" ? `від ${word(value[0])} до ${word(value[1])}` : word(value);
  const lead = { min: "не менше ", max: "не більше ", one_of: "одне з: ", any: "будь-яке " }[kind] ?? "";
  return `${lead}${said}${unit ? ` ${unit}` : ""}`;
}

function rules(about) {
  return Object.entries(STATES).map(([state, title]) => {
    const found = about.rules.filter((rule) => rule.state === state);
    if (!found.length) return null;
    const items = found.map((rule) => element("li", "", rule.title, " ", element("small", "text-body-secondary", rule.id)));
    return fold(`${title} (${found.length})`, [element("ul", "mb-0", ...items)]);
  });
}

function values(about, extra) {
  const groups = grouped(about.values, (value) => value.path.split(".")[0]).map(([section, found]) => fold(`${section} (${found.length})`, found.map((value) =>
    element("div", "border-top py-1",
      element("code", "d-block", value.path),
      element("div", "text-break", allowed(value)),
      element("small", "text-body-secondary d-block", value.source_title || value.source || ""),
      extra?.(value) ?? null))));
  return fold(`Значення вимог (${about.values.length})`, groups);
}

export function unjudged(about) {
  const count = (state) => about.rules.filter((rule) => rule.state === state).length;
  const [layout, later] = [count("needs_render"), count("not_implemented")];
  if (!layout && !later) return "";
  return `У браузері не перевіряються: правил, що потребують верстки сторінок, — ${layout}; ще не реалізованих — ${later}. Перелік — у розділі «Що перевіряє цей тип роботи».`;
}

export function preset(about, extra) {
  const head = about.status === "approved"
    ? element("div", "alert alert-success py-2", "Вимоги затверджені.")
    : element("div", "alert alert-warning py-2", element("span", "badge text-bg-warning me-2", about.status === "draft" ? "чернетка" : "без статусу"),
      "Вимоги цього типу роботи ще не затверджені: результат орієнтовний.");
  return [head, ...rules(about), values(about, extra)].filter(Boolean);
}

export function deviations(edits, undo) {
  return [...edits.values()].map(({ v, kind, unit, value }) => {
    const back = element("button", "btn btn-sm btn-link p-0", "Скасувати");
    back.type = "button";
    back.addEventListener("click", () => undo(v.path));
    return element("li", "list-group-item", element("code", "d-block", v.path),
      element("div", "text-break", `Було: ${allowed(v)}. Стало: ${allowed({ kind, unit, value })}.`), back);
  });
}

export function closed(capability) {
  for (const input of document.querySelectorAll("[data-refused]")) {
    input.parentElement.querySelector("small").textContent = capability.refused[input.dataset.refused] ?? "";
  }
}

function group([id, found], about) {
  const rule = about.rules.find((entry) => entry.id === id);
  const [label, color] = SEVERITY[found[0].severity] ?? [found[0].severity, "text-bg-secondary"];
  const items = found.map((finding) => element("li", "list-group-item",
    element("div", "fw-semibold text-break", finding.where),
    element("div", "text-break", `Вимога: ${finding.expected || "—"}. У роботі: ${finding.actual || "—"}.`)));
  const title = [element("span", `badge ${color} me-2`, label), `${rule?.title ?? id} (${found.length})`];
  const body = [rule?.hint ? element("p", "my-2", `Як виправити: ${rule.hint}`) : null,
    element("ul", "list-group list-group-flush", ...items), element("small", "text-body-secondary", id)];
  return fold(title, body.filter(Boolean), found.length <= OPEN_UP_TO);
}

export function findings(answer, about) {
  const failed = answer.findings.filter((finding) => finding.status === "fail");
  const order = Object.keys(SEVERITY);
  failed.sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));
  const groups = grouped(failed, (finding) => finding.rule).map((entry) => group(entry, about));
  const skipped = answer.findings.filter((finding) => finding.status === "not_checked");
  const unchecked = skipped.map((finding) => element("li", "",
    `${about.rules.find((rule) => rule.id === finding.rule)?.title ?? finding.rule}: ${finding.reason}`));
  if (unchecked.length) groups.push(fold(`Не перевірено (${unchecked.length})`, [element("ul", "mb-0", ...unchecked)]));
  const total = failed.length ? `Знайдено зауважень: ${failed.length}.` : "Зауважень не знайдено.";
  const round = answer.own_comments && "comments_closed" in answer
    ? `Порівняно з попередньою перевіркою: виправлено ${answer.comments_closed}, лишилось ${answer.comments_kept}, нових ${answer.comments_new}.`
    : "";
  return { total, round, groups };
}
