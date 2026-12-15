"use strict";

(() => {
  const STORAGE_KEY = "laras-alltagstracker";
  const categories = [
    "water", "sleep", "mood", "symptoms", "habits", "medications",
    "appointments", "goals", "meals", "exercise",
  ];
  const initialState = () => ({
    settings: {
      waterGoal: 2000,
      stepGoal: 7000,
      stepsByDate: {},
      recipePreferences: { allergies: [], otherAllergies: [], dislikes: [], likes: [] },
      recipeFeedback: {},
    },
    logs: Object.fromEntries(categories.map((category) => [category, []])),
  });
  let state = initialState();
  let storageAvailable = true;
  let stepCounterActive = false;
  let stepCountDirty = 0;
  let lastStepAt = 0;
  let aboveStepThreshold = false;
  let lastSensorSaveAt = 0;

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
      fresh.settings.stepGoal = Number(parsed.settings?.stepGoal) || fresh.settings.stepGoal;
      fresh.settings.stepsByDate = parsed.settings?.stepsByDate && typeof parsed.settings.stepsByDate === "object"
        ? Object.fromEntries(Object.entries(parsed.settings.stepsByDate).filter(([date, count]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Number(count))).map(([date, count]) => [date, Math.max(0, Math.min(200000, Math.floor(Number(count))))]))
        : {};
      const savedPreferences = parsed.settings?.recipePreferences;
      if (savedPreferences && typeof savedPreferences === "object") {
        fresh.settings.recipePreferences = {
          allergies: Array.isArray(savedPreferences.allergies) ? savedPreferences.allergies.filter((item) => typeof item === "string") : [],
          otherAllergies: Array.isArray(savedPreferences.otherAllergies) ? savedPreferences.otherAllergies.filter((item) => typeof item === "string") : [],
          dislikes: Array.isArray(savedPreferences.dislikes) ? savedPreferences.dislikes.filter((item) => typeof item === "string") : [],
          likes: Array.isArray(savedPreferences.likes) ? savedPreferences.likes.filter((item) => typeof item === "string") : [],
        };
      }
      if (parsed.settings?.recipeFeedback && typeof parsed.settings.recipeFeedback === "object" && !Array.isArray(parsed.settings.recipeFeedback)) {
        fresh.settings.recipeFeedback = parsed.settings.recipeFeedback;
      }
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

  const recipes = [
    { id: "linsen-quinoa", name: "Linsen-Quinoa-Bowl", description: "Sättigende Linsen, buntes Gemüse und frische Kräuter.", ingredients: ["Rote Linsen", "Quinoa", "Tomaten", "Babyspinat", "Zitrone", "Petersilie"], allergens: [], time: "25 Min.", tags: ["Linsen", "Quinoa", "Tomaten", "Spinat", "Zitrone"] },
    { id: "vollkorn-couscous", name: "Vollkorn-Couscous mit Gemüse", description: "Ein bunter Couscous-Teller mit Kichererbsen und Ofengemüse.", ingredients: ["Vollkorn-Couscous", "Kichererbsen", "Zucchini", "Paprika", "Zitrone", "Minze"], allergens: ["Gluten"], time: "25 Min.", tags: ["Couscous", "Kichererbsen", "Zucchini", "Paprika", "Zitrone"] },
    { id: "ofenkartoffel-quark", name: "Ofenkartoffel mit Kräuterquark", description: "Knusprige Kartoffel mit cremigem Quark und knackigem Salat.", ingredients: ["Kartoffeln", "Magerquark", "Schnittlauch", "Gurke", "Blattsalat"], allergens: ["Milch"], time: "45 Min.", tags: ["Kartoffeln", "Quark", "Gurke", "Kräuter"] },
    { id: "kichererbsen-curry", name: "Mildes Kichererbsen-Curry", description: "Wärmendes Curry mit Kichererbsen, Spinat und Kokosmilch.", ingredients: ["Kichererbsen", "Kokosmilch", "Tomaten", "Babyspinat", "Vollkornreis", "Ingwer"], allergens: [], time: "30 Min.", tags: ["Kichererbsen", "Kokos", "Tomaten", "Spinat", "Reis"] },
    { id: "lachs-gemuese", name: "Lachs mit Ofengemüse", description: "Lachsfilet mit buntem Gemüse und Zitronen-Kräuter-Dressing.", ingredients: ["Lachs", "Süßkartoffel", "Brokkoli", "Zitrone", "Olivenöl"], allergens: ["Fisch"], time: "35 Min.", tags: ["Lachs", "Süßkartoffel", "Brokkoli", "Zitrone"] },
    { id: "gemuese-feta", name: "Buntes Ofengemüse mit Feta", description: "Saisonales Gemüse aus dem Ofen, dazu würziger Feta.", ingredients: ["Zucchini", "Paprika", "Kirschtomaten", "Feta", "Thymian"], allergens: ["Milch"], time: "35 Min.", tags: ["Zucchini", "Paprika", "Tomaten", "Feta"] },
    { id: "tofu-gemuese", name: "Tofu-Gemüse-Pfanne", description: "Knuspriger Tofu mit knackigem Gemüse und Vollkornreis.", ingredients: ["Tofu", "Brokkoli", "Karotten", "Vollkornreis", "Sesam"], allergens: ["Soja", "Sesam"], time: "25 Min.", tags: ["Tofu", "Brokkoli", "Karotten", "Reis", "Sesam"] },
    { id: "bohnen-tomaten-suppe", name: "Weiße-Bohnen-Tomatensuppe", description: "Eine herzhafte Suppe mit weißen Bohnen und frischem Basilikum.", ingredients: ["Weiße Bohnen", "Tomaten", "Karotten", "Zwiebeln", "Basilikum"], allergens: [], time: "30 Min.", tags: ["Bohnen", "Tomaten", "Karotten", "Basilikum"] },
    { id: "buchweizen-pfannkuchen", name: "Buchweizen-Pfannkuchen", description: "Herzhafte Pfannkuchen mit Spinat und frischen Tomaten.", ingredients: ["Buchweizenmehl", "Ei", "Milch", "Babyspinat", "Tomaten"], allergens: ["Ei", "Milch"], time: "20 Min.", tags: ["Buchweizen", "Ei", "Spinat", "Tomaten"] },
    { id: "joghurt-obst", name: "Joghurt mit Obst und Nüssen", description: "Ein schnelles Frühstück mit Naturjoghurt, Obst und Nuss-Topping.", ingredients: ["Naturjoghurt", "Beeren", "Apfel", "Walnüsse", "Leinsamen"], allergens: ["Milch", "Nüsse"], time: "10 Min.", tags: ["Joghurt", "Beeren", "Apfel", "Nüsse"] },
  ];

  const normalizeFood = (value) => String(value ?? "").trim().toLocaleLowerCase("de-DE")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const splitFoodList = (value) => String(value ?? "").split(",").map((item) => item.trim()).filter(Boolean);

  function recipeTerms(recipe) {
    return [...recipe.ingredients, ...recipe.allergens, ...recipe.tags].map(normalizeFood);
  }

  function recipeContains(recipe, term) {
    const searchTerm = normalizeFood(term);
    if (!searchTerm) return false;
    return recipeTerms(recipe).some((ingredient) => ingredient.includes(searchTerm) || searchTerm.includes(ingredient));
  }

  function recipeIsAllergen(recipe, allergy) {
    const aliases = {
      gluten: ["gluten", "weizen", "roggen", "gerste", "dinkel"],
      milch: ["milch", "quark", "feta", "joghurt"],
      ei: ["ei", "eier"],
      erdnusse: ["erdnuss"],
      nusse: ["nuss", "mandel", "walnuss", "haselnuss", "cashew", "pistazie", "pekannuss", "macadamia"],
      soja: ["soja", "tofu"],
      sesam: ["sesam"],
      fisch: ["fisch", "lachs"],
      sellerie: ["sellerie"],
    };
    const key = normalizeFood(allergy);
    const matches = aliases[key] || [key];
    return matches.some((term) => recipeContains(recipe, term));
  }

  function recipeScore(recipe, preferences) {
    const feedback = state.settings.recipeFeedback[recipe.id] || {};
    let score = feedback.tried ? -1 : 0;
    if (feedback.liked === true) score += 12;
    if (feedback.liked === false) score -= 8;
    if (Number.isFinite(Number(feedback.rating))) score += (Number(feedback.rating) - 3) * 3;
    const recipeTags = new Set(recipe.tags.map(normalizeFood));
    for (const otherRecipe of recipes) {
      if (otherRecipe.id === recipe.id) continue;
      const otherFeedback = state.settings.recipeFeedback[otherRecipe.id];
      if (!otherFeedback) continue;
      const rating = Number(otherFeedback.rating);
      const signal = otherFeedback.liked === true ? 2
        : otherFeedback.liked === false ? -2
          : rating >= 4 ? 1.5
            : rating > 0 && rating <= 2 ? -1.5
              : 0;
      if (signal === 0) continue;
      const otherTags = new Set(otherRecipe.tags.map(normalizeFood));
      const overlap = [...recipeTags].filter((tag) => otherTags.has(tag)).length;
      const similarity = overlap / (recipeTags.size + otherTags.size - overlap);
      score += signal * similarity * 5;
    }
    for (const term of preferences.likes) if (recipeContains(recipe, term)) score += 5;
    return score;
  }

  function renderRecipes() {
    const container = $("#recipe-suggestions");
    const preferences = state.settings.recipePreferences;
    const allergies = [...preferences.allergies, ...preferences.otherAllergies];
    const candidates = recipes.filter((recipe) =>
      !allergies.some((allergy) => recipeIsAllergen(recipe, allergy))
      && !preferences.dislikes.some((dislike) => recipeContains(recipe, dislike)));
    candidates.sort((a, b) => recipeScore(b, preferences) - recipeScore(a, preferences));
    container.replaceChildren();
    if (!candidates.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state recipe-empty";
      empty.textContent = "Mit diesen Angaben haben wir gerade keine passenden Vorschläge. Passe deine Vorlieben oder Filter an, um weitere Ideen zu sehen.";
      container.append(empty);
      return;
    }

    for (const recipe of candidates) {
      const feedback = state.settings.recipeFeedback[recipe.id] || {};
      const card = document.createElement("article");
      card.className = "recipe-card";
      const top = document.createElement("div");
      top.className = "recipe-card-top";
      const icon = document.createElement("span");
      icon.className = "recipe-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "✿";
      const time = document.createElement("span");
      time.className = "recipe-time";
      time.textContent = recipe.time;
      top.append(icon, time);
      const title = document.createElement("h3");
      title.textContent = recipe.name;
      const description = document.createElement("p");
      description.className = "recipe-description";
      description.textContent = recipe.description;
      const ingredients = document.createElement("p");
      ingredients.className = "recipe-ingredients";
      ingredients.textContent = `Zutaten: ${recipe.ingredients.join(", ")}`;
      const allergenInfo = document.createElement("p");
      allergenInfo.className = "recipe-allergens";
      allergenInfo.textContent = recipe.allergens.length
        ? `Enthält: ${recipe.allergens.join(", ")}`
        : "Keine der häufigen Allergengruppen angegeben";
      const ratingLabel = document.createElement("span");
      ratingLabel.className = "recipe-rating-label";
      ratingLabel.textContent = "Wie findest du es?";
      const stars = document.createElement("div");
      stars.className = "recipe-stars";
      stars.setAttribute("role", "group");
      stars.setAttribute("aria-label", `Bewertung für ${recipe.name}`);
      for (let rating = 1; rating <= 5; rating += 1) {
        const star = document.createElement("button");
        star.type = "button";
        star.className = `rating-star${rating <= Number(feedback.rating || 0) ? " selected" : ""}`;
        star.setAttribute("aria-label", `${rating} von 5 Sternen`);
        star.setAttribute("aria-pressed", String(rating === Number(feedback.rating)));
        star.dataset.recipeAction = "rate";
        star.dataset.recipeId = recipe.id;
        star.dataset.rating = String(rating);
        star.textContent = "★";
        stars.append(star);
      }
      const actions = document.createElement("div");
      actions.className = "recipe-actions";
      const like = document.createElement("button");
      like.type = "button";
      like.className = `button recipe-like${feedback.liked === true ? " chosen" : ""}`;
      like.setAttribute("aria-pressed", String(feedback.liked === true));
      like.dataset.recipeAction = "like";
      like.dataset.recipeId = recipe.id;
      like.textContent = feedback.liked === true ? "♥ Gefällt dir" : "♡ Gefällt mir";
      const tried = document.createElement("button");
      tried.type = "button";
      tried.className = `button recipe-tried${feedback.tried ? " chosen" : ""}`;
      tried.setAttribute("aria-pressed", String(Boolean(feedback.tried)));
      tried.dataset.recipeAction = "tried";
      tried.dataset.recipeId = recipe.id;
      tried.textContent = feedback.tried ? "✓ Probiert" : "Zum Probieren merken";
      actions.append(like, tried);
      card.append(top, title, description, ingredients, allergenInfo, ratingLabel, stars, actions);
      container.append(card);
    }
  }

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

  function currentStepCount() {
    return Math.max(0, Math.floor(Number(state.settings.stepsByDate[todayISO()]) || 0));
  }

  function renderSteps() {
    const steps = currentStepCount();
    const goal = Number(state.settings.stepGoal) || 7000;
    const progress = Math.min(100, Math.round((steps / goal) * 100));
    setText("#steps-total", formatAmount(steps));
    setText("#steps-goal-label", formatAmount(goal));
    setText("#step-counter-total", formatAmount(steps));
    setText("#step-counter-goal-label", formatAmount(goal));
    $("#steps-progress").style.width = `${progress}%`;
    $("#step-counter-progress").style.width = `${progress}%`;
    $("#step-goal").value = goal;
  }

  function loadRecipePreferences() {
    const preferences = state.settings.recipePreferences;
    document.querySelectorAll('#recipe-preferences-form input[name="allergies"]').forEach((input) => {
      input.checked = preferences.allergies.includes(input.value);
    });
    $("#other-allergies").value = preferences.otherAllergies.join(", ");
    $("#food-dislikes").value = preferences.dislikes.join(", ");
    $("#food-likes").value = preferences.likes.join(", ");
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
      "Du musst nicht alles schaffen – ein Anfang genügt.",
      "Pausen sind Teil deines Fortschritts.",
      "Sei heute so freundlich zu dir wie zu einem guten Freund.",
      "Dein Wohlbefinden verdient Zeit und Aufmerksamkeit.",
      "Jeder Atemzug ist eine neue Möglichkeit, kurz innezuhalten.",
      "Du darfst deinen eigenen Weg gehen, Schritt für Schritt.",
      "Kleine Gewohnheiten können große Fürsorge sein.",
      "Nicht jeder Tag muss perfekt sein, um wertvoll zu sein.",
      "Du darfst langsam gehen und trotzdem vorankommen.",
      "Heute zählt, was dir guttut – nicht, was andere erwarten.",
      "Es ist in Ordnung, Hilfe anzunehmen und sanft mit dir zu sein.",
      "Ein liebevoller Gedanke an dich selbst ist ein guter Anfang.",
      "Du bist auf deinem Weg, auch wenn du ihn gerade nicht siehst.",
      "Erholung ist kein Stillstand, sondern neue Kraft.",
      "Mach heute Platz für einen kleinen Moment, der nur dir gehört.",
      "Du musst nichts beweisen, um stolz auf dich zu sein.",
      "Jeder Tag bietet eine kleine Chance, gut für dich zu sorgen.",
      "Atme. Du darfst alles in deinem Tempo angehen.",
      "Fortschritt darf leise sein.",
      "Heute darfst du wählen, was sich für dich richtig anfühlt.",
      "Du bist schon genug – auch an Tagen, an denen wenig gelingt.",
      "Mit jedem kleinen Schritt wächst dein Vertrauen in dich.",
      "Wohlbefinden entsteht nicht auf einmal, sondern Stück für Stück.",
      "Deine Bedürfnisse sind wichtig und verdienen Gehör.",
    ];
    setText("#daily-quote", quotes[Math.floor(now.getTime() / 86400000) % quotes.length]);
  }

  function render() {
    renderWater();
    renderSummary();
    renderSteps();
    renderRecipes();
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

  function setStepSensorStatus(message) {
    setText("#step-counter-status", message);
  }

  function saveStepCount() {
    if (stepCountDirty === 0) return;
    state.settings.stepsByDate[todayISO()] = currentStepCount();
    saveState();
    stepCountDirty = 0;
    lastSensorSaveAt = Date.now();
  }

  function handleDeviceMotion(event) {
    if (!stepCounterActive || document.visibilityState !== "visible") return;
    const acceleration = event.acceleration;
    const gravityAcceleration = event.accelerationIncludingGravity;
    let magnitude = null;
    if (acceleration && [acceleration.x, acceleration.y, acceleration.z].every(Number.isFinite)) {
      magnitude = Math.hypot(acceleration.x, acceleration.y, acceleration.z);
    } else if (gravityAcceleration && [gravityAcceleration.x, gravityAcceleration.y, gravityAcceleration.z].every(Number.isFinite)) {
      magnitude = Math.abs(Math.hypot(gravityAcceleration.x, gravityAcceleration.y, gravityAcceleration.z) - 9.81);
    }
    if (magnitude === null) return;

    const threshold = 1.25;
    const now = Date.now();
    if (magnitude < threshold * 0.55) aboveStepThreshold = false;
    if (magnitude < threshold || aboveStepThreshold || now - lastStepAt < 300) return;

    aboveStepThreshold = true;
    lastStepAt = now;
    state.settings.stepsByDate[todayISO()] = Math.min(200000, currentStepCount() + 1);
    stepCountDirty += 1;
    renderSteps();
    if (stepCountDirty >= 5 || now - lastSensorSaveAt >= 5000) saveStepCount();
  }

  function stopStepCounter({ paused = false } = {}) {
    if (!stepCounterActive) return;
    stepCounterActive = false;
    window.removeEventListener("devicemotion", handleDeviceMotion);
    saveStepCount();
    $("#start-step-counter").disabled = false;
    $("#stop-step-counter").disabled = true;
    setStepSensorStatus(paused
      ? "Pausiert, weil die Seite nicht mehr aktiv ist. Starte den Zähler erneut, wenn du weitermachen möchtest."
      : "Schrittzähler gestoppt. Deine bisherigen Schritte für heute bleiben gespeichert.");
  }

  async function startStepCounter() {
    if (!window.isSecureContext) {
      setStepSensorStatus("Der Bewegungssensor funktioniert aus Sicherheitsgründen nur über eine sichere HTTPS-Verbindung.");
      return;
    }
    if (!("DeviceMotionEvent" in window)) {
      setStepSensorStatus("Dieses Gerät oder dieser Browser stellt keinen Bewegungssensor bereit. Der automatische Schrittzähler ist hier leider nicht verfügbar.");
      return;
    }
    try {
      if (typeof window.DeviceMotionEvent.requestPermission === "function") {
        const permission = await window.DeviceMotionEvent.requestPermission();
        if (permission !== "granted") {
          setStepSensorStatus("Der Zugriff auf den Bewegungssensor wurde nicht erlaubt. Du kannst die Berechtigung in den Einstellungen deines Browsers ändern.");
          return;
        }
      }
      aboveStepThreshold = false;
      lastStepAt = Date.now() - 400;
      lastSensorSaveAt = Date.now();
      stepCounterActive = true;
      window.addEventListener("devicemotion", handleDeviceMotion);
      $("#start-step-counter").disabled = true;
      $("#stop-step-counter").disabled = false;
      setStepSensorStatus("Der Schrittzähler läuft. Lass diese Seite geöffnet und trage dein Gerät beim Gehen bei dir.");
    } catch (error) {
      stepCounterActive = false;
      setStepSensorStatus("Der Bewegungssensor konnte nicht gestartet werden. Prüfe die Berechtigung und versuche es erneut.");
    }
  }

  function setup() {
    state = loadState();
    renderDate();
    loadRecipePreferences();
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
    $("#step-goal-form").addEventListener("submit", (event) => {
      event.preventDefault();
      if (!event.currentTarget.reportValidity()) return;
      state.settings.stepGoal = Number($("#step-goal").value);
      saveState();
      renderSteps();
    });
    $("#recipe-preferences-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      state.settings.recipePreferences = {
        allergies: [...form.querySelectorAll('input[name="allergies"]:checked')].map((input) => input.value),
        otherAllergies: splitFoodList($("#other-allergies").value),
        dislikes: splitFoodList($("#food-dislikes").value),
        likes: splitFoodList($("#food-likes").value),
      };
      saveState();
      renderRecipes();
      const saveButton = form.querySelector('button[type="submit"]');
      saveButton.textContent = "Vorlieben gespeichert";
      window.setTimeout(() => { saveButton.textContent = "Vorlieben speichern"; }, 1800);
    });
    $("#start-step-counter").addEventListener("click", startStepCounter);
    $("#stop-step-counter").addEventListener("click", () => stopStepCounter());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") stopStepCounter({ paused: true });
    });
    window.addEventListener("pagehide", saveStepCount);

    for (const [inputId, outputId] of [["stress", "stress-output"], ["symptom-severity", "severity-output"]]) {
      $(`#${inputId}`).addEventListener("input", (event) => setText(`#${outputId}`, event.currentTarget.value));
    }

    document.addEventListener("click", (event) => {
      const recipeAction = event.target.closest("[data-recipe-action]");
      if (recipeAction) {
        const { recipeId, recipeAction: action } = recipeAction.dataset;
        const feedback = state.settings.recipeFeedback[recipeId] || {};
        if (action === "rate") feedback.rating = Number(recipeAction.dataset.rating);
        if (action === "like") feedback.liked = feedback.liked === true ? false : true;
        if (action === "tried") feedback.tried = !feedback.tried;
        state.settings.recipeFeedback[recipeId] = feedback;
        saveState();
        renderRecipes();
        return;
      }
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
      stopStepCounter();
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
