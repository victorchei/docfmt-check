import { written } from "./export.js";
import * as view from "./view.js";
import { track } from "./work.js";

const OFFERS = [
  ["copy", "comments.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ["page", "report.html", "text/html"],
  ["json", "results.json", "application/json"],
  ["bundle", "all.zip", "application/zip"],
];

const OPEN_TYPES_UP_TO = 12;
const UNREAD = "Нічого не перевірено: у PDF немає тексту (схоже на скан). Подайте DOCX.";

const byId = (id) => document.getElementById(id);

export function offer(link, bytes, type, name) {
  URL.revokeObjectURL(link.href);
  link.hidden = !bytes;
  if (!bytes) return;
  link.href = URL.createObjectURL(new Blob([bytes], { type }));
  link.download = name;
}

let listing = "";

async function copyListing() {
  const said = byId("copied");
  try {
    await navigator.clipboard.writeText(listing);
    said.textContent = "Скопійовано.";
  } catch {
    said.textContent = "Браузер не дав скопіювати: завантажте TXT.";
  }
}

function assist(answer, rules, name, failed) {
  const work = { type: byId("preset").selectedOptions[0]?.textContent || "власна конфігурація", level: byId("level").value };
  listing = failed ? written(answer, rules, work, false) : "";
  const stem = name.replace(/\.[^.]*$/, "");
  offer(byId("md"), failed && written(answer, rules, work, true), "text/markdown", `${stem}-zauvazhennia.md`);
  offer(byId("txt"), listing, "text/plain", `${stem}-zauvazhennia.txt`);
  byId("copied").textContent = "";
  byId("assist").hidden = !failed;
}

function setFolds(open) {
  for (const type of byId("findings").querySelectorAll("details.type")) type.open = open;
}

export function bind() {
  byId("copy-text").addEventListener("click", copyListing);
  byId("collapse").addEventListener("click", () => setFolds(false));
  byId("expand").addEventListener("click", () => setFolds(true));
}

function announce(said) {
  const region = byId("done");
  region.textContent = "";
  requestAnimationFrame(() => {
    region.textContent = said;
    byId("result").scrollIntoView({ block: "start", behavior: "instant" });
  });
}

const TILES = [["errors", "Помилки", "ERROR"], ["warnings", "Попередження", "WARN"], ["advice", "Поради", "INFO"]];

function tiles(answer, failed) {
  const counted = TILES.map(([id, label, severity]) => [id, label, failed.filter((finding) => finding.severity === severity).length]);
  if (answer.problem_count) counted.push(["problems", "Різні проблеми", answer.problem_count], ["places", "Місця", answer.place_count]);
  byId("tiles").replaceChildren(...counted.filter(([id, , count]) => count || id === "errors" || id === "warnings").map(([id, label, count]) => {
    const tile = view.element("div", `tile tile-${id}`, view.element("strong", "", String(count)), view.element("span", "", label));
    tile.dataset.tile = id;
    return tile;
  }));
  byId("tiles").hidden = !failed.length;
}

export function report({ answer, files }, rules, name) {
  const pdf = Boolean(answer.pdf);
  const unread = pdf && !answer.findings.some((finding) => ["pass", "fail"].includes(finding.status));
  const { total, round, groups } = view.findings(answer, rules, pdf);
  byId("pdf-note").hidden = !pdf;
  byId("summary").textContent = unread ? UNREAD : total;
  byId("work-name").textContent = `Файл: ${name}`;
  byId("round").textContent = round;
  byId("findings").replaceChildren(...groups);
  track();
  const found = answer.findings.filter((finding) => finding.status === "fail");
  const failed = found.length;
  tiles(answer, found);
  document.querySelector("main").classList.add("wide");
  byId("formats").open = false;
  const skipped = answer.findings.filter((finding) => finding.status === "not_checked").length;
  byId("clean").textContent = skipped
    ? `Далі: пунктів, яких перевірка не оцінила, — ${skipped}. Перегляньте їх у розділі «${pdf ? "Не перевірено з PDF" : "Не перевірено"}», тоді подавайте роботу.`
    : "Далі: перегляньте розділ «Що перевіряє цей тип роботи», тоді подавайте роботу.";
  if (failed > OPEN_TYPES_UP_TO) setFolds(false);
  byId("up").hidden = failed <= OPEN_TYPES_UP_TO;
  byId("clean").hidden = failed > 0 || unread;
  byId("unknown-page").hidden = !answer.places?.some((place) => place.kind === "unknown");
  byId("fold-all").hidden = !answer.groups.length;
  for (const [link, made, type] of OFFERS) offer(byId(link), files[made], type, answer.downloads?.[made]);
  const shown = byId("view");
  shown.hidden = !files["report.html"];
  shown.href = shown.hidden ? "" : byId("page").href;
  byId("again").hidden = !files["comments.docx"] || !failed;
  const lead = Boolean(files["comments.docx"]) && failed > 0;
  for (const [node, primary] of [[byId("copy"), lead], [shown, !lead]]) {
    node.classList.toggle("btn-primary", primary);
    node.classList.toggle("btn-outline-secondary", !primary);
  }
  assist(answer, rules, name, failed);
  byId("result").hidden = false;
  announce(`Перевірку файлу ${name} завершено. ${unread ? UNREAD : total}`);
}
