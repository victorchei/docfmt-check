const STEP_LAST = 3;

export function stepNow(role, typed) {
  if (!role) return 1;
  return typed ? STEP_LAST : 2;
}

export function showSteps(now, moved) {
  for (const section of document.querySelectorAll("[data-step]")) {
    const number = Number(section.dataset.step);
    section.hidden = number > now;
    if (number === now) section.setAttribute("aria-current", "step");
    else section.removeAttribute("aria-current");
  }
  for (const part of document.querySelectorAll("[data-from]")) part.hidden = Number(part.dataset.from) > now;
  const arrowing = document.activeElement?.matches("input[name=role]");
  if (moved && !arrowing) document.querySelector(`[data-step="${now}"] [data-heading]`)?.focus();
}

export function requirements() {
  const [entry, about, preset, student] = ["to-requirements", "about", "preset", "role-student"].map((id) => document.getElementById(id));
  const box = about.closest("details");
  let wanted = false;
  const open = () => {
    if (!wanted || !about.children.length) return;
    wanted = false;
    box.open = true;
    box.scrollIntoView({ block: "start" });
    document.getElementById("done").textContent = "Вимоги відкрито нижче.";
  };
  new MutationObserver(open).observe(about, { childList: true });
  document.getElementById("form").addEventListener("change", (event) => {
    if (event.isTrusted && ["role", "file", "config"].includes(event.target.name || event.target.id)) wanted = false;
  });
  entry.addEventListener("click", () => {
    wanted = true;
    if (!document.querySelector("input[name=role]:checked")) {
      student.checked = true;
      student.dispatchEvent(new Event("change"));
    }
    open();
    if (wanted) preset.focus();
  });
}

export function lock(controls, sections) {
  document.getElementById("done").textContent = "";
  const was = controls.map((control) => [control, control.disabled]);
  for (const control of controls) control.disabled = true;
  for (const section of sections) section.inert = true;
  return () => {
    for (const [control, disabled] of was) control.disabled = disabled;
    for (const section of sections) section.inert = false;
  };
}

export function loadFailed(reason) {
  const [loading, error] = ["loading", "loading-error"].map((id) => document.getElementById(id));
  loading.hidden = true;
  loading.textContent = "";
  error.textContent = `Помилка завантаження перевірки${reason ? `: ${reason}` : ""}. Оновіть сторінку й перевірте з'єднання.`;
  error.hidden = false;
}

export function loadReady() {
  const [loading, error] = ["loading", "loading-error"].map((id) => document.getElementById(id));
  loading.hidden = true;
  loading.textContent = "";
  error.hidden = true;
  error.textContent = "";
}

export function accept(pdf) {
  document.getElementById("file").accept = pdf ? ".docx,.pdf" : ".docx";
  document.getElementById("file-label").textContent = pdf ? "Документ Word (.docx) або PDF" : "Документ Word (.docx)";
}

export function forRole(role) {
  for (const part of document.querySelectorAll("[data-for]")) part.hidden = part.dataset.for !== role;
  document.body.dataset.role = role;
}

const dark = matchMedia("(prefers-color-scheme: dark)");
const themed = () => (document.documentElement.dataset.bsTheme = dark.matches ? "dark" : "light");
dark.addEventListener("change", themed);
themed();

for (const type of ["dragover", "drop"]) {
  addEventListener(type, (event) => {
    const taken = event.target.type === "file" && !event.target.disabled;
    if (taken || !event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "none";
  });
}
