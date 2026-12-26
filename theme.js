// Run before CSS is requested, avoiding a flash on returning visits.
(() => {
  const marker = Symbol.for("producer-lab.theme");
  // Remix can replace document markup during in-app navigation. The preference
  // belongs to the tab, not the server-rendered HTML or a particular lab.
  if (window[marker]) return;
  window[marker] = true;
  const key = "producer-theme";
  let theme = "light";
  try {
    if (localStorage.getItem(key) === "dark") theme = "dark";
  } catch {}
  const sync = () => {
    const root = document.documentElement;
    if (root.dataset.theme !== theme) root.dataset.theme = theme;
    const toggle = document.querySelector("[data-theme-toggle]");
    const pressed = String(theme === "dark");
    if (toggle && toggle.getAttribute("aria-pressed") !== pressed)
      toggle.setAttribute("aria-pressed", pressed);
  };
  sync();
  document.addEventListener("DOMContentLoaded", sync, { once: true });
  const observer = new MutationObserver(sync);
  observer.observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  document.addEventListener("click", (event) => {
    if (
      !(event.target instanceof Element) ||
      !event.target.closest("[data-theme-toggle]")
    )
      return;
    theme = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(key, theme);
    } catch {}
    sync();
  });
})();
