import * as view from "./view.js";

const OFFERS = [
  ["copy", "comments.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ["page", "report.html", "text/html"],
  ["json", "results.json", "application/json"],
  ["bundle", "all.zip", "application/zip"],
];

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

export function report({ answer, files }, rules) {
  const { total, round, groups } = view.findings(answer, rules);
  byId("summary").textContent = total;
  byId("round").textContent = round;
  byId("findings").replaceChildren(...groups);
  byId("fold-all").hidden = !answer.groups.length;
  for (const [link, made, type] of OFFERS) offer(byId(link), files[made], type, answer.downloads?.[made]);
  const shown = byId("view");
  shown.hidden = !files["report.html"];
  shown.href = shown.hidden ? "" : byId("page").href;
  byId("again").hidden = !files["comments.docx"];
  byId("result").hidden = false;
}
