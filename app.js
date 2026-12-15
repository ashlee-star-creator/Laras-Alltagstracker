"use strict";

(() => {
  const STORAGE_KEY = "laras-alltagstracker";
  const categories = [
    "water", "sleep", "mood", "symptoms", "habits", "medications",
    "appointments", "goals", "meals", "exercise",
  ];
  const initialState = () => ({
    settings: { waterGoal: 2000 },
    logs: Object.fromEntries(categories.map((category) => [category, []])),
  });
  let state = initialState();
  let storageAvailable = true;

  const $ = (selector, root = document) => root.querySelector(selector);
  const todayISO = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  };
  const previousDayISO = () => {
    const date = new Date();
    date.setDate(date.getDate() - 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  };
  const formatDate = (date, options = { day: "numeric", month: "short" }) =>
    new Intl.DateTimeFormat("de-DE", options).format(date);
  const escapeText = (value) => String(value ?? "").trim();

  function showStorageNotice(message) {
    const notice = $("#storage-notice");
    notice.textContent = message;
    notice.hidden = false;
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return initialState();
      const parsed = JSON.parse(saved);
      if (!parsed || typeof parsed !== "object" || typeof parsed.logs !== "object") {
        throw new Error("Ungültiges Datenformat");
      }
      const fresh = initialState();
      fresh.settings.waterGoal = Number(parsed.settings?.waterGoal) || fresh.settings.waterGoal;
      for (const category of categories) {
        if (Array.isArray(parsed.logs[category])) fresh.logs[category] = parsed.logs[category];
      }
      return fresh;
    } catch (error) {
      storageAvailable = false;
      showStorageNotice("Gespeicherte Daten konnten nicht gelesen werden. Neue Einträge bleiben nur bis zum Schließen dieser Seite verfügbar.");
      return initialState();
    }
  }

  function saveState() {
    if (!storageAvailable) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      storageAvailable = false;
      showStorageNotice("Dein Browser kann Daten gerade nicht dauerhaft speichern. Neue Einträge bleiben nur bis zum Schließen dieser Seite verfügbar.");
    }
  }

  function addEntry(category, values) {
    state.logs[category].unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
      date: todayISO(),
      ...values,
    });
    saveState();
    render();
  }

  function setText(selector, value) {
    const element = $(selector);
    if (element) element.textContent = value;
  }

  function todayEntries(category) {
    return state.logs[category].filter((entry) => entry.date === todayISO());
  }

  function formatAmount(value) {
    return new Intl.NumberFormat("de-DE").format(value);
  }

  const categoryMeta = {
    water: { label: "Wasser", icon: "◉" },
    sleep: { label: "Schlaf", icon: "☾" },
    mood: { label: "Stimmung", icon: "♡" },
    symptoms: { label: "Symptom", icon: "✳" },
    habits: { label: "Alltagsgewohnheiten", icon: "◷" },
    medications: { label: "Medikament", icon: "＋" },
    appointments: { label: "Arzttermin", icon: "▤" },
    goals: { label: "Gesundheitsziel", icon: "✧" },
    meals: { label: "Mahlzeit", icon: "✿" },
    exercise: { label: "Bewegung", icon: "↗" },
  };

  function entryTitle(category, entry) {
    switch (category) {
      case "water": return `${formatAmount(entry.amount)} ml Wasser`;
      case "sleep": return `${String(entry.hours).replace(".", ",")} Stunden Schlaf`;
      case "mood": return `Stimmung: ${entry.mood}`;
      case "symptoms": return entry.symptom;
      case "habits": return "Tagesübersicht";
      case "medications": return entry.name;
      case "appointments": return entry.name;
      case "goals": return entry.title;
      case "meals": return entry.name;
      case "exercise": return entry.name;
      default: return "Eintrag";
    }
  }

  function entryDetail(category, entry) {
    switch (category) {
      case "water": return "";
      case "sleep": return `Qualität: ${entry.quality}`;
      case "mood": return `Stresslevel ${entry.stress}/5${entry.note ? ` · ${entry.note}` : ""}`;
      case "symptoms": return `Intensität ${entry.severity}/5${entry.note ? ` · ${entry.note}` : ""}`;
      case "habits": return `${entry.caffeine} mg Koffein · ${entry.alcohol} alkoholische Getränke · ${entry.cigarettes} Zigaretten · ${String(entry.screenTime).replace(".", ",")} Std. Bildschirmzeit`;
      case "medications": return [entry.schedule, entry.note].filter(Boolean).join(" · ");
      case "appointments": return `${formatDate(new Date(`${entry.date}T00:00:00`), { day: "numeric", month: "long", year: "numeric" })}${entry.time ? ` · ${entry.time} Uhr` : ""}${entry.note ? ` · ${entry.note}` : ""}`;
      case "goals": return entry.done ? "Erledigt – gut gemacht!" : "Ein Schritt nach dem anderen.";
      case "meals": return `${entry.type}${entry.note ? ` · ${entry.note}` : ""}`;
      case "exercise": return `${entry.minutes} Minuten · ${entry.intensity}${entry.note ? ` · ${entry.note}` : ""}`;
      default: return "";
    }
  }

  function createEntryRow(category, entry, { deletable = true } = {}) {
    const row = document.createElement("div");
    row.className = "entry-row";
    const icon = document.createElement("span");
    icon.className = "entry-symbol";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = categoryMeta[category].icon;
    const content = document.createElement("div");
    content.className = "entry-content";
    const title = document.createElement("p");
    title.className = "entry-title";
    title.textContent = entryTitle(category, entry);
    const detailText = entryDetail(category, entry);
    content.append(title);
    if (detailText) {
      const detail = document.createElement("p");
      detail.className = "entry-detail";
      detail.textContent = detailText;
      content.append(detail);
    }
    const date = document.createElement("span");
    date.className = "entry-time";
    const entryDate = entry.createdAt ? new Date(entry.createdAt) : new Date(`${entry.date}T00:00:00`);
    date.textContent = category === "appointments" ? formatDate(new Date(`${entry.date}T00:00:00`)) : formatDate(entryDate, { hour: "2-digit", minute: "2-digit" });
    row.append(icon, content, date);
    if (deletable) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "entry-delete";
      remove.setAttribute("aria-label", `${categoryMeta[category].label} löschen`);
      remove.dataset.deleteCategory = category;
      remove.dataset.deleteId = entry.id;
      remove.textContent = "×";
      row.append(remove);
    }
    return row;
  }

  function renderEntries(category, containerSelector, { limit = 5, emptyText = "Noch keine Einträge." } = {}) {
    const container = $(containerSelector);
    if (!container) return;
    container.replaceChildren();
    const entries = state.logs[category].slice(0, limit);
    if (!entries.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = emptyText;
      container.append(empty);
      return;
    }
    for (const entry of entries) container.append(createEntryRow(category, entry));
  }

  function renderGoals(containerSelector, limit = Infinity) {
    const container = $(containerSelector);
    if (!container) return;
    container.replaceChildren();
    const goals = state.logs.goals.slice(0, limit);
    if (!goals.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Deine persönlichen Ziele erscheinen hier.";
      container.append(empty);
      return;
    }
    for (const goal of goals) {
      const row = document.createElement("div");
      row.className = `goal-item${goal.done ? " completed" : ""}`;
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = `goal-check${goal.done ? " done" : ""}`;
      toggle.setAttribute("aria-label", goal.done ? "Ziel als offen markieren" : "Ziel als erledigt markieren");
      toggle.dataset.toggleGoal = goal.id;
      const text = document.createElement("span");
      text.className = "goal-text";
      text.textContent = goal.title;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "goal-delete";
      remove.setAttribute("aria-label", "Ziel löschen");
      remove.dataset.deleteCategory = "goals";
      remove.dataset.deleteId = goal.id;
      remove.textContent = "×";
      row.append(toggle, text, remove);
      container.append(row);
    }
  }

  function renderRecent() {
    const container = $("#recent-entries");
    const entries = categories
      .flatMap((category) => state.logs[category].map((entry) => ({ category, entry })))
      .sort((a, b) => new Date(b.entry.createdAt || 0) - new Date(a.entry.createdAt || 0))
      .slice(0, 4);
    container.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Deine Einträge werden hier gesammelt.";
      container.append(empty);
      return;
    }
    for (const { category, entry } of entries) container.append(createEntryRow(category, entry, { deletable: false }));
  }

  function renderWater() {
    const total = todayEntries("water").reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
    const goal = Number(state.settings.waterGoal) || 2000;
    const progress = Math.min(100, Math.round((total / goal) * 100));
    setText("#water-total", formatAmount(total));
    setText("#water-goal-label", formatAmount(goal));
    setText("#routine-water-total", formatAmount(total));
    setText("#routine-water-goal", formatAmount(goal));
    $("#water-progress").style.width = `${progress}%`;
    $("#routine-water-progress").style.width = `${progress}%`;
    $("#water-goal").value = goal;
    renderEntries("water", "#water-entries", { limit: 3 });
  }

  function renderSummary() {
    const lastSleep = state.logs.sleep[0];
    if (lastSleep) {
      setText("#sleep-total", String(lastSleep.hours).replace(".", ","));
      setText("#sleep-unit", " Std.");
      setText("#sleep-caption", `Qualität: ${lastSleep.quality}`);
    } else {
      setText("#sleep-total", "–");
      setText("#sleep-unit", "");
      setText("#sleep-caption", "Noch kein Eintrag heute");
    }
    const moods = todayEntries("mood");
    if (moods.length) {
      setText("#mood-total", moods[0].mood);
      setText("#mood-caption", `Stresslevel ${moods[0].stress}/5`);
    } else {
      setText("#mood-total", "–");
      setText("#mood-caption", "Wie fühlst du dich gerade?");
    }
  }

  function renderDate() {
    const now = new Date();
    setText("#today-label", formatDate(now, { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
    setText("#welcome-date", formatDate(now, { weekday: "long", day: "numeric", month: "long" }).toLocaleUpperCase("de-DE"));
    const quotes = [
      "Du darfst stolz auf jeden kleinen Schritt sein.",
      "Heute ist eine gute Gelegenheit, freundlich zu dir zu sein.",
      "Dein Tempo ist genau richtig für dich.",
      "Für dich zu sorgen ist kein Umweg – es ist der Weg.",
      "Auch Ruhe ist ein produktiver Teil deines Weges.",
      "Ein kleiner Schritt heute ist immer noch ein Schritt.",
      "Du bist mehr als das, was du heute schaffst.",
    ];
    setText("#daily-quote", quotes[Math.floor(now.getTime() / 86400000) % quotes.length]);
  }

  function render() {
    renderWater();
    renderSummary();
    renderGoals("#dashboard-goals", 3);
    renderGoals("#goal-entries");
    renderRecent();
    renderEntries("sleep", "#sleep-entries", { limit: 4, emptyText: "Deine Schlafnotizen erscheinen hier." });
    renderEntries("mood", "#mood-entries", { limit: 4 });
    renderEntries("symptoms", "#symptom-entries", { limit: 4 });
    renderEntries("habits", "#habits-entries", { limit: 4 });
    renderEntries("medications", "#medication-entries", { limit: 5 });
    renderEntries("appointments", "#appointment-entries", { limit: 5 });
    renderEntries("meals", "#meal-entries", { limit: 10 });
    renderEntries("exercise", "#exercise-entries", { limit: 10 });
  }

  function formValues(form) {
    return Object.fromEntries(new FormData(form).entries());
  }

  function handleForm(id, category, mapValues = (values) => values) {
    const form = $(`#${id}`);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      addEntry(category, mapValues(formValues(form)));
      form.reset();
      const dateInput = form.querySelector('input[type="date"]');
      if (dateInput) dateInput.value = id === "sleep-form" ? previousDayISO() : todayISO();
      if (id === "water-form") $("#water-amount").value = "250";
      if (id === "mood-form") $("#stress-output").textContent = $("#stress").value;
      if (id === "symptom-form") $("#severity-output").textContent = $("#symptom-severity").value;
      if (id === "habits-form") {
        $("#caffeine").value = "0";
        $("#alcohol").value = "0";
        $("#cigarettes").value = "0";
        $("#screen-time").value = "0";
      }
      if (id === "exercise-form") $("#exercise-intensity").value = "Moderat";
    });
  }

  function setView(name) {
    const view = $(`#view-${name}`);
    if (!view) return;
    document.querySelectorAll(".view").forEach((section) => {
      const active = section === view;
      section.hidden = !active;
      section.classList.toggle("active-view", active);
    });
    document.querySelectorAll(".nav-link").forEach((button) => {
      const active = button.dataset.view === name;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    const titles = { start: "Überblick", routine: "Meine Routine", tagebuch: "Tagebuch", planung: "Planung", ernaehrung: "Ernährung", bewegung: "Bewegung" };
    setText("#page-name", titles[name] || titles.start);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function setup() {
    state = loadState();
    renderDate();
    $("#sleep-date").value = previousDayISO();
    $("#appointment-date").value = todayISO();

    handleForm("water-form", "water", (values) => ({ amount: Number(values.amount) }));
    handleForm("sleep-form", "sleep", (values) => ({ hours: Number(values.hours), quality: values.quality, date: values.date }));
    handleForm("mood-form", "mood", (values) => ({ mood: values.mood, stress: Number(values.stress), note: escapeText(values.note) }));
    handleForm("symptom-form", "symptoms", (values) => ({ symptom: escapeText(values.symptom), severity: Number(values.severity), note: escapeText(values.note) }));
    handleForm("habits-form", "habits", (values) => ({
      caffeine: Number(values.caffeine), alcohol: Number(values.alcohol),
      cigarettes: Number(values.cigarettes), screenTime: Number(values.screenTime),
    }));
    handleForm("medication-form", "medications", (values) => ({
      name: escapeText(values.name), schedule: escapeText(values.schedule), note: escapeText(values.note),
    }));
    handleForm("appointment-form", "appointments", (values) => ({
      name: escapeText(values.name), date: values.date, time: values.time, note: escapeText(values.note),
    }));
    handleForm("meal-form", "meals", (values) => ({
      name: escapeText(values.name), type: values.type, note: escapeText(values.note),
    }));
    handleForm("exercise-form", "exercise", (values) => ({
      name: escapeText(values.name), minutes: Number(values.minutes), intensity: values.intensity, note: escapeText(values.note),
    }));

    $("#goal-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      addEntry("goals", { title: escapeText($("#goal-title").value), done: false });
      form.reset();
    });
    $("#water-goal-form").addEventListener("submit", (event) => {
      event.preventDefault();
      if (!event.currentTarget.reportValidity()) return;
      state.settings.waterGoal = Number($("#water-goal").value);
      saveState();
      render();
    });

    for (const [inputId, outputId] of [["stress", "stress-output"], ["symptom-severity", "severity-output"]]) {
      $(`#${inputId}`).addEventListener("input", (event) => setText(`#${outputId}`, event.currentTarget.value));
    }

    document.addEventListener("click", (event) => {
      const nav = event.target.closest("[data-view], [data-go]");
      if (nav) {
        const destination = nav.dataset.view || nav.dataset.go;
        if (destination) setView(destination);
        return;
      }
      const remove = event.target.closest("[data-delete-category]");
      if (remove) {
        const { deleteCategory, deleteId } = remove.dataset;
        state.logs[deleteCategory] = state.logs[deleteCategory].filter((entry) => entry.id !== deleteId);
        saveState();
        render();
        return;
      }
      const toggle = event.target.closest("[data-toggle-goal]");
      if (toggle) {
        const goal = state.logs.goals.find((entry) => entry.id === toggle.dataset.toggleGoal);
        if (goal) goal.done = !goal.done;
        saveState();
        render();
      }
    });

    $("#export-data").addEventListener("click", () => {
      const data = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `laras-alltagstracker-${todayISO()}.json`;
      link.click();
      URL.revokeObjectURL(url);
    });
    $("#delete-data").addEventListener("click", () => {
      if (!window.confirm("Möchtest du wirklich alle gespeicherten Einträge und Ziele auf diesem Gerät löschen?")) return;
      state = initialState();
      try {
        localStorage.removeItem(STORAGE_KEY);
        storageAvailable = true;
        $("#storage-notice").hidden = true;
      } catch (error) {
        storageAvailable = false;
        showStorageNotice("Daten konnten nicht aus dem Browserspeicher gelöscht werden. Bitte lösche die Websitedaten in deinen Browsereinstellungen.");
      }
      render();
    });

    render();
  }

  setup();
})();
