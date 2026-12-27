import { actions, element, mark } from "./work.js";

const LEVELS = { bachelor: "бакалавр", master: "магістр", junior: "молодший бакалавр" };
export const SEVERITY = { ERROR: ["помилка", "text-bg-danger"], WARN: ["попередження", "text-bg-warning"], INFO: ["порада", "text-bg-info"] };
const OPEN_UP_TO = 5;
const UNAPPLIED = ["na", "off"];
const UNITS = { mm: "мм", cm: "см", pt: "пт", twips: "твіп.", items: "шт.", pages: "стор.", author_sheets: "авт. арк.",
  levels: "рівн.", chars: "знак.", lines: "інт." };

export const levelName = (name) => LEVELS[name] ?? name;

export function samples(box, entry, level) {
  const links = (entry?.files ?? []).filter((file) => file.level === level).map((file) => {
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

function word(value) {
  if (value === true) return "так";
  if (value === false) return "ні";
  if (Array.isArray(value)) return value.map(word).join("; ");
  if (typeof value === "number") return value.toLocaleString("uk-UA");
  return value === null ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value);
}

export function allowed({ kind, value, unit }) {
  const said = kind === "range" ? `від ${word(value[0])} до ${word(value[1])}` : word(value);
  const lead = { min: "не менше ", max: "не більше ", one_of: "одне з: ", any: "будь-яке " }[kind] ?? "";
  return `${lead}${said}${unit ? ` ${UNITS[unit] ?? unit}` : ""}`;
}

const numeric = (value) => [value].flat().every((item) => typeof item === "number");

const family = (path) => path.replace(/^role\.[^.]+\./, "role.*.");
const judges = (rule, path, held) => rule.params.includes(path)
  || rule.params.some((param) => held.has(param) && family(param) === family(path));

function numbers(rule, about) {
  const held = new Set(about.values.map((value) => value.path));
  const found = about.values.filter((value) => judges(rule, value.path, held) && value.label && numeric(value.value));
  return found.map((value) => element("div", "small", `${value.label}: ${allowed(value)}`));
}

function requirement(rule, about, expert) {
  const later = rule.state === "judged" ? null
    : element("span", "badge text-bg-secondary ms-2", "не перевіряється в браузері");
  return element("li", "mb-1", ...[rule.title, later, ...numbers(rule, about),
    rule.hint && !rule.hint.includes("«Очікувалось»") ? element("small", "text-body-secondary d-block", rule.hint) : null,
    expert ? element("small", "text-body-secondary expert", rule.id) : null].filter(Boolean));
}

function rules(about, expert) {
  const applied = about.rules.filter((rule) => !UNAPPLIED.includes(rule.state));
  return grouped(applied, (rule) => rule.topic).map(([topic, found]) =>
    fold(`${topic} (${found.length})`, [element("ul", "mb-0", ...found.map((rule) => requirement(rule, about, expert)))]));
}

function values(about, extra) {
  const groups = grouped(about.values, (value) => value.path.split(".")[0]).map(([section, found]) => fold(`${section} (${found.length})`, found.map((value) =>
    element("div", "border-top py-1",
      element("code", "d-block expert", value.path),
      element("div", "text-break", allowed(value)),
      element("small", "text-body-secondary d-block", value.source_title || value.source || ""),
      extra?.(value) ?? null))));
  return fold(`Значення вимог (${about.values.length})`, groups);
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
  return `У браузері не перевіряються: правил, що потребують верстки сторінок, — ${layout}; ще не реалізованих — ${later}. Перелік — у розділі «Що перевіряє цей тип роботи».`;
}

const lower = (text) => text.toLocaleLowerCase("uk").replace(/[\u2019\u02bc]/g, "'");
const NONE = "Такого правила немає: спробуйте інше слово.";

function search(groups) {
  const box = element("input", "form-control mb-2");
  box.type = "search";
  box.placeholder = "Пошук серед правил: кегль, поле, рисунок";
  box.ariaLabel = "Пошук серед правил";
  const none = element("p", "small", "");
  none.role = "status";
  box.addEventListener("input", () => {
    const sought = lower(box.value.trim());
    for (const group of groups) {
      const items = [...group.querySelectorAll("li")];
      const topic = lower(group.querySelector("summary").textContent.replace(/ \(\d+\)$/, "")).includes(sought);
      for (const item of items) item.hidden = !topic && !lower(item.textContent).includes(sought);
      group.hidden = items.every((item) => item.hidden);
      group.open = Boolean(sought) && !group.hidden;
    }
    none.textContent = groups.every((group) => group.hidden) ? NONE : "";
  });
  return [box, none];
}

export function preset(about, extra, expert) {
  const head = about.status === "approved"
    ? element("div", "alert alert-success py-2", "Вимоги затверджені.")
    : element("div", "alert alert-warning py-2", element("span", "badge text-bg-warning me-2", about.status === "draft" ? "чернетка" : "без статусу"),
      "Вимоги цього типу роботи ще не затверджені: результат орієнтовний.");
  const groups = rules(about, expert);
  return [head, ...search(groups), ...groups, expert ? values(about, extra) : null].filter(Boolean);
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
  const body = [rule?.hint ? element("p", "my-2", `Як виправити: ${rule.hint.replace("«Очікувалось»", "«Вимога»")}`) : null,
    element("ul", "list-group list-group-flush", ...items), element("small", "text-body-secondary expert", id)];
  const made = fold(title, body.filter(Boolean), found.length <= OPEN_UP_TO);
  made.dataset.severity = found[0].severity;
  return made;
}

function kind(type, answer, about) {
  const rules = type.rules.map((entry) => group([entry.rule,
    entry.indices.map((index) => ({ ...answer.findings[index], place: answer.places?.[index]?.label, quote: answer.places?.[index]?.quote, shared: answer.shared?.[index] }))], about, answer.rule_places?.[entry.rule]));
  const made = fold(type.heading, rules, type.errors > 0, "card card-body p-2 mb-3 type");
  made.dataset.type = type.id;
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
