import * as sample from "./sample.js";
import { actions, element, explained, mark } from "./work.js";

const LEVELS = { bachelor: "бакалавр", master: "магістр", junior: "молодший бакалавр" };
export const SEVERITY = { ERROR: ["помилка", "text-bg-danger"], WARN: ["попередження", "text-bg-warning"], INFO: ["порада", "text-bg-info"] };
const OPEN_UP_TO = 5;
const UNAPPLIED = ["na", "off"];

export const levelName = (name) => LEVELS[name] ?? name;

export function samples(box, entry, level) {
  const files = (entry?.files ?? []).filter((file) => file.level === level);
  sample.show(document.getElementById("sample"), files);
  const links = files.map((file) => {
    const link = element("a", "btn btn-sm btn-outline-secondary", file.title);
    link.href = file.path;
    link.download = "";
    return link;
  });
  box.replaceChildren(...(links.length ? [element("span", "w-100", "Файли Word для цього типу:"), ...links] : []));
  box.hidden = !links.length;
}

export function presets(entries, order) {
  const offered = order.map((id) => entries.find((entry) => entry.id === id)).filter(Boolean);
  return offered.map((entry) => new Option(entry.title, entry.id));
}

export const draftNote = (entry) => (entry?.status === "draft" ? "Цей тип ще уточнюється: коментарі можуть змінитися." : "");

function grouped(items, key) {
  const found = new Map();
  for (const item of items) found.set(key(item), [...(found.get(key(item)) ?? []), item]);
  return [...found];
}

export { element };

function fold(title, body, open = false, classes = "card card-body p-2 mb-2") {
  const made = element("details", classes, element("summary", "fw-semibold", ...[title].flat()), ...body);
  made.open = open;
  return made;
}

const ROLES = { appendix_divider: "Розділювач додатків", appendix_heading: "Заголовок додатка", appendix_title: "Назва додатка",
  bibliography_heading: "Заголовок переліку джерел", bibliography_item: "Джерело в переліку", body: "Основний текст",
  caption_figure: "Підпис рисунка", caption_table: "Підпис таблиці", code: "Лістинг", formula: "Формула",
  formula_where: "Пояснення до формули", heading_1: "Заголовок 1 рівня", heading_2: "Заголовок 2 рівня",
  heading_3: "Заголовок 3 рівня", heading_4: "Заголовок 4 рівня", table_cell: "Клітинка таблиці" };

function word(value, names) {
  if (Object.hasOwn(names, value)) return names[value];
  if (value === true) return "так";
  if (value === false) return "ні";
  if (Array.isArray(value)) return value.map((item) => word(item, names)).join("; ");
  if (typeof value === "number") return value.toLocaleString("uk-UA");
  return value === null ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value);
}

export function allowed({ kind, value, unit, unit_labels }, names = {}) {
  const said = kind === "range" ? `від ${word(value[0], names)} до ${word(value[1], names)}` : word(value, names);
  const lead = { min: "не менше ", max: "не більше ", one_of: "одне з: ", any: "будь-яке " }[kind] ?? "";
  return `${lead}${said}${unit ? ` ${unit_labels?.[unit] ?? unit}` : ""}`;
}

const numeric = (value) => [value].flat().every((item) => typeof item === "number");

const family = (path) => path.replace(/^role\.[^.]+\./, "role.*.");
const judges = (rule, path, held) => rule.params.includes(path)
  || rule.params.some((param) => held.has(param) && family(param) === family(path));

const roleName = (path) => (path.startsWith("role.") ? ROLES[path.split(".")[1]] : undefined);
const nameOf = (value) => value.label || roleName(value.path) || "Значення без назви";
const said = (value) => Boolean(roleName(value.path)) || Boolean(value.label) && numeric(value.value);

const applied = (about) => about.rules.filter((rule) => !UNAPPLIED.includes(rule.state));
const judged = (about, path, held) => applied(about).some((rule) => judges(rule, path, held));

function row(value, extra, classes = "") {
  const source = value.source_title ? element("small", "text-body-secondary d-block", value.source_title) : null;
  return element("div", `value small ${classes}`, ...[element("div", "text-break", `${nameOf(value)}: ${allowed(value, value.choice_labels)}`),
    source, extra?.(value) ?? null].filter(Boolean));
}

