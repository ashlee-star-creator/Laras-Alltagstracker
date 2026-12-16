"use strict";

(() => {
  const key = "mindfulme-theme";
  let dark = false;
  let storageError = false;
  try { dark = localStorage.getItem(key) === "dark"; }
  catch { storageError = true; }

  function applyTheme() {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      button.setAttribute("aria-pressed", String(dark));
      button.textContent = dark ? "☀ Hellmodus" : "☾ Darkmode";
    });
  }
  applyTheme();
  document.addEventListener("DOMContentLoaded", () => {
    applyTheme();
    const showError = () => {
      const notice = document.querySelector("#storage-notice");
      const profileError = document.querySelector("#profile-error");
      const message = "Das Design kann in diesem Browser nicht dauerhaft gespeichert werden.";
      notice.textContent = message;
      notice.hidden = false;
      profileError.textContent = message;
      profileError.hidden = false;
    };
    if (storageError) showError();
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => button.addEventListener("click", () => {
      dark = !dark;
      applyTheme();
      try { localStorage.setItem(key, dark ? "dark" : "light"); }
      catch { showError(); }
    }));
    window.addEventListener("storage", (event) => {
      if (event.key === key || event.key === null) {
        dark = event.newValue === "dark";
        applyTheme();
      }
    });
  });
})();
