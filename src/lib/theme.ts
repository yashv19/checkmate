export type ThemePreference = "light" | "dark" | "system";

const themeStorageKey = "checkmate-theme";
const themeSelectEvent = "checkmate:select-theme";

// Apply the saved theme before the page paints, then keep it in sync with the OS and other tabs.
export const themeScript = `
  (() => {
    const key = ${JSON.stringify(themeStorageKey)};
    const root = document.documentElement;
    const themeColor = document.querySelector('meta[name="theme-color"]');
    const systemTheme = matchMedia("(prefers-color-scheme: dark)");

    function applyTheme(value) {
      const preference = value === "light" || value === "dark" ? value : "system";
      const resolved = preference === "system" ? (systemTheme.matches ? "dark" : "light") : preference;
      root.dataset.themePreference = preference;
      root.dataset.theme = resolved;
      themeColor.content = resolved === "dark" ? "#000000" : "#ffffff";
    }

    let saved;
    try { saved = localStorage.getItem(key); } catch {}
    applyTheme(saved);
    systemTheme.addEventListener("change", () => applyTheme(root.dataset.themePreference));
    window.addEventListener("storage", event => {
      if (event.storageArea === localStorage && (event.key === key || event.key === null)) {
        applyTheme(event.newValue);
      }
    });
    window.addEventListener(${JSON.stringify(themeSelectEvent)}, event => {
      applyTheme(event.detail);
      try { localStorage.setItem(key, root.dataset.themePreference); } catch {}
    });
  })();
`;

export function selectTheme(preference: ThemePreference) {
  window.dispatchEvent(new CustomEvent(themeSelectEvent, { detail: preference }));
}

export function subscribeToTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributeFilter: ["data-theme", "data-theme-preference"],
  });
  return () => observer.disconnect();
}

export function getThemePreference(): ThemePreference {
  const value = document.documentElement.dataset.themePreference;
  return value === "light" || value === "dark" ? value : "system";
}

export function getResolvedTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}
