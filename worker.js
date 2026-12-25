const FETCH_MS = 120000;

async function read(path) {
  const answer = await fetch(path, { signal: AbortSignal.timeout(FETCH_MS) });
  if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
}

async function start() {
  const site = JSON.parse(new TextDecoder().decode(await read("site.json")));
  const { loadPyodide } = await import("./pyodide/pyodide.mjs");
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

function stored(py, folder, name, bytes) {
  py.FS.mkdirTree(folder);
  const path = `${folder}/${name.replace(/[/\\\0]/g, "_").slice(-100)}`;
  py.FS.writeFile(path, new Uint8Array(bytes));
  return path;
}

function withConfig(py, config, call) {
  if (!config) return call("");
  const path = stored(py, "/config", config.name, config.bytes);
  try {
    return call(path);
  } finally {
    py.FS.unlink(path);
  }
}

const PDF_HEAD = "%PDF-";
const ready = start();
let pdfLoaded;

async function loadPdfReader() {
  const { py, site } = await ready;
  const failed = [];
  await py.loadPackage(site.pdf.packages, { errorCallback: (line) => failed.push(line) });
  if (failed.length) throw new Error(failed.join(" "));
  py.unpackArchive(await read(site.pdf.wheel), "wheel", { extractDir: "/wheel" });
  py.runPython("import importlib; importlib.invalidate_caches()");
}

async function readable(bytes) {
  if (new TextDecoder().decode(bytes.slice(0, PDF_HEAD.length)) !== PDF_HEAD) return;
  pdfLoaded ??= loadPdfReader().catch((error) => {
    pdfLoaded = undefined;
    throw error;
  });
  await pdfLoaded;
}

const calls = {
  async presets() {
    const { page, site } = await ready;
    return { presets: JSON.parse(page.presets()), capability: JSON.parse(page.capability()), site };
  },
  async about({ preset, level, config }) {
    const { py, page } = await ready;
    return withConfig(py, config, (loaded) => JSON.parse(page.about(preset, level, loaded)));
  },
  async check({ bytes, name, preset, level, config, copy }) {
    const { py, page } = await ready;
    await readable(bytes);
    const path = stored(py, "/work", name, bytes);
    try {
      const answer = withConfig(py, config, (loaded) => JSON.parse(page.run(path, preset, level, "/out", loaded, copy)));
      const files = Object.keys(answer.downloads ?? {}).map((file) => [file, written(py, `/out/${file}`)]);
      return { answer, files: Object.fromEntries(files) };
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
