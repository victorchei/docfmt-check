const STEP_LAST = 3;

export function stepNow(role, typed) {
  if (!role) return 1;
  return typed ? STEP_LAST : 2;
}

export function showSteps(now, moved) {
  for (const section of document.querySelectorAll("[data-step]")) {
    const number = Number(section.dataset.step);
    section.hidden = number > now;
    if (number === now) section.setAttribute("aria-current", "step");
    else section.removeAttribute("aria-current");
  }
  for (const part of document.querySelectorAll("[data-from]")) part.hidden = Number(part.dataset.from) > now;
  const arrowing = document.activeElement?.matches("input[name=role]");
  if (moved && !arrowing) document.querySelector(`[data-step="${now}"] [data-heading]`)?.focus();
}

export function forRole(role) {
  for (const part of document.querySelectorAll("[data-for]")) part.hidden = part.dataset.for !== role;
}
