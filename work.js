const SHOWN = [["", "Усі"], ["ERROR", "Помилки"], ["WARN", "Попередження"], ["INFO", "Поради"]];

const byId = (id) => document.getElementById(id);
const rules = () => [...byId("findings").querySelectorAll("details[data-severity]")];

export function element(tag, classes, ...content) {
  const made = document.createElement(tag);
  if (classes) made.className = classes;
  made.append(...content.filter((part) => part !== null && part !== ""));
  return made;
}

function count() {
  const marks = [...byId("findings").querySelectorAll("input.fixed")];
  byId("progress").textContent = `Позначено виправленими: ${marks.filter((mark) => mark.checked).length} з ${marks.length}`;
  byId("progress").hidden = !marks.length;
}

function show(severity) {
  for (const rule of rules()) rule.hidden = Boolean(severity) && rule.dataset.severity !== severity;
  for (const type of byId("findings").querySelectorAll("details.type"))
  {
    type.hidden = [...type.querySelectorAll("details[data-severity]")].every((rule) => rule.hidden);
    if (severity && !type.hidden) type.open = true;
  }
  for (const button of byId("filter").children) button.setAttribute("aria-pressed", String(button.dataset.show === severity));
}

export function track() {
  const present = new Set(rules().map((rule) => rule.dataset.severity));
  byId("filter").replaceChildren(...SHOWN.filter(([severity]) => !severity || present.has(severity)).map(([severity, label]) => {
    const button = element("button", "btn btn-sm btn-outline-secondary", label);
    button.type = "button";
    button.dataset.show = severity;
    button.addEventListener("click", () => show(severity));
    return button;
  }));
  byId("filter").hidden = present.size < 2;
  show("");
  count();
}

export function mark(label) {
  const box = element("input", "form-check-input m-0");
  box.type = "checkbox";
  return element("label", "mark d-inline-flex align-items-center gap-2 small me-3", box, label);
}

async function copy(text, note) {
  try {
    await navigator.clipboard.writeText(text);
    note.textContent = "Скопійовано без тексту роботи: вставте в лист викладачу.";
  } catch {
    note.textContent = text;
  }
}

export function explained(rule) {
  const example = rule?.example;
  return [rule?.explain ? element("p", "mb-1", rule.explain) : null,
    example ? element("p", "small mb-1", `Правильно: «${example.right}» · Неправильно: «${example.wrong}»`) : null].filter(Boolean);
}

export function actions(id, rule, shared) {
  const fixed = mark("Виправлено");
  fixed.querySelector("input").classList.add("fixed");
  fixed.querySelector("input").addEventListener("change", count);
  const wrong = element("button", "btn btn-sm btn-link p-0 wrong", "Це зауваження хибне");
  wrong.type = "button";
  const note = element("small", "d-block text-body-secondary text-break said");
  note.setAttribute("role", "status");
  wrong.addEventListener("click", () => {
    const version = byId("release").textContent.match(/^Версія ([^,]+)/)?.[1] ?? "невідома";
    const wanted = shared?.expected || rule?.title || id;
    const found = shared?.actual || "не скопійовано: може містити текст роботи";
    copy(`Правило: ${id} (${rule?.title ?? id})\nВимога: ${wanted.replace(/\s+/g, " ")}\nУ роботі: ${found}\nВерсія: ${version}`, note);
  });
  return element("div", "", fixed, wrong, note);
}
