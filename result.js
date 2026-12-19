import * as view from "./view.js";

const OFFERS = [
  ["copy", "comments.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ["page", "report.html", "text/html"],
  ["json", "results.json", "application/json"],
  ["bundle", "all.zip", "application/zip"],
];

const OPEN_TYPES_UP_TO = 12;

const byId = (id) => document.getElementById(id);

export function offer(link, bytes, type, name) {
  URL.revokeObjectURL(link.href);
  link.hidden = !bytes;
  if (!bytes) return;
  link.href = URL.createObjectURL(new Blob([bytes], { type }));
  link.download = name;
}

function setFolds(open) {
  for (const type of byId("findings").querySelectorAll("details.type")) type.open = open;
}

export function bind() {
  byId("collapse").addEventListener("click", () => setFolds(false));
  byId("expand").addEventListener("click", () => setFolds(true));
}

function announce(said) {
  const region = byId("done");
  region.textContent = "";
  requestAnimationFrame(() => {
    region.textContent = said;
    byId("result").scrollIntoView({ block: "start" });
  });
}

export function report({ answer, files }, rules, name) {
  const { total, round, groups } = view.findings(answer, rules);
  byId("summary").textContent = total;
  byId("work-name").textContent = `Файл: ${name}`;
  byId("round").textContent = round;
  byId("findings").replaceChildren(...groups);
  const failed = answer.findings.filter((finding) => finding.status === "fail").length;
  if (failed > OPEN_TYPES_UP_TO) setFolds(false);
  byId("up").hidden = failed <= OPEN_TYPES_UP_TO;
  byId("clean").hidden = failed > 0;
  byId("unknown-page").hidden = !answer.places?.some((place) => place.kind === "unknown");
  byId("fold-all").hidden = !answer.groups.length;
  for (const [link, made, type] of OFFERS) offer(byId(link), files[made], type, answer.downloads?.[made]);
  const shown = byId("view");
  shown.hidden = !files["report.html"];
  shown.href = shown.hidden ? "" : byId("page").href;
  byId("again").hidden = !files["comments.docx"] || !failed;
  shown.classList.toggle("btn-primary", !files["comments.docx"]);
  shown.classList.toggle("btn-outline-secondary", Boolean(files["comments.docx"]));
  byId("result").hidden = false;
  announce(`Перевірку файлу ${name} завершено. ${total}`);
}