function requirement(rule, about, held, teacher, extra) {
  const later = rule.state === "judged" ? null
    : element("span", "badge text-bg-secondary ms-2", "не перевіряється в браузері");
  const where = rule.hint?.includes("«Очікувалось»") ? " («Очікувалось» — рядок зауваження після перевірки)" : "";
  const hint = rule.hint ? element("p", "mb-0", `Як виправити: ${rule.hint}${where}`) : null;
  const read = (value) => Boolean(rule.reads?.includes(value.path)) && !judged(about, value.path, held);
  const found = about.values.filter((value) => (teacher ? judges(rule, value.path, held) || read(value)
    : judges(rule, value.path, held) && said(value)));
  const lines = found.map((value) => (teacher ? row(value, extra)
    : element("div", "small", `${nameOf(value)}: ${allowed(value, value.choice_labels)}`)));
  const made = element("div", "req", ...[element("h4", "h6 mb-1", ...[rule.title, later].filter(Boolean)), ...explained(rule), ...lines, hint].filter(Boolean));
  made.dataset.item = rule.title;
  return made;
}

function section(title, body) {
  const made = element("section", "card card-body mb-3", element("h3", "h5", title), ...body);
  made.dataset.section = title;
  return made;
}

function rules(about, teacher, extra) {
  const held = new Set(about.values.map((value) => value.path));
  return grouped(applied(about), (rule) => rule.topic).map(([topic, found]) =>
    section(topic, found.map((rule) => requirement(rule, about, held, teacher, extra))));
}

function loose(about, extra) {
  const held = new Set(about.values.map((value) => value.path));
  const read = new Set(applied(about).flatMap((rule) => rule.reads ?? []));
  const found = about.values.filter((value) => !read.has(value.path) && !judged(about, value.path, held));
  if (!found.length) return null;
  const title = "Значення без окремої вимоги";
  const made = fold(`${title} (${found.length})`, found.map((value) => row(value, extra, "border-top py-1")), false, "card card-body mb-3");
  made.dataset.section = title;
  return made;
}

const REASONS = [
  [/IngestError|BadZipFile|XMLSyntaxError|not a DOCX/i,
    "це не документ Word (.docx) або файл пошкоджений. Відкрийте роботу у Word, збережіть як .docx і виберіть її ще раз."],
  [/NotReadableError|NotFoundError/, "файл змінився або став недоступним після вибору. Виберіть його ще раз."],
];
const UKRAINIAN = /^[«\s]*[А-ЯІЇЄҐа-яіїєґ]/;
const UNKNOWN = "щось пішло не так. Оновіть сторінку й спробуйте ще раз.";

export const rejected = (error) =>
  /^config: (.*)/.exec(error.message)?.[1].replace(/\s*\[file=.*\]$/, "").replace(/\/(?:[^\s/]+\/)+/g, "");

export function explain(error, fallback = UNKNOWN) {
  const known = REASONS.find(([sign]) => sign.test(`${error.name} ${error.message}`));
  if (known) return known[1];
  if (UKRAINIAN.test(error.message)) return error.message;
  console.error(error);
  return rejected(error) ?? fallback;
}

export function unjudged(about) {
  const count = (state) => about.rules.filter((rule) => rule.state === state).length;
  const [layout, later] = [count("needs_render"), count("not_implemented")];
  if (!layout && !later) return "";
  return `У браузері не перевіряються: правил, що потребують верстки сторінок, — ${layout}; ще не реалізованих — ${later}. Перелік — на сторінці «Що перевіряє».`;
}

const lower = (text) => text.toLocaleLowerCase("uk").replace(/[\u2019\u02bc]/g, "'");
const NONE = "Такого правила немає: спробуйте інше слово.";

function search(sections) {
  const box = element("input", "form-control mb-3");
  box.type = "search";
  box.placeholder = "Пошук серед вимог: кегль, поле, рисунок";
  box.ariaLabel = "Пошук серед вимог";
  const none = element("p", "small", "");
  none.role = "status";
  box.addEventListener("input", () => {
    const sought = lower(box.value.trim());
    for (const part of sections) {
      const items = [...part.querySelectorAll(".req")];
      const topic = lower(part.dataset.section).includes(sought);
      for (const item of items) item.hidden = !topic && !lower(item.textContent).includes(sought);
      part.hidden = items.every((item) => item.hidden);
    }
    none.textContent = sections.every((part) => part.hidden) ? NONE : "";
  });
  return [box, none];
}

export function titled(about) {
  const titles = Object.fromEntries(about.rules.map((rule) => [rule.id, rule.title]));
  return { ...about, values: about.values.map((value) => ({ ...value, choice_labels: { ...titles, ...value.choice_labels } })) };
}

