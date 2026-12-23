const byId = (id) => document.getElementById(id);
const [preset, levelBox, share, note] = ["preset", "level-box", "share", "share-note"].map(byId);

export function follow(offered) {
  const named = new URLSearchParams(location.search).get("preset");
  if (document.querySelector("input[name=role]:checked") || !offered.some((entry) => entry.id === named)) return false;
  byId("role-student").checked = true;
  preset.value = named;
  return true;
}

export function offerShare(shown) {
  share.hidden = !shown;
  note.textContent = "";
}

share.addEventListener("click", async () => {
  const link = `${location.origin}${location.pathname}?${new URLSearchParams({ preset: preset.value })}`;
  const unsaid = levelBox.hidden ? "" : " Рівень у посилання не входить.";
  try {
    await navigator.clipboard.writeText(link);
    note.textContent = `Посилання скопійовано.${unsaid}`;
  } catch {
    note.textContent = `Скопіюйте посилання: ${link}${unsaid}`;
  }
});
