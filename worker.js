import { loadPyodide } from "./pyodide/pyodide.mjs";

const FETCH_MS = 120000;

async function read(path) {
  const answer = await fetch(path, { signal: AbortSignal.timeout(FETCH_MS) });
  if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
}

async function start() {
  const site = JSON.parse(new TextDecoder().decode(await read("site.json")));
  const py = await loadPyodide({ indexURL: "./pyodide/" });
  await py.loadPackage(["lxml", "pillow"]);
  py.unpackArchive(await read(site.wheel), "wheel", { extractDir: "/wheel" });
  py.FS.mkdirTree("/page");
  py.FS.writeFile("/page/page.py", await read("page.py"));
  py.runPython("import sys; sys.path[:0] = ['/wheel', '/page']");
  return { py, page: py.pyimport("page"), site };
}

function written(py, path) {
  return py.FS.analyzePath(path).exists ? py.FS.readFile(path) : null;
}

const ready = start();

const calls = {
  async presets() {
    const { page, site } = await ready;
    return { presets: JSON.parse(page.presets()), capability: JSON.parse(page.capability()), site };
  },
  async about({ preset, level }) {
    const { page } = await ready;
    return JSON.parse(page.about(preset, level));
  },
  async check({ bytes, name, preset, level }) {
    const { py, page } = await ready;
    py.FS.mkdirTree("/work");
    const path = `/work/${name.replace(/[/\\\0]/g, "_").slice(-100)}`;
    py.FS.writeFile(path, new Uint8Array(bytes));
    try {
      const answer = JSON.parse(page.run(path, preset, level, "/out"));
      return { answer, comments: written(py, "/out/comments.docx"), report: written(py, "/out/report.html") };
    } finally {
      py.FS.unlink(path);
    }
  },
};

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ id: data.id, result: await calls[data.call](data) });
  } catch (error) {
    console.error(error);
    self.postMessage({ id: data.id, error: String(error.message || error).trim().split("\n").pop() });
  }
};