export function preset(about, extra, expert, title) {
  const head = about.status === "approved"
    ? element("div", "alert alert-success py-2", "Вимоги затверджені.")
    : element("div", "alert alert-warning py-2", element("span", "badge text-bg-warning me-2", about.status === "draft" ? "чернетка" : "без статусу"),
      "Вимоги цього типу роботи ще не затверджені: результат орієнтовний.");
  const read = expert ? titled(about) : about;
  const sections = rules(read, expert, extra);
  return [element("h2", "h4", title), head, ...search(sections), ...sections, expert ? loose(read, extra) : null].filter(Boolean);
}

export function deviations(edits, undo) {
  return [...edits.values()].map(({ v, kind, unit, value }) => {
    const back = element("button", "btn btn-sm btn-link p-0", "Скасувати");
    back.type = "button";
    back.addEventListener("click", () => undo(v.path));
    const now = allowed({ ...v, kind, unit, value }, v.choice_labels);
    return element("li", "list-group-item", element("div", "fw-semibold", nameOf(v)),
      element("div", "text-break", `Було: ${allowed(v, v.choice_labels)}. Стало: ${now}.`), back);
  });
}

export function closed(capability) {
  for (const input of document.querySelectorAll("[data-refused]")) {
    input.parentElement.querySelector("small").textContent = capability.refused[input.dataset.refused] ?? "";
  }
}

export const unended = (value) => (value || "—").replace(/\.$/, "");
export const asked = (value, title) => (value === "так" || value === "ні" ? `${title}: ${value}` : unended(value));

export const located = (where, place, quote) => (place ? `${place}: ${quote ?? where}` : where);

function group([id, found], about, line) {
  const rule = about.rules.find((entry) => entry.id === id);
  const [label, color] = SEVERITY[found[0].severity] ?? [found[0].severity, "text-bg-secondary"];
  const items = found.map((finding) => element("li", "list-group-item",
    element("div", "fw-semibold text-break", located(finding.where, finding.place, finding.quote)),
    element("div", "text-break", `Вимога: ${asked(finding.expected, rule?.title ?? id)}. У роботі: ${unended(finding.actual)}.`),
    actions(id, rule, finding.shared)));
  const title = [element("span", `badge ${color} me-2`, label), `${rule?.title ?? id} (${found.length})`,
    line ? element("small", "text-body-secondary ms-2 place", line) : null].filter(Boolean);
  const body = [...explained(rule), rule?.hint ? element("p", "my-2", `Як виправити: ${rule.hint.replace("«Очікувалось»", "«Вимога»")}`) : null,
    element("ul", "list-group list-group-flush", ...items), element("small", "text-body-secondary expert", id)];
  const made = fold(title, body.filter(Boolean), found.length <= OPEN_UP_TO);
  made.dataset.severity = found[0].severity;
  made.dataset.item = rule?.title ?? id;
  return made;
}

function kind(type, answer, about) {
  const rules = type.rules.map((entry) => group([entry.rule,
    entry.indices.map((index) => ({ ...answer.findings[index], place: answer.places?.[index]?.label, quote: answer.places?.[index]?.quote, shared: answer.shared?.[index] }))], about, answer.rule_places?.[entry.rule]));
  const made = fold(type.heading, rules, type.errors > 0, "card card-body p-2 mb-3 type");
  made.dataset.type = type.id;
  made.dataset.section = type.heading;
  return made;
}

export function findings(answer, about, pdf = false) {
  const groups = answer.groups.map((type) => kind(type, answer, about));
  const skipped = answer.findings.filter((finding) => finding.status === "not_checked");
  const unchecked = skipped.map((finding) => element("li", "",
    mark(about.rules.find((rule) => rule.id === finding.rule)?.title ?? finding.rule), element("span", "expert", `: ${finding.reason}`)));
  const why = element("p", "my-2", "Ці пункти перевірка не оцінила: перегляньте їх самі за вимогами або запитайте викладача.");
  if (unchecked.length) groups.push(fold(`${pdf ? "Не перевірено з PDF" : "Не перевірено"} (${unchecked.length})`, [why, element("ul", "list-unstyled mb-0", ...unchecked)]));
  const round = answer.own_comments && "comments_closed" in answer
    ? `Порівняно з попередньою перевіркою: виправлено ${answer.comments_closed}, лишилось ${answer.comments_kept}, нових ${answer.comments_new}.`
    : "";
  return { total: answer.summary, round, groups };
}
