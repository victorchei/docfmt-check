import * as editor from "./editor.js";
import * as view from "./view.js";

const CALL_MS = 300000;
const MAX_BYTES = 50 * 1024 * 1024;
const MAX_CONFIG_BYTES = 1024 * 1024;
const OFFERS = [
  ["copy", "comments.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ["page", "report.html", "text/html"],
  ["json", "results.json", "application/json"],
  ["bundle", "all.zip", "application/zip"],
];

const byId = (id) => document.getElementById(id);
const [form, preset, level, file, go, state, result, about, own, unload, wanted] =
  ["form", "preset", "level", "file", "go", "state", "result", "about", "config", "unload", "wanted"].map(byId);
const waiting = new Map();
const described = new Map();
let worker;
let presets = [];
let number = 0;
let config = null;
let edits = new Map();
let edited = null;
let drafts = 0;
let issues = "";
let loads = 0;
let up = false;
let picked = "";
const ownType = new Option("За конфігурацією викладача", "");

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

function base() {
  return { preset: config ? "" : preset.value, level: level.value, config };
}

function chosen() {
  return edited ? { preset: "", level: level.value, config: edited } : base();
}

async function describe(named) {
  const key = `${named.config?.number ?? named.preset} ${named.level}`;
  if (!described.has(key)) {
    const answer = await ask("about", named);
    if (answer.error) throw new Error(answer.error);
    described.set(key, answer);
  }
  return described.get(key);
}

const same = (named) => JSON.stringify([named.preset, named.level, named.config?.number]) ===
  JSON.stringify([base().preset, level.value, config?.number]);

function clear() {
  result.hidden = true;
  byId("unjudged").textContent = "";
  about.replaceChildren();
  say("");
}

async function show() {
  const named = base();
  clear();
  if (up) say("Читаю вимоги…");
  try {
    const answer = await describe(named);
    if (!same(named)) return;
    if (up) say("");
    byId("unjudged").textContent = view.unjudged(answer);
    about.replaceChildren(...view.preset(answer, named.config ? null : editing(answer.config_base)));
  } catch (error) {
    if (same(named)) unread(error);
  }
}

function unread(error) {
  say(`Не вдалося прочитати вимоги: ${error.message}`, "danger");
}

function refresh() {
  const link = byId("ask");
  link.hidden = !edited || !issues;
  if (!link.hidden) link.href = editor.request(issues, byId("wish").value, edited.text);
}

function keep(next, made) {
  edits = next;
  edited = made;
  const bytes = made?.bytes;
  byId("edits").hidden = !edits.size;
  byId("deviations").replaceChildren(...view.deviations(edits, undo));
  offer(byId("own-copy"), bytes, "application/json", made?.name);
  refresh();
  result.hidden = true;
}

async function amend(start, next) {
  if (!next.size) return keep(next, null);
  const was = edits;
  const named = preset.value;
  const id = `teacher-${named}`;
  const text = JSON.stringify(editor.configOf(start, id, next, new Date().toLocaleDateString("sv")), null, 2);
  const made = { number: `edit ${++drafts}`, name: `${id}.json`, bytes: new TextEncoder().encode(text), text, start };
  const ready = go.disabled;
  go.disabled = true;
  try {
    await describe({ preset: "", level: level.value, config: made });
  } finally {
    go.disabled = ready;
  }
  if (edits !== was || preset.value !== named || config) throw new Error("Вибір змінився: повторіть.");
  keep(next, made);
}

function editing(start) {
  if (!start) return null;
  const change = (v, made) => {
    const next = new Map(edits).set(v.path, { v, ...made });
    if (editor.unchanged(v, made)) next.delete(v.path);
    return amend(start, next);
  };
  return (value) => editor.control(value, () => edits.get(value.path), change);
}

async function relevel() {
  await show();
  if (!edits.size) return;
  try {
    const answer = await describe(base());
    const found = (path, was) => answer.values.find((value) => value.path === path) ?? was;
    await amend(answer.config_base, new Map([...edits].map(([path, edit]) => [path, { ...edit, v: found(path, edit.v) }])));
  } catch (error) {
    keep(new Map(), null);
    say(`Власні зміни скинуто: ${error.message}`, "danger");
  }
}

async function undo(path) {
  const next = new Map(edits);
  next.delete(path);
  try {
    await amend(edited.start, next);
  } catch (error) {
    say(`Не вдалося скасувати: ${error.message}`, "danger");
  }
}

function offerLevels(names) {
  level.replaceChildren(...names.map((name) => new Option(view.levelName(name), name)));
  level.disabled = level.options.length < 2;
}

async function levels() {
  if (config && !ownType.isConnected) {
    picked = preset.value;
    preset.append(ownType);
    ownType.selected = true;
  } else if (!config && ownType.isConnected) {
    ownType.remove();
    preset.value = picked;
  }
  preset.disabled = Boolean(config);
  unload.hidden = !config;
  if (!config) {
    go.disabled = !up;
    offerLevels(presets.find((entry) => entry.id === preset.value)?.levels ?? []);
    return show();
  }
  const loaded = config;
  go.disabled = true;
  offerLevels([]);
  clear();
  say("Читаю конфігурацію…");
  try {
    const answer = await describe(chosen());
    if (config !== loaded) return;
    offerLevels(answer.levels);
  } catch (error) {
    if (config === loaded) unread(error);
    return;
  }
  await show();
  if (config === loaded) go.disabled = !up;
}

async function load() {
  const chosenFile = own.files[0];
  const number = ++loads;
  keep(new Map(), null);
  config = null;
  if (chosenFile && chosenFile.size > MAX_CONFIG_BYTES) {
    own.value = "";
    await levels();
    return say("Файл конфігурації завеликий: понад 1 МБ.", "danger");
  }
  const bytes = chosenFile ? await chosenFile.arrayBuffer() : null;
  if (number !== loads) return;
  config = chosenFile ? { number, name: chosenFile.name, bytes } : null;
  return levels();
}

function offer(link, bytes, type, name) {
  URL.revokeObjectURL(link.href);
  link.hidden = !bytes;
  if (!bytes) return;
  link.href = URL.createObjectURL(new Blob([bytes], { type }));
  link.download = name;
}

function report({ answer, files }, rules) {
  const { total, round, groups } = view.findings(answer, rules);
  byId("summary").textContent = total;
  byId("round").textContent = round;
  byId("findings").replaceChildren(...groups);
  for (const [link, made, type] of OFFERS) offer(byId(link), files[made], type, answer.downloads?.[made]);
  byId("again").hidden = !files["comments.docx"];
  result.hidden = false;
}

preset.addEventListener("change", () => {
  keep(new Map(), null);
  levels();
});
level.addEventListener("change", relevel);
byId("drop").addEventListener("click", () => keep(new Map(), null));
byId("wish").addEventListener("input", refresh);
own.addEventListener("change", load);
unload.addEventListener("click", () => {
  own.value = "";
  load();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const work = file.files[0];
  if (!work || go.disabled) return;
  result.hidden = true;
  if (work.size > MAX_BYTES) return say("Файл завеликий: понад 50 МБ.", "danger");
  const named = chosen();
  const locked = [go, preset, level, own, unload, wanted].map((control) => [control, control.disabled]);
  const frozen = [byId("about"), byId("edits")];
  for (const [control] of locked) control.disabled = true;
  for (const section of frozen) section.inert = true;
  say("Перевіряю…");
  const started = performance.now();
  try {
    const rules = await describe(named);
    const bytes = await work.arrayBuffer();
    const done = await ask("check", { bytes, name: work.name, copy: wanted.checked, ...named }, [bytes]);
    if (done.answer.error) say(`Не вдалося перевірити: ${done.answer.error}`, "danger");
    else {
      report(done, rules);
      say("");
    }
    console.log(`docfmt: check ${Math.round(performance.now() - started)} ms, ${done.answer.findings?.length ?? 0} findings`);
  } catch (error) {
    say(`Не вдалося перевірити: ${error.message}`, "danger");
  } finally {
    for (const [control, was] of locked) control.disabled = was;
    for (const section of frozen) section.inert = false;
  }
});

restart();
const opened = performance.now();
try {
  const first = await ask("presets");
  presets = first.presets;
  view.closed(first.capability);
  issues = first.site.issues ?? "";
  preset.replaceChildren(...view.presets(presets));
  preset.value = first.site.preset;
  await levels();
  up = true;
  own.disabled = false;
  go.disabled = false;
  say("");
  console.log(`docfmt: ready ${Math.round(performance.now() - opened)} ms, ${presets.length} presets`);
} catch (error) {
  say(`Перевірка не завантажилась: ${error.message}`, "danger");
}
