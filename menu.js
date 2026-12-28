import { element } from "./work.js";

const byId = (id) => document.getElementById(id);
const VIEWS = ["check", "requirements"];
const WATCHED = { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] };

const shown = (node) => !node.closest("[hidden]");

function reveal(target) {
  for (let fold = target.closest("details"); fold; fold = fold.parentElement.closest("details")) fold.open = true;
  target.scrollIntoView({ block: "start" });
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
}

function link(target, name) {
  const made = element("button", "menu-link", name);
  made.type = "button";
  made.addEventListener("click", () => reveal(target));
  return element("li", "", made);
}

function current(view) {
  const sections = [...view.querySelectorAll("[data-section]")].filter(shown);
  const passed = sections.filter((section) => section.getBoundingClientRect().top <= window.innerHeight / 3);
  return { sections, here: passed.at(-1) ?? sections[0] };
}

let last = "";
let listed = [];

function draw() {
  const view = byId(`view-${document.body.dataset.view}`);
  const { sections, here } = current(view);
  const items = here ? [...here.querySelectorAll("[data-item]")].filter(shown) : [];
  const names = [document.body.dataset.view, sections.indexOf(here), ...sections.map((section) => section.dataset.section),
    ...items.map((item) => item.dataset.item)].join("\n");
  if (names === last && sections.every((section, at) => section === listed[at])) return;
  [last, listed] = [names, sections];
  byId("menu").replaceChildren(...sections.map((section) => {
    const made = link(section, section.dataset.section);
    if (section === here) made.firstChild.setAttribute("aria-current", "true");
    return made;
  }));
  byId("on-page").replaceChildren(...items.map((item) => link(item, item.dataset.item)));
  byId("menu-pick").replaceChildren(new Option("Перейти до розділу", ""), ...sections.map((section, at) => new Option(section.dataset.section, at)));
  byId("menu-box").hidden = !sections.length;
  byId("on-page-box").hidden = !items.length;
}

export function turn(name) {
  document.body.dataset.view = name;
  for (const view of VIEWS) {
    byId(`view-${view}`).hidden = view !== name;
    const tab = byId(`tab-${view}`);
    if (view === name) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }
  draw();
}

export function menus() {
  byId("choose").addEventListener("click", () => {
    turn(VIEWS[0]);
    byId("preset").focus();
  });
  for (const view of VIEWS) byId(`tab-${view}`).addEventListener("click", () => {
    turn(view);
    window.scrollTo(0, 0);
  });
  byId("menu-pick").addEventListener("change", (event) => {
    const target = current(byId(`view-${document.body.dataset.view}`)).sections[Number(event.target.value)];
    if (event.target.value !== "" && target) reveal(target);
  });
  let asked = 0;
  const later = () => {
    if (asked) return;
    asked = requestAnimationFrame(() => {
      asked = 0;
      draw();
    });
  };
  for (const view of VIEWS) new MutationObserver(later).observe(byId(`view-${view}`), WATCHED);
  addEventListener("scroll", later, { passive: true });
  turn(VIEWS[0]);
}
