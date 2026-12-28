import { menus, turn } from "./menu.js";
import { ask, start } from "./calls.js";
import * as editor from "./editor.js";
import { follow, offerShare } from "./link.js";
import { bind, offer, report } from "./result.js";
import * as steps from "./steps.js";
import * as view from "./view.js";

const MAX_BYTES = 50 * 1024 * 1024;
const MAX_CONFIG_BYTES = 1024 * 1024;
const FETCH_MS = 60000;
const LOAD_LIMIT_MS = 80000;
const KEPT_REQUIREMENTS = 8;

const byId = (id) => document.getElementById(id);
const [form, preset, level, file, go, state, result, about, own, unload] =
  ["form", "preset", "level", "file", "go", "state", "result", "about", "config", "unload"].map(byId);
const described = new Map();
let presets = [];
let config = null;
let edits = new Map();
let edited = null;
let drafts = 0;
let issues = "";
let loads = 0;
let up = false;
let picked = "";
let usable = false;
let pending = 0;
let checking = false;
let shown = 0;
const ownType = new Option("За конфігурацією викладача", "");

const roles = [...document.querySelectorAll("input[name=role]")];
const another = byId("another");
let loadTimer;
const labelled = () => (byId("file-name").textContent = file.files[0]?.name ?? "");
const unpick = () => {
  file.value = "";
  labelled();
  document.querySelector("main").classList.remove("wide");
};
const role = () => document.querySelector("input[name=role]:checked")?.value ?? "";
const typed = () => Boolean(preset.value || config);

const takesPdf = () => Boolean(!config && presets.find((offered) => offered.id === preset.value)?.pdf);

function arm() {
  go.disabled = !up || !typed() || !usable || pending > 0 || checking;
}

function render() {
  const now = steps.stepNow(role(), typed());
  steps.showSteps(now, shown !== 0 && now !== shown);
  steps.forRole(role());
  shown = now;
}

function say(text, kind = "secondary") {
  state.textContent = text;
  state.className = `alert alert-${kind}`;
  state.hidden = !text;
}

function base() {
  return { preset: config ? "" : preset.value, level: level.value, config };
}

function chosen() {
  return edited ? { preset: base().preset, level: level.value, config: edited } : base();
}

async function describe(named) {
  const key = `${named.config?.number ?? named.preset} ${named.level}`;
  if (!described.has(key)) {
    const answer = ask("about", named).then((found) => {
      if (found.error) throw new Error(found.error);
      return found;
    });
    answer.catch(() => described.get(key) === answer && described.delete(key));
    described.set(key, answer);
    if (described.size > KEPT_REQUIREMENTS) described.delete(described.keys().next().value);
  }
  return described.get(key);
}

const same = (named) => JSON.stringify([named.preset, named.level, named.config?.number]) ===
  JSON.stringify([base().preset, level.value, config?.number]);

function clear() {
  result.hidden = true;
  byId("unjudged").textContent = "";
  view.samples(byId("samples"), config ? null : presets.find((offered) => offered.id === preset.value), level.value);
  about.replaceChildren();
  byId("no-preset").hidden = Boolean(preset.value || config);
  if (!checking) say("");
}

async function show() {
  const named = base();
  clear();
  if (up && !checking) say("Читаю вимоги…");
  try {
    const answer = await describe(named);
    if (!same(named)) return;
    if (up && !checking) say("");
    byId("unjudged").textContent = view.unjudged(answer);
    about.replaceChildren(...view.preset(answer,
      named.config || role() !== "teacher" ? null : editing(answer.config_base), role() === "teacher",
      [named.config?.name ?? preset.selectedOptions[0]?.text, named.level && view.levelName(named.level)].filter(Boolean).join(" · ")));
    byId("no-preset").hidden = true;
  } catch (error) {
    if (same(named)) unread(error);
    return false;
  }
}

