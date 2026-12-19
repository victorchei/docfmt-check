const CALL_MS = 300000;
const PROBE_MS = 80000;
const waiting = new Map();
let worker;
let number = 0;
let up = () => false;
let died = () => {};
let revived = false;
let stopped = null;

export function start(ready, onDead) {
  up = ready;
  died = onDead;
  restart();
}

function revive() {
  if (revived) return die();
  revived = true;
  restart();
  ask("presets", {}, [], PROBE_MS).catch(die);
}

function die() {
  if (stopped) return;
  stopped = new Error("перевірка зупинилася");
  worker.terminate();
  fail(stopped);
  died();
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
    if (up()) revive();
  };
}

function fail(error) {
  for (const call of waiting.values()) {
    clearTimeout(call.timer);
    call.reject(error);
  }
  waiting.clear();
}

export function ask(call, data = {}, transfer = [], limit = CALL_MS) {
  if (stopped) return Promise.reject(stopped);
  return new Promise((resolve, reject) => {
    const id = ++number;
    const timer = setTimeout(() => {
      fail(new Error("перевірка не відповіла вчасно"));
      revive();
    }, limit);
    waiting.set(id, { resolve, reject, timer });
    worker.postMessage({ id, call, ...data }, transfer);
  });
}
