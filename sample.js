import { element } from "./work.js";

const WIDE = "(pointer: fine) and (min-width: 992px)";

function button(classes, label, pressed) {
  const made = element("button", classes, label);
  made.type = "button";
  made.addEventListener("click", pressed);
  return made;
}

function download(path, label) {
  const made = element("a", "btn btn-outline-secondary", label);
  made.href = path;
  made.download = "";
  return made;
}

function pages(view, classes) {
  return element("div", classes, ...view.pages.map((path, at) => {
    const image = element("img", "sample-page");
    image.loading = "lazy";
    image.src = path;
    image.alt = `Сторінка ${at + 1} зразка`;
    image.dataset.page = at + 1;
    return image;
  }));
}

function preview(view) {
  if (!navigator.pdfViewerEnabled || !matchMedia(WIDE).matches) return pages(view, "sample-pages");
  const frame = element("iframe", "sample-frame");
  frame.src = `${view.pdf}#navpanes=0&view=FitH`;
  frame.title = "Зразок у PDF";
  frame.loading = "lazy";
  return frame;
}

function full(view) {
  const dialog = element("dialog", "sample-full");
  dialog.id = "sample-full";
  dialog.setAttribute("aria-label", "Зразок на весь екран");
  const close = button("btn btn-primary", "Закрити", () => dialog.close());
  close.id = "sample-close";
  const body = pages(view, "sample-sheet");
  dialog.append(element("div", "sample-bar", close), body);
  const open = (page) => {
    dialog.showModal();
    body.querySelector(`img[data-page="${page}"]`)?.scrollIntoView({ block: "start" });
  };
  return { dialog, open };
}

export function show(box, files) {
  const file = files.find((listed) => listed.view);
  box.hidden = !file;
  if (!file) return box.replaceChildren();
  const { view } = file;
  const { dialog, open } = full(view);
  const whole = button("btn btn-primary", "На весь екран", () => open(1));
  whole.id = "sample-open";
  const parts = view.parts.map((part) => {
    const made = button("btn btn-sm btn-outline-secondary", `${part.title} · с. ${part.page}`, () => open(part.page));
    made.dataset.page = part.page;
    return made;
  });
  box.replaceChildren(
    element("h2", "h5", "Зразок правильно оформленої роботи"),
    element("div", "d-flex flex-wrap gap-2 mb-2", whole, download(file.path, "Завантажити Word"), download(view.pdf, "Завантажити PDF")),
    preview(view),
    element("p", "small mt-2 mb-1", "Відкрити зразок на потрібному місці:"),
    element("div", "sample-parts d-flex flex-wrap gap-2", ...parts),
    dialog,
  );
}