function unread(error) {
  const refused = view.rejected(error);
  if (document.body.dataset.view === "requirements") about.replaceChildren(view.element("p", "", "Вимоги не прочиталися: причина на вкладці перевірки."));
  say(refused ? `Конфігурацію не прийнято: ${refused}` : `Не вдалося прочитати вимоги: ${view.explain(error)}`, "danger");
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
  pending += 1;
  arm();
  try {
    await describe({ preset: "", level: level.value, config: made });
  } finally {
    pending -= 1;
    arm();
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
  pending += 1;
  arm();
  try {
    await relevelled();
  } finally {
    pending -= 1;
    arm();
  }
}

async function relevelled() {
  await show();
  if (!edits.size) return;
  try {
    const answer = await describe(base());
    const found = (path, was) => answer.values.find((value) => value.path === path) ?? was;
    await amend(answer.config_base, new Map([...edits].map(([path, edit]) => [path, { ...edit, v: found(path, edit.v) }])));
  } catch (error) {
    keep(new Map(), null);
    say(`Власні зміни скинуто: ${view.explain(error)}`, "danger");
  }
}

async function undo(path) {
  const next = new Map(edits);
  next.delete(path);
  try {
    await amend(edited.start, next);
  } catch (error) {
    say(`Не вдалося скасувати: ${view.explain(error)}`, "danger");
  }
}

function offerLevels(names) {
  level.replaceChildren(...names.map((name) => new Option(view.levelName(name), name)));
  level.disabled = level.options.length < 2;
  byId("level-box").hidden = level.disabled;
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
  offerShare(!config && Boolean(preset.value));
  steps.accept(takesPdf());
  if (config) byId("preset-note").textContent = "";
  render();
  usable = !config;
  arm();
  byId("preset-full").textContent = config ? "" : preset.value && preset.selectedOptions[0].text;
  if (!config && !preset.value) {
    byId("preset-note").textContent = "";
    offerLevels([]);
    return clear();
  }
  if (!config) {
    const entry = presets.find((offered) => offered.id === preset.value);
    byId("preset-note").textContent = view.draftNote(entry);
    offerLevels(entry?.levels ?? []);
    return show();
  }
  const loaded = config;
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
  const read = await show();
  if (config !== loaded || read === false) return;
  usable = true;
  arm();
}

async function load() {
  const chosenFile = own.files[0];
  const number = ++loads;
  keep(new Map(), null);
  config = null;
  if (chosenFile) {
    usable = false;
    arm();
  }
  if (chosenFile && chosenFile.size > MAX_CONFIG_BYTES) {
    own.value = "";
    await levels();
    return say("Файл конфігурації завеликий: понад 1 МБ.", "danger");
  }
  let bytes = null;
  try {
    bytes = chosenFile ? await chosenFile.arrayBuffer() : null;
  } catch (error) {
    if (number !== loads) return;
    own.value = "";
    await levels();
    return say(`Конфігурацію не прочитано: ${view.explain(error)}`, "danger");
  }
  if (number !== loads) return;
  config = chosenFile ? { number, name: chosenFile.name, bytes } : null;
  return levels();
}

bind();
menus();
steps.requirements(() => turn("requirements"));
preset.addEventListener("change", () => {
  keep(new Map(), null);
  another.hidden = true;
  unpick();
  levels();
});
for (const choice of roles) {
  choice.addEventListener("change", () => {
    keep(new Map(), null);
    another.hidden = true;
    unpick();
    own.value = "";
    picked = "";
    preset.value = "";
    load();
  });
}
another.addEventListener("click", () => {
  another.hidden = true;
  unpick();
  result.hidden = true;
  say("");
  file.focus();
});
level.addEventListener("change", relevel);
file.addEventListener("change", () => {
  labelled();
  if (usable && state.classList.contains("alert-danger")) say("");
});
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
  if (work.size > MAX_BYTES) {
    unpick();
    return say("Файл завеликий: понад 50 МБ.", "danger");
  }
  const named = chosen();
  const unlock = steps.lock([preset, level, own, unload, file, ...roles], [byId("about"), byId("edits")]);
  checking = true;
  arm();
  another.hidden = true;
  say("Перевіряю…");
  const started = performance.now();
  try {
    const rules = await describe(named);
    const bytes = await work.arrayBuffer();
    const done = await ask("check", { bytes, name: work.name, copy: true, ...named }, [bytes]);
    if (done.answer.error) {
      unpick();
      say(`Не вдалося перевірити: ${view.explain(new Error(done.answer.error))}`, "danger");
    } else {
      report(done, rules, work.name);
      say("");
      byId("summary").focus({ preventScroll: true });
    }
    console.log(`docfmt: check ${Math.round(performance.now() - started)} ms, ${done.answer.findings?.length ?? 0} findings`);
  } catch (error) {
    unpick();
    if (up) say(`Не вдалося перевірити: ${view.explain(error)}`, "danger");
  } finally {
    if (up) {
      another.hidden = false;
      unlock();
    }
    checking = false;
    arm();
  }
});

start(() => up, () => {
  up = false;
  own.disabled = true;
  arm();
  say("Перевірка зупинилася. Оновіть сторінку.", "danger");
});
const opened = performance.now();
loadTimer = setTimeout(() => steps.loadFailed(""), LOAD_LIMIT_MS);
try {
  const reply = await fetch("site.json", { signal: AbortSignal.timeout(FETCH_MS) });
  if (!reply.ok) throw new Error(`site.json: ${reply.status}`);
  const site = await reply.json();
  issues = site.issues ?? "";
  if (site.version && site.published) byId("release").textContent = `Версія ${site.version}, остання публікація ${site.published}`;
  presets = site.offer;
  preset.replaceChildren(new Option("Оберіть тип роботи", ""), ...view.presets(presets, presets.map((entry) => entry.id)));
  render();
  if (follow(presets)) levels();
  const first = await ask("presets");
  view.closed(first.capability);
  const offered = first.capability.presets;
  if (!offered?.length || presets.some((entry) => !offered.includes(entry.id))) throw new Error("ця версія перевірки не називає типів робіт сторінки");
  up = true;
  clearTimeout(loadTimer);
  steps.loadReady();
  own.disabled = false;
  arm();
  say("");
  console.log(`docfmt: ready ${Math.round(performance.now() - opened)} ms, ${presets.length} presets`);
} catch (error) {
  clearTimeout(loadTimer);
  steps.loadFailed(view.explain(error, ""));
}
