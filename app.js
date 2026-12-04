import * as view from "./view.js";

const CALL_MS = 300000;
const MAX_BYTES = 50 * 1024 * 1024;
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const SUFFIX = " (перевірено)";

const byId = (id) => document.getElementById(id);
const [form, preset, level, file, go, state, result, about] = ["form", "preset", "level", "file", "go", "state", "result", "about"].map(byId);
const waiting = new Map();
const described = new Map();
let worker;
let presets = [];
let number = 0;

function say(text, kind = "secondary") {
  state.textContent = text;
  state.className = `alert alert-${kind}`;
  state.hidden = !text;
}

function restart() {
  worker?.terminate();
  worker = new Worker("worker.js", { type: "module" });
  worker.onmessage = ({ data }) => {
    const call = waiting.get(data.id);
    if (!call) return;
    waiting.delete(data.id);
    clearTimeout(call.timer);
    if (data.error) call.reject(new Error(data.error));
    else call.resolve(data.result);
  };
  worker.onerror = (event) => {
    fail(new Error(event.message || "worker"));
    restart();
  };
}

function fail(error) {
  for (const call of waiting.values()) {
    clearTimeout(call.timer);
    call.reject(error);
  }
  waiting.clear();
}

function ask(call, data = {}, transfer = []) {
  return new Promise((resolve, reject) => {
    const id = ++number;
    const timer = setTimeout(() => {
      fail(new Error("перевірка не відповіла вчасно"));
      restart();
    }, CALL_MS);
    waiting.set(id, { resolve, reject, timer });
    worker.postMessage({ id, call, ...data }, transfer);
  });
}

async function describe(id, rank) {
  const key = `${id} ${rank}`;
  if (!described.has(key)) {
    const answer = await ask("about", { preset: id, level: rank });
    if (answer.error) throw new Error(answer.error);
    described.set(key, answer);
  }
  return described.get(key);
}

async function show() {
  const chosen = [preset.value, level.value];
  result.hidden = true;
  byId("unjudged").textContent = "";
  try {
    const answer = await describe(...chosen);
    if (chosen[0] !== preset.value || chosen[1] !== level.value) return;
    byId("unjudged").textContent = view.unjudged(answer);
    about.replaceChildren(...view.preset(answer));
  } catch (error) {
    say(`Не вдалося прочитати вимоги: ${error.message}`, "danger");
  }
}

function levels() {
  const chosen = presets.find((entry) => entry.id === preset.value);
  level.replaceChildren(...(chosen?.levels ?? []).map((name) => new Option(view.levelName(name), name)));
  level.disabled = level.options.length < 2;
  return show();
}

function offer(link, bytes, type, name) {
  URL.revokeObjectURL(link.href);
  link.hidden = !bytes;
  if (!bytes) return;
  link.href = URL.createObjectURL(new Blob([bytes], { type }));
  link.download = name;
}

function report({ answer, comments, report: page }, rules, name) {
  const { total, round, groups } = view.findings(answer, rules);
  byId("summary").textContent = total;
  byId("round").textContent = round;
  byId("findings").replaceChildren(...groups);
  const stem = name.replace(/\.docx$/i, "").replace(SUFFIX, "");
  offer(byId("copy"), comments, DOCX, `${stem}${SUFFIX}.docx`);
  offer(byId("page"), page, "text/html", `${stem} (звіт).html`);
  result.hidden = false;
}

preset.addEventListener("change", levels);
level.addEventListener("change", show);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const work = file.files[0];
  if (!work || go.disabled) return;
  result.hidden = true;
  if (work.size > MAX_BYTES) return say("Файл завеликий: понад 50 МБ.", "danger");
  const chosen = { preset: preset.value, level: level.value };
  const locked = [go, preset, level].map((control) => [control, control.disabled]);
  for (const [control] of locked) control.disabled = true;
  say("Перевіряю…");
  const started = performance.now();
  try {
    const rules = await describe(chosen.preset, chosen.level);
    const bytes = await work.arrayBuffer();
    const done = await ask("check", { bytes, name: work.name, ...chosen }, [bytes]);
    if (done.answer.error) say(`Не вдалося перевірити: ${done.answer.error}`, "danger");
    else {
      report(done, rules, work.name);
      say("");
    }
    console.log(`docfmt: check ${Math.round(performance.now() - started)} ms, ${done.answer.findings?.length ?? 0} findings`);
  } catch (error) {
    say(`Не вдалося перевірити: ${error.message}`, "danger");
  } finally {
    for (const [control, was] of locked) control.disabled = was;
  }
});

restart();
const opened = performance.now();
try {
  const first = await ask("presets");
  presets = first.presets;
  view.closed(first.capability);
  preset.replaceChildren(...view.presets(presets));
  preset.value = first.site.preset;
  preset.disabled = false;
  await levels();
  go.disabled = false;
  say("");
  console.log(`docfmt: ready ${Math.round(performance.now() - opened)} ms, ${presets.length} presets`);
} catch (error) {
  say(`Перевірка не завантажилась: ${error.message}`, "danger");
}
