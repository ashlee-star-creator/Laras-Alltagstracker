"use strict";

(() => {
  const STORAGE_KEY = "laras-alltagstracker";
  const PROFILE_NAME_KEY = "mindfulme-profile-name";
  const GUEST_STORAGE_KEY = "mindfulme-guest";
  const categories = [
    "water", "sleep", "mood", "symptoms", "habits", "medications",
    "appointments", "goals", "meals", "exercise", "plans",
  ];
  const initialState = () => ({
    settings: {
      waterGoal: 2000,
      stepGoal: 7000,
      stepsByDate: {},
      recipePreferences: { diet: "Alle", allergies: [], otherAllergies: [], dislikes: [], likes: [] },
      recipeFeedback: {},
      pet: null,
    },
    logs: Object.fromEntries(categories.map((category) => [category, []])),
  });
  let state = initialState();
  let profile = null;
  let storageAvailable = true;
  let stepCounterActive = false;
  let stepCountDirty = 0;
  let lastStepAt = 0;
  let aboveStepThreshold = false;
  let lastSensorSaveAt = 0;
  let selectedMeal = "Alle";
  let weekOffset = 0;

  const $ = (selector, root = document) => root.querySelector(selector);
  const iconPaths = {
    home: "M3 11 12 3l9 8M5 10v10h14V10M10 20v-6h4v6",
    clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2",
    heart: "M20.5 8.5c0 3.5-3.5 6.3-8.5 10.5C7 14.8 3.5 12 3.5 8.5a4.5 4.5 0 0 1 8-2.8 4.5 4.5 0 0 1 9 2.8Z",
    clipboard: "M9 4H5v17h14V4h-4M9 3h6v3H9zM8 11h8M8 15h8",
    apple: "M12 8c-2-2-7-2-8 2-1 4 1 9 4 10 2 1 3-1 4-1s2 2 4 1c3-1 5-6 4-10-1-4-6-4-8-2Zm0 0c0-3 2-5 5-5 0 3-2 5-5 5Z",
    activity: "M4 10v4m3-6v8m10-8v8m3-6v4M7 12h10M2 10v4m20-4v4",
    steps: "M7 3c1.7 0 3 2.2 3 4s-.7 3-2.2 3S5 8.8 5 7s.7-4 2-4Zm10 5c1.7 0 3 2.2 3 4s-.7 3-2.2 3-2.8-1.2-2.8-3 .7-4 2-4ZM6 12c-1 1-1 3 0 4h3c1-1 1-3 0-4Zm10 5c-1 1-1 3 0 4h3c1-1 1-3 0-4Z",
    chart: "M4 20V12h4v8M10 20V5h4v15M16 20V9h4v11",
    forum: "M4 5h16v11H9l-5 4V5ZM8 10h.01M12 10h.01M16 10h.01",
    pencil: "m4 20 4-.8L20 7l-3-3L5 16l-1 4ZM14.5 6.5l3 3",
    water: "M12 3S5.5 10.5 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10.5 12 3 12 3Z",
    moon: "M19 15A8 8 0 0 1 9 5a8.5 8.5 0 1 0 10 10Z",
    symptoms: "M12 3v18M3 12h18M5.5 5.5l13 13m0-13-13 13",
    medicine: "M9 4h6v5h5v6h-5v5H9v-5H4V9h5z",
    goal: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 3v4m-2-2h4",
    sun: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19",
    snack: "M5 10a7 7 0 0 0 14 0ZM4 10h16M8 6c1-1 1-2 1-3m3 3c1-1 1-2 1-3m3 3c1-1 1-2 1-3",
    check: "m4 12 5 5L20 6",
    star: "m12 3 2.8 5.7L21 9.6l-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z",
    plus: "M12 5v14M5 12h14",
    arrow: "M5 12h14m-5-5 5 5-5 5",
    scale: "M4 8h16l-2 12H6L4 8Zm8-4v4m-3 4 3 3 3-3",
    upload: "M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4",
    download: "M12 4v12m-4-4 4 4 4-4M4 17v3h16v-3",
    lock: "M6 10h12v10H6zM8 10V7a4 4 0 0 1 8 0v3m-4 4v2",
  };
  function setIcon(element, name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.classList.add("line-icon");
    path.setAttribute("d", iconPaths[name]);
    svg.append(path);
    element.replaceChildren(svg);
  }
  function setupIcons() {
    const navIcons = { start: "home", routine: "clock", tagebuch: "heart", planung: "clipboard", ernaehrung: "apple", bewegung: "activity", plaene: "clipboard", fortschritt: "chart", forum: "forum", autoren: "pencil" };
    document.querySelectorAll(".nav-link[data-view]").forEach((button) => setIcon(button.querySelector("span"), navIcons[button.dataset.view]));
    const glyphs = { "◉": "water", "☾": "moon", "♡": "heart", "✧": "goal", "✳": "symptoms", "◷": "clock", "＋": "medicine", "▤": "clipboard", "↗": "activity", "↟": "steps", "✓": "check", "✿": "apple", "☀": "sun", "◇": "snack", "↑": "upload" };
    document.querySelectorAll(".module-icon, .summary-icon, .nutrition-choice > span").forEach((element) => {
      const heading = element.closest(".module-card")?.querySelector("h2")?.textContent;
      const name = heading === "BMI-Rechner" ? "scale" : glyphs[element.textContent.trim()];
      if (name) setIcon(element, name);
    });
    document.querySelectorAll(".round-action").forEach((button) => setIcon(button, button.textContent.trim() === "＋" ? "plus" : "arrow"));
    document.querySelectorAll(".hero-link span, .subtle-link span").forEach((element) => setIcon(element, "arrow"));
    document.querySelectorAll(".welcome-row .button span, .add-goal-link span").forEach((element) => setIcon(element, "plus"));
    setIcon($(".privacy-note > span"), "lock");
    setIcon($("#export-data span"), "download");
    setIcon($(".wave"), "sun");
    setIcon($("#forum-title span"), "heart");
    setIcon($(".page-footer span:first-child span"), "heart");
  }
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
      const saved = (profile === "guest" ? sessionStorage : localStorage)
        .getItem(profile === "guest" ? GUEST_STORAGE_KEY : STORAGE_KEY);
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
          diet: ["Vegan", "Vegetarisch"].includes(savedPreferences.diet) ? savedPreferences.diet : "Alle",
        };
      }
      if (parsed.settings?.recipeFeedback && typeof parsed.settings.recipeFeedback === "object" && !Array.isArray(parsed.settings.recipeFeedback)) {
        fresh.settings.recipeFeedback = parsed.settings.recipeFeedback;
      }
      const savedPet = parsed.settings?.pet;
      if (savedPet && ["Katze", "Hund", "Fuchs", "Hase"].includes(savedPet.type)
        && typeof savedPet.name === "string" && savedPet.name.trim()) {
        fresh.settings.pet = { type: savedPet.type, name: savedPet.name.trim().slice(0, 30) };
      }
      for (const category of categories) {
        if (Array.isArray(parsed.logs[category])) fresh.logs[category] = parsed.logs[category];
      }
      return fresh;
    } catch {
      storageAvailable = false;
      showStorageNotice("Gespeicherte Daten konnten nicht gelesen werden. Neue Einträge bleiben nur bis zum Schließen dieser Seite verfügbar.");
      return initialState();
    }
  }

  function saveState() {
    if (!storageAvailable) return;
    try {
      (profile === "guest" ? sessionStorage : localStorage)
        .setItem(profile === "guest" ? GUEST_STORAGE_KEY : STORAGE_KEY, JSON.stringify(state));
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
    water: { label: "Wasser", icon: "water" },
    sleep: { label: "Schlaf", icon: "moon" },
    mood: { label: "Stimmung", icon: "heart" },
    symptoms: { label: "Symptom", icon: "symptoms" },
    habits: { label: "Alltagsgewohnheiten", icon: "clock" },
    medications: { label: "Medikament", icon: "medicine" },
    appointments: { label: "Arzttermin", icon: "clipboard" },
    goals: { label: "Gesundheitsziel", icon: "goal" },
    meals: { label: "Mahlzeit", icon: "apple" },
    exercise: { label: "Bewegung", icon: "activity" },
    plans: { label: "Plan", icon: "clipboard" },
  };

  const recipes = [
     { id: "linsen-quinoa", name: "Linsen-Quinoa-Bowl", diet: "Vegan", description: "Mit frischem Spinat, Tomaten und Zitronen-Kräuter-Dressing.", ingredients: ["120 g rote Linsen", "120 g Quinoa", "200 g Kirschtomaten", "60 g Babyspinat", "1 Zitrone", "2 EL Olivenöl", "300 ml Gemüsebrühe"], instructions: ["Quinoa abspülen und nach Packungsangabe garen. Linsen in Gemüsebrühe 10–12 Minuten weich kochen und abgießen.", "Tomaten halbieren und Spinat waschen. Zitrone auspressen und den Saft mit Olivenöl verrühren.", "Quinoa, Linsen, Tomaten und Spinat auf zwei Schalen verteilen und mit dem Dressing beträufeln."], allergens: [], time: "25 Min.", colors: ["#8b654b", "#7d9d65", "#dc7658"], tags: ["Linsen", "Quinoa", "Tomaten", "Spinat", "Zitrone"] },
     { id: "vollkorn-couscous", name: "Vollkorn-Couscous mit Gemüse", diet: "Vegan", description: "Mit Kichererbsen, gebratener Paprika und frischer Minze.", ingredients: ["150 g Vollkorn-Couscous", "1 Dose Kichererbsen (240 g Abtropfgewicht)", "1 Zucchini", "1 rote Paprika", "1 Zitrone", "1 EL Olivenöl", "1 Handvoll Minze"], instructions: ["Couscous in eine Schüssel geben, mit 180 ml kochendem Wasser übergießen und zugedeckt 5 Minuten quellen lassen.", "Zucchini und Paprika würfeln. In Olivenöl 8–10 Minuten anbraten, Kichererbsen abspülen und kurz mit erwärmen.", "Couscous mit einer Gabel auflockern. Gemüse, Zitronensaft und gehackte Minze untermischen."], allergens: ["Gluten"], time: "25 Min.", colors: ["#d5a74e", "#6f925e", "#d66c4e"], tags: ["Couscous", "Kichererbsen", "Zucchini", "Paprika", "Zitrone"] },
     { id: "ofenkartoffel-quark", name: "Ofenkartoffel mit Kräuterquark", diet: "Vegetarisch", description: "Mit Schnittlauchquark und knackigem Gurkensalat.", ingredients: ["2 große Kartoffeln (ca. 500 g)", "250 g Magerquark", "2 EL Milch", "½ Gurke", "1 Bund Schnittlauch", "1 EL Olivenöl", "1 EL Zitronensaft"], instructions: ["Backofen auf 200 °C Ober-/Unterhitze vorheizen. Kartoffeln waschen, mehrfach einstechen und 45–55 Minuten backen.", "Quark mit Milch cremig rühren. Schnittlauch in Röllchen schneiden und unterheben.", "Gurke in Scheiben schneiden und mit Olivenöl und Zitronensaft mischen. Kartoffeln aufschneiden und mit Kräuterquark servieren."], allergens: ["Milch"], time: "55 Min.", colors: ["#c89452", "#8da368", "#f0e2c7"], tags: ["Kartoffeln", "Quark", "Gurke", "Kräuter"] },
     { id: "kichererbsen-curry", name: "Mildes Kichererbsen-Curry", diet: "Vegan", description: "Cremiges Kokos-Curry mit Spinat und Vollkornreis.", ingredients: ["1 Dose Kichererbsen (240 g Abtropfgewicht)", "200 ml Kokosmilch", "1 Dose gehackte Tomaten (400 g)", "100 g Babyspinat", "150 g Vollkornreis", "1 TL geriebener Ingwer", "1 TL mildes Currypulver"], instructions: ["Reis nach Packungsangabe garen. Kichererbsen abspülen und abtropfen lassen.", "Ingwer und Currypulver in einem Topf kurz erwärmen. Tomaten, Kokosmilch und Kichererbsen dazugeben und 15 Minuten köcheln lassen.", "Spinat unterrühren und zusammenfallen lassen. Curry abschmecken und mit Reis servieren."], allergens: [], time: "30 Min.", colors: ["#d99b48", "#719060", "#c65f43"], tags: ["Kichererbsen", "Kokos", "Tomaten", "Spinat", "Reis"] },
     { id: "lachs-gemuese", name: "Lachs mit Ofengemüse", diet: "Fisch", description: "Mit Süßkartoffel, Brokkoli und frischer Zitrone.", ingredients: ["2 Lachsfilets (je ca. 125 g)", "1 Süßkartoffel (ca. 350 g)", "1 kleiner Brokkoli", "1 Zitrone", "2 EL Olivenöl", "1 TL getrockneter Thymian"], instructions: ["Backofen auf 200 °C Ober-/Unterhitze vorheizen. Süßkartoffel würfeln und Brokkoli in Röschen teilen.", "Gemüse mit 1 EL Olivenöl mischen und 15 Minuten auf einem Blech backen.", "Lachs mit restlichem Öl, Zitronensaft und Thymian würzen. Zum Gemüse legen und weitere 12–15 Minuten garen, bis der Fisch durch ist."], allergens: ["Fisch"], time: "35 Min.", colors: ["#e28158", "#78a06b", "#dbb66a"], tags: ["Lachs", "Süßkartoffel", "Brokkoli", "Zitrone"] },
     { id: "gemuese-feta", name: "Buntes Ofengemüse mit Feta", diet: "Vegetarisch", description: "Saisonales Gemüse mit würzigem Feta und Thymian.", ingredients: ["1 Zucchini", "1 rote Paprika", "200 g Kirschtomaten", "150 g Feta", "2 EL Olivenöl", "1 TL Thymian", "1 kleine rote Zwiebel"], instructions: ["Backofen auf 200 °C Ober-/Unterhitze vorheizen. Zucchini und Paprika in Stücke, Zwiebel in Spalten schneiden.", "Gemüse und Tomaten mit Olivenöl und Thymian mischen. Auf einem Blech 20 Minuten backen.", "Feta darüberbröseln und weitere 8–10 Minuten backen. Dazu passt Brot oder Couscous."], allergens: ["Milch"], time: "35 Min.", colors: ["#71976a", "#db6d4e", "#e4c274"], tags: ["Zucchini", "Paprika", "Tomaten", "Feta"] },
     { id: "tofu-gemuese", name: "Tofu-Gemüse-Pfanne", diet: "Vegan", description: "Knuspriger Tofu mit Brokkoli, Karotten und Vollkornreis.", ingredients: ["200 g Naturtofu", "1 kleiner Brokkoli", "2 Karotten", "150 g Vollkornreis", "1 EL Sesam", "1 EL Sojasauce", "1 EL Rapsöl"], instructions: ["Reis nach Packungsangabe garen. Tofu trocken tupfen und in Würfel schneiden.", "Öl in einer Pfanne erhitzen und Tofu rundherum goldbraun braten. Karotten in Scheiben und Brokkoli in kleine Röschen teilen.", "Gemüse 6–8 Minuten mitbraten. Sojasauce und Sesam unterrühren und mit Reis servieren."], allergens: ["Soja", "Sesam"], time: "25 Min.", colors: ["#d59b57", "#7b9b66", "#dfb56b"], tags: ["Tofu", "Brokkoli", "Karotten", "Reis", "Sesam"] },
     { id: "bohnen-tomaten-suppe", name: "Weiße-Bohnen-Tomatensuppe", diet: "Vegan", description: "Herzhaft mit Karotten, Basilikum und knusprigem Brot.", ingredients: ["1 Dose weiße Bohnen (240 g Abtropfgewicht)", "1 Dose gehackte Tomaten (400 g)", "2 Karotten", "1 Zwiebel", "500 ml Gemüsebrühe", "1 EL Olivenöl", "½ Bund Basilikum"], instructions: ["Zwiebel würfeln und Karotten in Scheiben schneiden. Beides in Olivenöl 5 Minuten anschwitzen.", "Tomaten, Gemüsebrühe und abgespülte Bohnen hinzufügen. 15 Minuten köcheln lassen.", "Mit Salz und Pfeffer abschmecken. Basilikumblätter darübergeben und mit Brot servieren."], allergens: [], time: "30 Min.", colors: ["#c95f48", "#dcaa68", "#779361"], tags: ["Bohnen", "Tomaten", "Karotten", "Basilikum"] },
     { id: "buchweizen-pfannkuchen", name: "Buchweizen-Pfannkuchen", diet: "Vegetarisch", description: "Herzhaft gefüllt mit Spinat und frischen Tomaten.", ingredients: ["100 g Buchweizenmehl", "2 Eier", "200 ml Milch", "100 ml Wasser", "100 g Babyspinat", "150 g Tomaten", "1 TL Öl"], instructions: ["Buchweizenmehl, Eier, Milch und Wasser zu einem glatten Teig verrühren und 10 Minuten ruhen lassen.", "Tomaten würfeln. Spinat in einer Pfanne kurz zusammenfallen lassen und die Tomaten untermischen.", "Öl portionsweise erhitzen und aus dem Teig zwei Pfannkuchen backen. Mit der Spinat-Tomaten-Mischung füllen."], allergens: ["Ei", "Milch"], time: "25 Min.", colors: ["#d2a35e", "#779365", "#d66c4d"], tags: ["Buchweizen", "Ei", "Spinat", "Tomaten"] },
     { id: "joghurt-obst", name: "Joghurt mit Obst und Nüssen", diet: "Vegetarisch", description: "Ein schnelles Frühstück mit Beeren, Apfel und Leinsamen.", ingredients: ["300 g Naturjoghurt", "150 g Beeren", "1 Apfel", "20 g Walnüsse", "1 EL Leinsamen", "1 TL Honig (optional)"], instructions: ["Apfel waschen, entkernen und in kleine Würfel schneiden. Beeren vorsichtig waschen.", "Joghurt auf zwei Schalen verteilen und Apfel sowie Beeren daraufgeben.", "Walnüsse grob hacken und mit Leinsamen und nach Wunsch Honig darüberstreuen."], allergens: ["Milch", "Nüsse"], time: "10 Min.", colors: ["#eee1c8", "#cf6681", "#83a365"], tags: ["Joghurt", "Beeren", "Apfel", "Nüsse"] },
     { id: "hafer-apfel", name: "Warmes Apfel-Haferporridge", diet: "Vegan", description: "Porridge mit Apfel, Zimt und Haselnüssen.", ingredients: ["60 g Haferflocken", "250 ml Hafermilch", "1 Apfel", "1 TL Zimt", "20 g Haselnüsse"], instructions: ["Haferflocken und Hafermilch in einem Topf aufkochen.", "Apfel würfeln und mit Zimt 5 Minuten unter regelmäßigem Rühren köcheln lassen.", "Mit gehackten Haselnüssen servieren."], allergens: ["Nüsse"], time: "10 Min.", colors: ["#d3a85d", "#8b6d50", "#b96c55"], tags: ["Hafer", "Apfel", "Zimt", "Nüsse"] },
     { id: "avocado-toast", name: "Avocado-Toast mit Kirschtomaten", diet: "Vegan", description: "Knuspriges Vollkornbrot mit cremiger Avocado.", ingredients: ["2 Scheiben Vollkornbrot", "1 Avocado", "100 g Kirschtomaten", "1 TL Zitronensaft", "Pfeffer"], instructions: ["Brot goldbraun rösten.", "Avocado zerdrücken, mit Zitronensaft und Pfeffer würzen.", "Avocado auf das Brot geben und Tomaten darauf verteilen."], allergens: ["Gluten"], time: "10 Min.", colors: ["#91a85d", "#dca85a", "#d96b51"], tags: ["Avocado", "Tomaten", "Brot"] },
     { id: "overnight-oats", name: "Overnight Oats mit Beeren", diet: "Vegan", description: "Haferfrühstück mit Beeren und Samen über Nacht.", ingredients: ["60 g Haferflocken", "200 ml Pflanzendrink", "1 EL Chiasamen", "150 g Beeren", "1 TL Ahornsirup"], instructions: ["Haferflocken, Pflanzendrink und Chiasamen mischen.", "Über Nacht abgedeckt im Kühlschrank quellen lassen.", "Mit Beeren und Ahornsirup toppen."], allergens: [], time: "5 Min. + Nacht", colors: ["#cbd0a0", "#c66f85", "#80a36b"], tags: ["Hafer", "Beeren", "Chia"] },
     { id: "tofu-ruehreier", name: "Tofu-Rührstück mit Tomaten", diet: "Vegan", description: "Würziges Tofu-Frühstück mit Kräutern.", ingredients: ["200 g Tofu", "2 Tomaten", "1 Lauchzwiebel", "1 EL Rapsöl", "Kurkuma", "Pfeffer"], instructions: ["Tofu zerbröseln. Tomaten würfeln und Lauchzwiebel schneiden.", "Tofu in Öl mit Kurkuma 5 Minuten anbraten.", "Tomaten und Lauchzwiebel 3 Minuten mitbraten und würzen."], allergens: ["Soja"], time: "15 Min.", colors: ["#e2b066", "#d96d55", "#7e9b63"], tags: ["Tofu", "Tomaten", "Lauch"] },
     { id: "quinoa-salat", name: "Quinoa-Salat mit Gurke", diet: "Vegan", description: "Frischer Salat mit Kräutern und Zitrone.", ingredients: ["150 g Quinoa", "1 Gurke", "200 g Kirschtomaten", "½ Bund Petersilie", "1 Zitrone", "2 EL Olivenöl"], instructions: ["Quinoa nach Packungsangabe garen und abkühlen lassen.", "Gurke, Tomaten und Petersilie klein schneiden.", "Alles mit Zitrone und Olivenöl mischen."], allergens: [], time: "20 Min.", colors: ["#81a96b", "#dbb368", "#d86c55"], tags: ["Quinoa", "Gurke", "Tomaten"] },
     { id: "wrap-hummus", name: "Hummus-Wrap mit Gemüse", diet: "Vegan", description: "Schneller Wrap mit Hummus und knackigem Gemüse.", ingredients: ["2 Vollkornwraps", "120 g Hummus", "1 Karotte", "½ Gurke", "1 rote Paprika", "Rucola"], instructions: ["Gemüse in dünne Streifen schneiden.", "Wraps mit Hummus bestreichen.", "Gemüse und Rucola aufrollen und halbieren."], allergens: ["Gluten", "Sesam"], time: "15 Min.", colors: ["#d59a52", "#789e63", "#d66a50"], tags: ["Hummus", "Wrap", "Gemüse"] },
     { id: "kartoffel-linsen", name: "Kartoffel-Linsen-Pfanne", diet: "Vegan", description: "Deftige Pfanne mit Linsen und Paprika.", ingredients: ["400 g festkochende Kartoffeln", "1 Dose Linsen", "1 Paprika", "1 Zwiebel", "1 EL Rapsöl", "Petersilie"], instructions: ["Kartoffeln würfeln und in Öl 12 Minuten braten.", "Zwiebel und Paprika dazugeben und 5 Minuten mitbraten.", "Abgespülte Linsen untermischen und mit Petersilie servieren."], allergens: [], time: "25 Min.", colors: ["#c69a54", "#d96550", "#7c9b60"], tags: ["Kartoffeln", "Linsen", "Paprika"] },
     { id: "nudeln-spinat", name: "Vollkornnudeln mit Spinat", diet: "Vegan", description: "Einfaches Gericht mit Knoblauch und Spinat.", ingredients: ["200 g Vollkornnudeln", "150 g Spinat", "2 Knoblauchzehen", "2 EL Olivenöl", "1 TL Zitronensaft"], instructions: ["Nudeln nach Packungsangabe kochen.", "Knoblauch in Öl anbraten, Spinat zusammenfallen lassen.", "Nudeln unterheben und mit Zitronensaft würzen."], allergens: ["Gluten"], time: "20 Min.", colors: ["#c6a45c", "#668d5f", "#e1c685"], tags: ["Nudeln", "Spinat", "Knoblauch"] },
     { id: "pommes-salat", name: "Ofenkartoffeln mit Kräutersalat", diet: "Vegan", description: "Knusprige Kartoffeln mit frischem Salat.", ingredients: ["600 g Kartoffeln", "200 g gemischter Salat", "2 Tomaten", "2 EL Olivenöl", "1 EL Apfelessig", "Kräuter"], instructions: ["Kartoffeln in Spalten schneiden und mit Öl mischen.", "Bei 220 °C 25–30 Minuten knusprig backen.", "Salat und Tomaten mischen, dressing und Kartoffeln dazugeben."], allergens: [], time: "35 Min.", colors: ["#c69a56", "#759862", "#d46c55"], tags: ["Kartoffeln", "Salat", "Tomaten"] },
     { id: "rote-bete-hummus", name: "Rote-Bete-Hummus-Bowl", diet: "Vegan", description: "Hummus-Bowl mit Rote Bete und Gemüse.", ingredients: ["200 g gekochte Rote Bete", "150 g Hummus", "150 g Blumenkohl", "100 g Gurke", "1 TL Sesam"], instructions: ["Rote Bete würfeln und Blumenkohl garen.", "Hummus in eine Bowl geben.", "Rote Bete, Blumenkohl, Gurke und Sesam anrichten."], allergens: ["Sesam"], time: "20 Min.", colors: ["#a64f70", "#9b6c50", "#7c9c66"], tags: ["Rote Bete", "Hummus", "Blumenkohl"] },
     { id: "paprika-ragout", name: "Paprika-Tofu-Ragout", diet: "Vegan", description: "Würziges Ragout mit Tofu und Paprika.", ingredients: ["200 g Tofu", "2 Paprika", "1 Dose Tomaten", "1 Zwiebel", "1 EL Rapsöl", "Paprikapulver"], instructions: ["Zwiebel und Paprika würfeln. Tofu würfeln.", "Alles in Öl 8 Minuten anbraten.", "Tomaten und Gewürze dazugeben und 15 Minuten köcheln."], allergens: ["Soja"], time: "30 Min.", colors: ["#d65f4c", "#e0a55c", "#768f61"], tags: ["Tofu", "Paprika", "Tomaten"] },
     { id: "brokkoli-nudeln", name: "Brokkoli-Nudelpfanne", diet: "Vegan", description: "Nudeln mit Brokkoli und Zitronenöl.", ingredients: ["200 g Vollkornnudeln", "1 Brokkoli", "2 EL Olivenöl", "1 Zitrone", "1 Knoblauchzehe"], instructions: ["Nudeln kochen und Brokkoli die letzten 5 Minuten mitgaren.", "Knoblauch in Öl anbraten.", "Nudeln und Brokkoli unterheben und mit Zitronensaft würzen."], allergens: ["Gluten"], time: "20 Min.", colors: ["#668e61", "#ccb063", "#e6d299"], tags: ["Brokkoli", "Nudeln", "Zitrone"] },
     { id: "sueszkartoffel-bowl", name: "Süßkartoffel-Bowl", diet: "Vegan", description: "Mit Kichererbsen, Tahini und Granatapfel.", ingredients: ["1 Süßkartoffel", "1 Dose Kichererbsen", "80 g Spinat", "1 EL Tahini", "1 EL Zitronensaft", "Granatapfelkerne"], instructions: ["Süßkartoffel würfeln und bei 200 °C 25 Minuten backen.", "Kichererbsen abspülen und kurz erhitzen.", "Alles mit Spinat, Tahini und Granatapfel anrichten."], allergens: ["Sesam"], time: "30 Min.", colors: ["#d68555", "#8aa064", "#bd5b70"], tags: ["Süßkartoffel", "Kichererbsen", "Tahini"] },
     { id: "reis-gemuese", name: "Gemüse-Reispfanne", diet: "Vegan", description: "Bunte Pfanne mit Erbsen und Mais.", ingredients: ["150 g Naturreis", "150 g Brokkoli", "100 g Erbsen", "100 g Mais", "1 Karotte", "2 EL Sojasauce"], instructions: ["Reis garen. Gemüse klein schneiden.", "Gemüse in einer Pfanne 8–10 Minuten braten.", "Reis und Sojasauce unterheben."], allergens: ["Soja"], time: "25 Min.", colors: ["#78945f", "#d9ad60", "#dc7350"], tags: ["Reis", "Brokkoli", "Erbsen", "Mais"] },
     { id: "linsensuppe", name: "Rote-Linsen-Suppe", diet: "Vegan", description: "Wärmende Suppe mit Kokosmilch.", ingredients: ["150 g rote Linsen", "1 Karotte", "1 Dose Tomaten", "400 ml Kokosmilch", "600 ml Gemüsebrühe", "1 TL Currypulver"], instructions: ["Karotte würfeln und mit Currypulver anschwitzen.", "Linsen, Tomaten und Brühe zugeben.", "20 Minuten köcheln lassen, Kokosmilch einrühren."], allergens: [], time: "30 Min.", colors: ["#c56a4f", "#d4a255", "#819d61"], tags: ["Linsen", "Tomaten", "Kokos"] },
     { id: "bohnen-bowl", name: "Mexikanische Bohnen-Bowl", diet: "Vegan", description: "Mit Reis, Mais, Bohnen und Avocado.", ingredients: ["150 g Naturreis", "1 Dose schwarze Bohnen", "100 g Mais", "1 Avocado", "150 g Tomaten", "Limette"], instructions: ["Reis garen und Bohnen abspülen.", "Tomaten würfeln und Avocado schneiden.", "Alles in einer Bowl anrichten und mit Limettensaft würzen."], allergens: [], time: "25 Min.", colors: ["#635848", "#d78c4e", "#82a05e"], tags: ["Bohnen", "Reis", "Mais", "Avocado"] },
     { id: "spaghetti-tomate", name: "Spaghetti mit Tomaten-Basilikum", diet: "Vegan", description: "Klassische schnelle Tomatensauce.", ingredients: ["200 g Vollkornspaghetti", "400 g Tomaten", "1 Knoblauchzehe", "1 Bund Basilikum", "2 EL Olivenöl"], instructions: ["Spaghetti nach Packungsangabe kochen.", "Tomaten würfeln und mit Knoblauch in Öl erhitzen.", "Nudeln mit Tomaten und Basilikum mischen."], allergens: ["Gluten"], time: "20 Min.", colors: ["#d06c4b", "#7f9c62", "#dcb667"], tags: ["Nudeln", "Tomaten", "Basilikum"] },
     { id: "chinakohl-pfanne", name: "Chinakohl-Pilz-Pfanne", diet: "Vegan", description: "Asiatisch angehauchte Pfanne mit Reis.", ingredients: ["300 g Chinakohl", "200 g Pilze", "150 g Naturreis", "1 Knoblauchzehe", "1 EL Sojasauce", "1 EL Sesamöl"], instructions: ["Reis garen. Chinakohl und Pilze schneiden.", "Pilze scharf anbraten, Knoblauch und Kohl dazugeben.", "Mit Sojasauce und Sesamöl würzen und mit Reis servieren."], allergens: ["Soja", "Sesam"], time: "25 Min.", colors: ["#86a067", "#bea16a", "#d0d4a1"], tags: ["Chinakohl", "Pilze", "Reis"] },
     { id: "butternuss-suppe", name: "Butternuss-Kürbis-Suppe", diet: "Vegan", description: "Cremige Kürbissuppe mit Ingwer.", ingredients: ["600 g Butternusskürbis", "1 Kartoffel", "500 ml Gemüsebrühe", "100 ml Kokosmilch", "1 TL Ingwer"], instructions: ["Kürbis und Kartoffel würfeln.", "Alles in Brühe 20 Minuten weich kochen.", "Mit Kokosmilch pürieren und Ingwer unterheben."], allergens: [], time: "30 Min.", colors: ["#d59a54", "#d6bd75", "#7e9a66"], tags: ["Kürbis", "Kartoffel", "Ingwer"] },
     { id: "rote-linsen-kokos", name: "Rote-Linsen-Kokos-Curry", diet: "Vegan", description: "Schnelles, mildes Curry mit Reis.", ingredients: ["150 g rote Linsen", "200 ml Kokosmilch", "1 Dose Tomaten", "150 g Brokkoli", "150 g Vollkornreis"], instructions: ["Reis garen. Linsen abspülen.", "Linsen, Tomaten und Kokosmilch 15 Minuten köcheln.", "Brokkoli die letzten 5 Minuten mitgaren und mit Reis servieren."], allergens: [], time: "30 Min.", colors: ["#d99c52", "#c86b4d", "#75915e"], tags: ["Linsen", "Kokos", "Brokkoli"] },
     { id: "pilz-ragout", name: "Pilz-Ragout mit Vollkornbrot", diet: "Vegetarisch", description: "Würzige Pilze in leichter Sahnesauce.", ingredients: ["300 g Pilze", "1 Zwiebel", "150 ml Sahne", "1 EL Vollkornmehl", "Vollkornbrot", "Petersilie"], instructions: ["Pilze putzen und Zwiebel würfeln.", "Pilze und Zwiebel in einer Pfanne anbraten.", "Mehl und Sahne einrühren und mit Brot servieren."], allergens: ["Gluten", "Milch"], time: "25 Min.", colors: ["#9b7b5d", "#d9b27a", "#71865d"], tags: ["Pilze", "Sahne", "Brot"] },
     { id: "spinat-linsen", name: "Spinat-Linsen-Topf", diet: "Vegan", description: "Herzhafter Topf mit Tomaten und Spinat.", ingredients: ["1 Dose braune Linsen", "200 g Spinat", "1 Dose Tomaten", "1 Zwiebel", "1 TL Kreuzkümmel"], instructions: ["Zwiebel würfeln und in Öl anschwitzen.", "Tomaten, Linsen und Kreuzkümmel zugeben.", "10 Minuten köcheln, Spinat einrühren."], allergens: [], time: "20 Min.", colors: ["#789260", "#c96a52", "#d6b36c"], tags: ["Linsen", "Spinat", "Tomaten"] },
     { id: "thunfisch-bowl", name: "Thunfisch-Bowl mit Reis", diet: "Fisch", description: "Eiweißreiche Bowl mit Gurke und Mais.", ingredients: ["1 Dose Thunfisch", "150 g Naturreis", "1 Gurke", "100 g Mais", "1 Tomate", "1 EL Joghurt"], instructions: ["Reis garen und abkühlen lassen.", "Gurken, Mais und Tomate schneiden.", "Alles mit Thunfisch und Joghurt mischen."], allergens: ["Fisch", "Milch"], time: "20 Min.", colors: ["#839b78", "#ddad63", "#d6d0ad"], tags: ["Thunfisch", "Reis", "Gurke"] },
     { id: "gemuese-lasagne", name: "Gemüselasagne mit Spinat", diet: "Vegetarisch", description: "Ofengericht mit Tomaten, Spinat und Käse.", ingredients: ["8 Lasagneplatten", "200 g Spinat", "400 g Tomaten", "150 g Ricotta", "100 g geriebener Käse"], instructions: ["Tomaten und Spinat mischen.", "Platten, Spinat und Ricotta in eine Form schichten.", "Mit Käse bestreuen und bei 180 °C 35 Minuten backen."], allergens: ["Gluten", "Milch"], time: "45 Min.", colors: ["#c75f49", "#779563", "#dcb56c"], tags: ["Lasagne", "Spinat", "Käse"] },
     { id: "eier-salat", name: "Eier-Gurkensalat", diet: "Vegetarisch", description: "Schneller proteinreicher Salat mit Dill.", ingredients: ["3 Eier", "1 Gurke", "150 g Joghurt", "1 EL Zitronensaft", "Dill", "Pfeffer"], instructions: ["Eier 10 Minuten hart kochen und abkühlen.", "Gurke schneiden und Eier vierteln.", "Joghurt, Zitrone, Dill und Pfeffer mischen und alles unterheben."], allergens: ["Ei", "Milch"], time: "20 Min.", colors: ["#e1c779", "#80a16d", "#eee1bc"], tags: ["Ei", "Gurke", "Joghurt"] },
     { id: "blattspinat-feta", name: "Blattspinat mit Feta", diet: "Vegetarisch", description: "Warmer Spinat mit Feta und Kichererbsen.", ingredients: ["300 g Blattspinat", "150 g Feta", "1 Dose Kichererbsen", "1 Knoblauchzehe", "1 EL Olivenöl"], instructions: ["Knoblauch in Öl anbraten.", "Spinat zusammenfallen lassen und Kichererbsen zugeben.", "Feta darüberbröseln und kurz erwärmen."], allergens: ["Milch"], time: "15 Min.", colors: ["#668e62", "#e1c2a0", "#d56d55"], tags: ["Spinat", "Feta", "Kichererbsen"] },
     { id: "pfannkuchen-erdbeere", name: "Haferpfannkuchen mit Erdbeeren", diet: "Vegetarisch", description: "Süße Pfannkuchen mit Joghurt und Früchten.", ingredients: ["100 g Haferflocken", "2 Eier", "150 ml Milch", "200 g Erdbeeren", "100 g Joghurt"], instructions: ["Haferflocken, Eier und Milch pürieren und 10 Minuten ruhen lassen.", "Pfannkuchen in einer beschichteten Pfanne goldbraun backen.", "Mit Erdbeeren und Joghurt servieren."], allergens: ["Ei", "Milch"], time: "25 Min.", colors: ["#d7b66a", "#d96f76", "#eee1c0"], tags: ["Hafer", "Erdbeeren", "Joghurt"] },
     { id: "reis-haehnchen", name: "Hähnchen-Gemüsepfanne", diet: "Fleisch", description: "Mit Reis, Brokkoli und Paprika.", ingredients: ["250 g Hähnchenbrust", "150 g Naturreis", "1 Brokkoli", "1 Paprika", "1 EL Rapsöl", "Sojasauce"], instructions: ["Reis garen. Hähnchen klein schneiden.", "Hähnchen in Öl rundherum garen.", "Gemüse zugeben, braten und mit Sojasauce würzen. Mit Reis servieren."], allergens: ["Soja"], time: "30 Min.", colors: ["#d2a05a", "#779363", "#d86650"], tags: ["Hähnchen", "Brokkoli", "Paprika"] },
     { id: "hackpfanne", name: "Hackfleisch-Gemüsepfanne", diet: "Fleisch", description: "Deftige Pfanne mit Zucchini und Paprika.", ingredients: ["250 g Rinderhack", "1 Zucchini", "1 Paprika", "1 Dose Tomaten", "1 Zwiebel", "Paprikapulver"], instructions: ["Zwiebel und Gemüse würfeln.", "Hack in einer Pfanne krümelig anbraten.", "Gemüse und Tomaten zugeben und 15 Minuten köcheln."], allergens: [], time: "30 Min.", colors: ["#9d6b55", "#d66c50", "#7e9863"], tags: ["Hackfleisch", "Zucchini", "Paprika"] },
     { id: "haehnchen-curry", name: "Mildes Hähnchen-Curry", diet: "Fleisch", description: "Curry mit Kokosmilch und Gemüse.", ingredients: ["250 g Hähnchenbrust", "200 ml Kokosmilch", "1 Paprika", "1 Zucchini", "150 g Vollkornreis", "1 TL Curry"], instructions: ["Hähnchen würfeln und in einer Pfanne garen.", "Paprika und Zucchini dazugeben und 5 Minuten braten.", "Kokosmilch und Curry einrühren und 10 Minuten köcheln. Mit Reis servieren."], allergens: [], time: "30 Min.", colors: ["#d49a55", "#d06c50", "#779460"], tags: ["Hähnchen", "Kokos", "Paprika"] },
     { id: "puten-gemuese", name: "Putenstreifen mit Gemüse", diet: "Fleisch", description: "Leichte Pfanne mit Reis und Brokkoli.", ingredients: ["250 g Putenbrust", "150 g Naturreis", "1 Brokkoli", "1 Karotte", "1 EL Rapsöl"], instructions: ["Reis garen. Putenfleisch in Streifen schneiden.", "Fleisch in Öl 6 Minuten braten.", "Gemüse zugeben und weitere 8 Minuten garen. Mit Reis servieren."], allergens: [], time: "25 Min.", colors: ["#d1aa69", "#6f9363", "#d0b26f"], tags: ["Pute", "Brokkoli", "Karotte"] },
     { id: "huhn-ofengemuese", name: "Hähnchen mit Ofengemüse", diet: "Fleisch", description: "Saftiges Hähnchen auf buntem Gemüseblech.", ingredients: ["250 g Hähnchenbrust", "1 Süßkartoffel", "1 Zucchini", "1 Paprika", "2 EL Olivenöl", "Thymian"], instructions: ["Backofen auf 200 °C vorheizen.", "Gemüse würfeln, mit Öl mischen und 15 Minuten backen.", "Hähnchen würzen, zum Gemüse geben und 15–20 Minuten garen."], allergens: [], time: "40 Min.", colors: ["#d09a54", "#75945f", "#cc6550"], tags: ["Hähnchen", "Süßkartoffel", "Zucchini"] },
     { id: "fischreis", name: "Seelachs mit Reis und Erbsen", diet: "Fisch", description: "Gedünsteter Fisch mit Erbsen und Zitronenreis.", ingredients: ["250 g Seelachs", "150 g Naturreis", "150 g Erbsen", "1 Zitrone", "1 EL Olivenöl"], instructions: ["Reis garen und Erbsen die letzten Minuten mitkochen.", "Fisch mit Öl und Zitronensaft würzen.", "Fisch in einer beschichteten Pfanne 4–6 Minuten pro Seite garen."], allergens: ["Fisch"], time: "25 Min.", colors: ["#d3ae70", "#7ea169", "#e5dca7"], tags: ["Fisch", "Reis", "Erbsen"] },
     { id: "rosenkohl-linsen", name: "Rosenkohl-Linsen-Salat", diet: "Vegan", description: "Herbstlicher Salat mit Walnuss-Dressing.", ingredients: ["300 g Rosenkohl", "1 Dose Linsen", "1 Apfel", "1 EL Walnussöl", "1 EL Apfelessig"], instructions: ["Rosenkohl halbieren und 12 Minuten garen.", "Linsen abspülen und Apfel würfeln.", "Alles mit Walnussöl und Essig mischen."], allergens: ["Nüsse"], time: "20 Min.", colors: ["#719361", "#d1aa67", "#a85f55"], tags: ["Rosenkohl", "Linsen", "Apfel"] },
     { id: "champignon-toast", name: "Champignon-Toast mit Kräutern", diet: "Vegetarisch", description: "Warmes Toast mit Pilzen und Frischkäse.", ingredients: ["4 Scheiben Vollkorntoast", "200 g Champignons", "150 g Frischkäse", "1 Bund Kräuter", "Pfeffer"], instructions: ["Champignons in Scheiben schneiden und 8 Minuten anbraten.", "Toast rösten und mit Frischkäse bestreichen.", "Pilze und Kräuter darauf verteilen."], allergens: ["Gluten", "Milch"], time: "15 Min.", colors: ["#a17d61", "#d0b37b", "#78915f"], tags: ["Pilze", "Toast", "Frischkäse"] },
     { id: "mango-reis", name: "Mango-Reis-Dessert", diet: "Vegan", description: "Süßer Naturreis mit Mango und Kokosmilch.", ingredients: ["120 g Rundkornreis", "300 ml Kokosmilch", "1 Mango", "1 EL Ahornsirup", "Zimt"], instructions: ["Reis in Kokosmilch 25 Minuten weich kochen.", "Mango würfeln.", "Reis mit Ahornsirup, Mango und Zimt servieren."], allergens: [], time: "30 Min.", colors: ["#dca75c", "#e0b04f", "#78a36a"], tags: ["Reis", "Mango", "Kokos"] },
     { id: "lachs-quinoa", name: "Lachs-Quinoa-Salat", diet: "Fisch", description: "Salat mit Lachs, Gurke und Zitrone.", ingredients: ["150 g Lachs", "120 g Quinoa", "1 Gurke", "100 g Rucola", "1 Zitrone"], instructions: ["Quinoa garen und abkühlen lassen.", "Lachs in einer Pfanne 8–10 Minuten garen.", "Quinoa, Gurke und Rucola mischen, Lachs darauflegen."], allergens: ["Fisch"], time: "25 Min.", colors: ["#dc805c", "#7a9a64", "#d4ba70"], tags: ["Lachs", "Quinoa", "Gurke"] },
     { id: "zucchini-feta", name: "Zucchini-Feta-Nudelpfanne", diet: "Vegetarisch", description: "Würzige Pfanne mit frischem Basilikum.", ingredients: ["200 g Vollkornnudeln", "2 Zucchini", "150 g Feta", "100 g Tomaten", "Basilikum"], instructions: ["Nudeln kochen. Zucchini würfeln und Tomaten schneiden.", "Zucchini in einer Pfanne 8 Minuten braten.", "Nudeln, Tomaten, Feta und Basilikum unterheben."], allergens: ["Gluten", "Milch"], time: "25 Min.", colors: ["#789b62", "#d16a51", "#dcc079"], tags: ["Zucchini", "Feta", "Nudeln"] },
     { id: "kichererbsen-pita", name: "Kichererbsen-Pita mit Salat", diet: "Vegan", description: "Gefüllte Pita mit Hummus und Gemüse.", ingredients: ["2 Vollkornpitas", "1 Dose Kichererbsen", "100 g Hummus", "1 Gurke", "2 Tomaten", "Salatblätter"], instructions: ["Kichererbsen abspülen und leicht zerdrücken.", "Pitas mit Hummus bestreichen.", "Kichererbsen, Gurke, Tomaten und Salat einfüllen."], allergens: ["Gluten", "Sesam"], time: "15 Min.", colors: ["#c99a57", "#7d9a64", "#d16953"], tags: ["Kichererbsen", "Pita", "Hummus"] },
     { id: "koestlicher-eintopf", name: "Gemüse-Eintopf mit weißen Bohnen", diet: "Vegan", description: "Sättigender Eintopf mit viel Gemüse.", ingredients: ["1 Dose weiße Bohnen", "2 Karotten", "2 Kartoffeln", "1 Lauch", "700 ml Gemüsebrühe"], instructions: ["Gemüse klein schneiden.", "Alle Zutaten in Brühe aufkochen.", "25 Minuten köcheln lassen und würzen."], allergens: [], time: "35 Min.", colors: ["#d09a55", "#78965f", "#d0c79a"], tags: ["Bohnen", "Kartoffeln", "Karotten"] },
  ];

  function recipeIllustration(colors) {
    const [first, second, third] = colors;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 300"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#f3eee4"/><stop offset="1" stop-color="#e4ecdf"/></linearGradient><radialGradient id="plate"><stop stop-color="#fff"/><stop offset="1" stop-color="#e9e9df"/></radialGradient><filter id="shadow" x="-.2" y="-.2" width="1.4" height="1.5"><feDropShadow dx="0" dy="7" stdDeviation="9" flood-color="#52624f" flood-opacity=".18"/></filter></defs><rect width="640" height="300" fill="url(#bg)"/><circle cx="320" cy="150" r="118" fill="#d8cbb7" opacity=".34"/><circle cx="320" cy="143" r="112" fill="url(#plate)" filter="url(#shadow)"/><circle cx="320" cy="143" r="88" fill="#f8f6ef"/><path d="M259 103c16-16 36-13 42 2 6 14-13 31-31 31-18 0-25-18-11-33Z" fill="${first}"/><path d="M328 91c15-12 34-3 32 12-1 16-22 24-37 18-14-6-10-21 5-30Z" fill="${second}"/><path d="M371 133c14-10 33-3 32 12-2 17-22 23-37 16-14-7-10-19 5-28Z" fill="${third}"/><path d="M282 169c13-13 32-7 32 8 0 16-20 27-35 22-16-5-11-18 3-30Z" fill="${third}"/><path d="M335 183c13-13 32-8 35 7 3 16-16 28-32 25-16-3-17-18-3-32Z" fill="${first}"/><circle cx="306" cy="139" r="8" fill="${third}"/><circle cx="354" cy="117" r="7" fill="${first}"/><circle cx="292" cy="194" r="6" fill="${second}"/><path d="M104 79c15-13 28-9 31 2-9 11-21 16-34 12 0-5 1-10 3-14Zm416 112c13-12 25-10 31 0-8 11-19 17-33 14 0-5 0-10 2-14Z" fill="${second}" opacity=".72"/><circle cx="156" cy="213" r="6" fill="${third}" opacity=".7"/><circle cx="485" cy="75" r="5" fill="${first}" opacity=".65"/></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  const snacks = [
    { id: "snack-apple-butter", name: "Apfel mit Mandelmus", craving: ["süss", "schnell"], description: "Knackig-süß und mit pflanzlichem Eiweiß.", ingredients: ["1 Apfel", "1 EL Mandelmus", "1 Prise Zimt"], instructions: ["Apfel entkernen und in Scheiben schneiden.", "Mandelmus leicht erwärmen.", "Apfelscheiben mit Mandelmus und Zimt genießen."], time: "5 Min.", colors: ["#d66d55", "#b78a61", "#91a765"], tags: ["Apfel", "Mandeln", "Zimt"] },
    { id: "snack-yogurt-berries", name: "Joghurt-Beeren-Becher", craving: ["süss", "schnell"], description: "Eine schnelle Kombination aus Protein und Früchten.", ingredients: ["200 g Naturjoghurt", "150 g Beeren", "1 EL Leinsamen"], instructions: ["Joghurt in eine Schale geben.", "Beeren waschen und dazugeben.", "Mit Leinsamen bestreuen."], time: "5 Min.", colors: ["#ede2cb", "#c76980", "#82a367"], tags: ["Joghurt", "Beeren", "Leinsamen"] },
    { id: "snack-dark-chocolate", name: "Dunkle Schokolade mit Beeren", craving: ["schoko", "süss"], description: "Eine kleine Portion mit intensiver Süße.", ingredients: ["20 g dunkle Schokolade", "100 g Beeren"], instructions: ["Schokolade in kleine Stücke brechen.", "Beeren waschen.", "Schokolade und Beeren zusammen als kleine Portion servieren."], time: "2 Min.", colors: ["#694a3c", "#bd6577", "#dbaf63"], tags: ["Schokolade", "Beeren"] },
    { id: "snack-banana-cacao", name: "Banane mit Kakao", craving: ["schoko", "süss", "schnell"], description: "Natur süß mit einem Hauch Kakao.", ingredients: ["1 Banane", "1 TL ungesüßtes Kakaopulver"], instructions: ["Banane schälen.", "Mit Kakao bestäuben.", "Direkt genießen oder in Scheiben teilen."], time: "2 Min.", colors: ["#daba62", "#76513e", "#93a567"], tags: ["Banane", "Kakao"] },
    { id: "snack-avocado", name: "Avocado-Hälften mit Limette", craving: ["salzig", "schnell"], description: "Cremiger Snack mit frischer Säure.", ingredients: ["½ Avocado", "Limettensaft", "Pfeffer"], instructions: ["Avocado halbieren und entkernen.", "Mit Limettensaft beträufeln.", "Mit Pfeffer würzen und aus der Haut essen."], time: "3 Min.", colors: ["#91a85c", "#dcb66a", "#69a279"], tags: ["Avocado", "Limette"] },
    { id: "snack-hummus", name: "Gemüsesticks mit Hummus", craving: ["salzig", "knusprig"], description: "Knackiges Gemüse als sättigende Alternative.", ingredients: ["1 Karotte", "½ Gurke", "2 EL Hummus"], instructions: ["Karotte und Gurke in Sticks schneiden.", "Hummus in eine kleine Schale geben.", "Gemüsesticks in Hummus tunken."], time: "5 Min.", colors: ["#d69a57", "#789963", "#ddd0a5"], tags: ["Gemüse", "Hummus"] },
    { id: "snack-popcorn", name: "Würziges Popcorn", craving: ["salzig", "knusprig"], description: "Knuspriger Snack ohne große Menge Fett.", ingredients: ["40 g Mais-Popcornkerne", "1 TL Rapsöl", "Paprikapulver"], instructions: ["Kerne in einem Topf mit Deckel erhitzen.", "Wenn das Poppen aufhört, vom Herd nehmen.", "Mit Öl und Paprika mischen."], time: "8 Min.", colors: ["#dfbe73", "#c46a4f", "#84975f"], tags: ["Popcorn", "Mais"] },
    { id: "snack-kichererbsen", name: "Knusprige geröstete Kichererbsen", craving: ["knusprig", "salzig"], description: "Geröstet als herzhafte Alternative zu Chips.", ingredients: ["1 Dose Kichererbsen", "1 TL Öl", "Paprika", "Pfeffer"], instructions: ["Kichererbsen abspülen und trockentupfen.", "Mit Öl und Gewürzen mischen.", "Bei 200 °C 25 Minuten knusprig rösten."], time: "30 Min.", colors: ["#c89a54", "#c86650", "#7c9561"], tags: ["Kichererbsen", "Paprika"] },
    { id: "snack-skyr", name: "Skyr mit Beeren und Hafer", craving: ["süss", "schnell"], description: "Leichte proteinreiche Snack-Bowl.", ingredients: ["200 g Skyr", "100 g Beeren", "1 EL Haferflocken"], instructions: ["Skyr in eine Schale geben.", "Beeren darüber verteilen.", "Mit Haferflocken bestreuen."], time: "3 Min.", colors: ["#ede4ce", "#c86c82", "#819d64"], tags: ["Skyr", "Beeren", "Hafer"] },
    { id: "snack-oat-bites", name: "Hafer-Bananen-Bällchen", craving: ["süss", "knusprig"], description: "Kleine, gebackene Haferbällchen.", ingredients: ["1 Banane", "60 g Haferflocken", "1 TL Kakaopulver"], instructions: ["Banane zerdrücken und mit Haferflocken mischen.", "Kakao einrühren und kleine Bällchen formen.", "Bei 180 °C 12 Minuten backen."], time: "20 Min.", colors: ["#d1ac60", "#79513e", "#91a264"], tags: ["Hafer", "Banane", "Kakao"] },
    { id: "snack-quark", name: "Quark mit Apfel und Zimt", craving: ["süss", "schnell"], description: "Leichter Snack mit viel Protein.", ingredients: ["200 g Magerquark", "1 Apfel", "Zimt"], instructions: ["Apfel klein würfeln.", "Quark in eine Schale geben.", "Apfel und Zimt darübergeben."], time: "5 Min.", colors: ["#eee2c5", "#d17258", "#83a064"], tags: ["Quark", "Apfel", "Zimt"] },
    { id: "snack-egg", name: "Hartgekochtes Ei mit Gurke", craving: ["salzig", "schnell"], description: "Ein einfacher, sättigender Protein-Snack.", ingredients: ["1 Ei", "½ Gurke", "Pfeffer"], instructions: ["Ei 10 Minuten hart kochen.", "Ei und Gurke schneiden.", "Mit Pfeffer würzen und essen."], time: "12 Min.", colors: ["#e0c574", "#80a168", "#eee0bd"], tags: ["Ei", "Gurke"] },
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
      milch: ["quark", "feta", "joghurt", "butter", "sahne", "käse"],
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
    return recipe.allergens.some((allergen) => normalizeFood(allergen) === key)
      || matches.some((term) => recipeContains(recipe, term));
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

  function recipeMealTypes(recipe) {
    const breakfastIds = new Set([
      "hafer-apfel", "avocado-toast", "overnight-oats", "tofu-ruehreier",
      "buchweizen-pfannkuchen", "joghurt-obst", "bananen-hafer", "pfannkuchen-erdbeere",
      "eier-salat", "skyr-beeren", "champignon-toast",
    ]);
    if (breakfastIds.has(recipe.id)) return ["Frühstück"];

    const lunchIds = new Set([
      "linsen-quinoa", "vollkorn-couscous", "quinoa-salat", "wrap-hummus",
      "pommes-salat", "rote-bete-hummus", "bohnen-bowl", "spinat-linsen",
      "blattspinat-feta", "thunfisch-bowl", "lachs-quinoa", "zucchini-feta",
      "kichererbsen-pita", "kartoffel-gurken", "rosenkohl-linsen",
    ]);
    if (lunchIds.has(recipe.id)) return ["Mittagessen"];
    return ["Abendessen"];
  }

  function getRecipeCandidates(meal) {
    const preferences = state.settings.recipePreferences;
    const allergies = [...preferences.allergies, ...preferences.otherAllergies];
    const candidates = recipes.filter((recipe) =>
      !allergies.some((allergy) => recipeIsAllergen(recipe, allergy))
      && !preferences.dislikes.some((dislike) => recipeContains(recipe, dislike))
      && (meal === "Alle" || recipeMealTypes(recipe).includes(meal))
      && (preferences.diet === "Alle"
        || (preferences.diet === "Vegan" && recipe.diet === "Vegan")
        || (preferences.diet === "Vegetarisch" && ["Vegan", "Vegetarisch"].includes(recipe.diet))));
    candidates.sort((a, b) => recipeScore(b, preferences) - recipeScore(a, preferences));
    return candidates;
  }

  function renderRecipes() {
    const container = $("#recipe-suggestions");
    renderSavedRecipes();
    const candidates = getRecipeCandidates(selectedMeal);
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
      const image = document.createElement("img");
      image.className = "recipe-image";
      image.src = recipeIllustration(recipe.colors);
      image.alt = `Illustration: ${recipe.name}`;
      image.loading = "lazy";
      const top = document.createElement("div");
      top.className = "recipe-card-top";
      const icon = document.createElement("span");
      icon.className = "recipe-icon";
      icon.setAttribute("aria-hidden", "true");
      setIcon(icon, "apple");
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
      const instructionHeading = document.createElement("h4");
      instructionHeading.className = "recipe-instruction-heading";
      instructionHeading.textContent = "So geht’s";
      const instructions = document.createElement("ol");
      instructions.className = "recipe-instructions";
      for (const step of recipe.instructions) {
        const item = document.createElement("li");
        item.textContent = step;
        instructions.append(item);
      }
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
        setIcon(star, "star");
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
      const share = document.createElement("button");
      share.type = "button";
      share.className = "button button-secondary";
      share.dataset.shareRecipe = recipe.id;
      share.textContent = "Im Forum teilen";
      actions.append(like, tried, share);
      card.append(image, top, title, description, ingredients, instructionHeading, instructions, allergenInfo, ratingLabel, stars, actions);
      container.append(card);
    }
  }

  function renderSavedRecipes() {
    const container = $("#saved-recipes");
    const panel = $("#saved-recipes-panel");
    if (!container || !panel) return;
    const savedRecipes = recipes.filter((recipe) => {
      const feedback = state.settings.recipeFeedback[recipe.id] || {};
      return feedback.liked === true || feedback.tried === true;
    });
    panel.hidden = false;
    container.replaceChildren();
    if (!savedRecipes.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Noch nichts gemerkt. Markiere ein Rezept mit „Gefällt mir“ oder „Zum Probieren merken“, dann erscheint es hier.";
      container.append(empty);
      return;
    }
    for (const recipe of savedRecipes) {
      const feedback = state.settings.recipeFeedback[recipe.id] || {};
      const row = document.createElement("div");
      row.className = "saved-recipe-row";
      const info = document.createElement("div");
      info.className = "saved-recipe-info";
      const name = document.createElement("p");
      name.className = "saved-recipe-name";
      name.textContent = recipe.name;
      const status = document.createElement("p");
      status.className = "saved-recipe-status";
      status.textContent = [
        feedback.liked === true ? "Gefällt mir" : "",
        feedback.tried === true ? "Möchte ich ausprobieren" : "",
      ].filter(Boolean).join(" · ");
      info.append(name, status);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "saved-recipe-remove";
      remove.dataset.recipeAction = "remove-save";
      remove.dataset.recipeId = recipe.id;
      remove.setAttribute("aria-label", `${recipe.name} von der Merkliste entfernen`);
      remove.textContent = "Entfernen";
      row.append(info, remove);
      container.append(row);
    }
  }

  function renderSnacks() {
    const container = $("#snack-suggestions");
    if (!container) return;
    const craving = $("#snack-craving")?.value || "";
    const candidates = snacks.filter((snack) => !craving || snack.craving.includes(craving));
    container.replaceChildren();
    for (const snack of candidates) {
      const card = document.createElement("article");
      card.className = "recipe-card";
      const image = document.createElement("img");
      image.className = "recipe-image";
      image.src = recipeIllustration(snack.colors);
      image.alt = `Illustration: ${snack.name}`;
      image.loading = "lazy";
      const top = document.createElement("div");
      top.className = "recipe-card-top";
      const icon = document.createElement("span");
      icon.className = "recipe-icon";
      icon.setAttribute("aria-hidden", "true");
      setIcon(icon, "apple");
      const time = document.createElement("span");
      time.className = "recipe-time";
      time.textContent = snack.time;
      top.append(icon, time);
      const title = document.createElement("h3");
      title.textContent = snack.name;
      const description = document.createElement("p");
      description.className = "recipe-description";
      description.textContent = snack.description;
      const ingredients = document.createElement("p");
      ingredients.className = "recipe-ingredients";
      ingredients.textContent = `Zutaten: ${snack.ingredients.join(", ")}`;
      const instructionHeading = document.createElement("h4");
      instructionHeading.className = "recipe-instruction-heading";
      instructionHeading.textContent = "So geht’s";
      const instructions = document.createElement("ol");
      instructions.className = "recipe-instructions";
      for (const step of snack.instructions) {
        const item = document.createElement("li");
        item.textContent = step;
        instructions.append(item);
      }
      card.append(image, top, title, description, ingredients, instructionHeading, instructions);
      const share = document.createElement("button");
      share.type = "button";
      share.className = "button button-secondary";
      share.dataset.shareSnack = snack.id;
      share.textContent = "Im Forum teilen";
      card.append(share);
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
      case "plans": return entry.title;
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
      case "plans": return entry.kind === "upload" ? `Hochgeladen · ${entry.fileName}` : "Automatisch aus deinen Einträgen erstellt";
      default: return "";
    }
  }

  function createEntryRow(category, entry, { deletable = true } = {}) {
    const row = document.createElement("div");
    row.className = "entry-row";
    const icon = document.createElement("span");
    icon.className = "entry-symbol";
    icon.setAttribute("aria-hidden", "true");
    setIcon(icon, categoryMeta[category].icon);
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
    const share = document.createElement("button");
    share.type = "button";
    share.className = "button button-secondary";
    share.dataset.shareCategory = category;
    share.dataset.shareId = entry.id;
    share.textContent = "Teilen";
    share.setAttribute("aria-label", `${categoryMeta[category].label} im Forum teilen`);
    row.append(share);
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

  function renderPlans() {
    const container = $("#plan-entries");
    if (!container) return;
    container.replaceChildren();
    const plans = state.logs.plans;
    if (!plans.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Noch keine Pläne gespeichert. Lade eine Datei hoch oder erstelle einen Wochenvorschlag.";
      container.append(empty);
      return;
    }
    for (const plan of plans) {
      const row = createEntryRow("plans", plan);
      const content = row.querySelector(".entry-content");
      if (plan.kind === "generated" && typeof plan.content === "string") {
        const text = document.createElement("pre");
        text.className = "plan-content";
        text.textContent = plan.content;
        content.append(text);
      } else if (plan.kind === "upload" && typeof plan.fileData === "string") {
        if (typeof plan.fileText === "string") {
          const text = document.createElement("pre");
          text.className = "plan-content plan-file-text";
          text.textContent = plan.fileText;
          content.append(text);
        }
        const download = document.createElement("a");
        download.className = "plan-download";
        download.href = plan.fileData;
        download.download = plan.fileName;
        download.textContent = `Datei herunterladen: ${plan.fileName}`;
        content.append(download);
      }
      container.append(row);
    }
  }

  function generateWeeklyPlan() {
    const weekdays = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
    const mealTypes = ["Frühstück", "Mittagessen", "Abendessen"];
    const recentMeals = state.logs.meals.slice(0, 7);
    const recentActivities = state.logs.exercise.slice(0, 7);
    const activityNames = [...new Set(recentActivities.map((entry) => entry.name).filter(Boolean))];
    const averageMinutes = recentActivities.length
      ? Math.round(recentActivities.reduce((sum, entry) => sum + (Number(entry.minutes) || 0), 0) / recentActivities.length)
      : 20;
    const suggestedMinutes = Math.max(10, Math.min(30, averageMinutes));
    const lines = [
      `Dein Wochenvorschlag · erstellt am ${formatDate(new Date(), { day: "numeric", month: "long", year: "numeric" })}`,
      `Berücksichtigt: ${recentMeals.length} zuletzt gespeicherte Mahlzeiten und ${recentActivities.length} Bewegungseinträge.`,
      "Die Mahlzeiten orientieren sich an deinen Ernährungsfiltern. Vorschläge sind optional; plane Pausen und passe alles an dein Wohlbefinden an.",
      "",
    ];

    weekdays.forEach((day, dayIndex) => {
      lines.push(day);
      for (const mealType of mealTypes) {
        const candidates = getRecipeCandidates(mealType);
        const savedMealsForType = recentMeals.filter((entry) => entry.type === mealType && entry.name);
        const savedMeal = savedMealsForType.length ? savedMealsForType[dayIndex % savedMealsForType.length] : null;
        const matchingRecipe = savedMeal && candidates.find((recipe) => normalizeFood(recipe.name) === normalizeFood(savedMeal.name));
        const recipe = candidates.length ? candidates[(dayIndex * mealTypes.length + mealTypes.indexOf(mealType)) % candidates.length] : null;
        const idea = matchingRecipe
          ? `${matchingRecipe.name} (hast du schon eingetragen)`
          : recipe ? recipe.name : "Wähle eine Mahlzeit nach deinen Vorlieben";
        lines.push(`  ${mealType}: ${idea}`);
      }
      const movementDays = [0, 2, 5].includes(dayIndex);
      if (movementDays) {
        const activity = activityNames.length ? activityNames[dayIndex % activityNames.length] : "Spaziergang oder sanftes Dehnen";
        lines.push(`  Bewegung: ${activity} – etwa ${suggestedMinutes} Minuten, wenn es sich gut anfühlt`);
      } else {
        lines.push("  Erholung: Pause oder leichte Bewegung nach Lust und Energie");
      }
      lines.push("");
    });
    lines.push("Hinweis: Dieser automatisch erstellte Vorschlag ist keine medizinische oder ernährungstherapeutische Beratung. Bei gesundheitlichen Fragen oder Einschränkungen hole dir fachlichen Rat.");
    addEntry("plans", { title: `Wochenplan vom ${todayISO()}`, kind: "generated", content: lines.join("\n") });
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
      const share = document.createElement("button");
      share.type = "button";
      share.className = "button button-secondary";
      share.dataset.shareCategory = "goals";
      share.dataset.shareId = goal.id;
      share.textContent = "Teilen";
      share.setAttribute("aria-label", "Ziel im Forum teilen");
      row.append(share);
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
    document.querySelectorAll('#recipe-preferences-form input[name="diet"]').forEach((input) => {
      input.checked = input.value === preferences.diet;
    });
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

  function localDateISO(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function entryCreatedDate(entry) {
    const date = new Date(entry.createdAt);
    return Number.isNaN(date.getTime()) ? "" : localDateISO(date);
  }

  function trackedEntries() {
    return categories.filter((category) => category !== "plans")
      .flatMap((category) => state.logs[category].map((entry) => ({ category, entry })));
  }

  function renderProgress() {
    const entries = trackedEntries();
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + weekOffset * 7);
    const end = new Date(monday);
    end.setDate(end.getDate() + 6);
    const startISO = localDateISO(monday);
    const endISO = localDateISO(end);
    const week = entries.filter(({ category, entry }) => {
      const date = category === "appointments" ? entryCreatedDate(entry) : entry.date;
      return typeof date === "string" && date >= startISO && date <= endISO;
    });
    const days = new Set(week.map(({ category, entry }) => category === "appointments" ? entryCreatedDate(entry) : entry.date));
    const water = week.filter(({ category }) => category === "water").reduce((sum, { entry }) => sum + (Number(entry.amount) || 0), 0);
    const sleep = week.filter(({ category, entry }) => category === "sleep" && Number.isFinite(Number(entry.hours)) && entry.hours !== "");
    const sleepHours = sleep.reduce((sum, { entry }) => sum + Number(entry.hours), 0);
    const exercise = week.filter(({ category }) => category === "exercise").reduce((sum, { entry }) => sum + (Number(entry.minutes) || 0), 0);
    setText("#week-range", `${formatDate(monday, { day: "numeric", month: "long", year: "numeric" })} – ${formatDate(end, { day: "numeric", month: "long", year: "numeric" })}`);
    $("#week-next").disabled = weekOffset >= 0;
    setText("#week-entries", formatAmount(week.length));
    setText("#week-days", formatAmount(days.size));
    setText("#week-water", formatAmount(water));
    setText("#week-sleep", sleep.length ? (sleepHours / sleep.length).toLocaleString("de-DE", { maximumFractionDigits: 1 }) : "–");
    setText("#week-exercise", formatAmount(exercise));

    const activityDates = new Set(entries.map(({ entry }) => entryCreatedDate(entry)).filter(Boolean));
    const quests = [
      { category: "water", label: "Wasser notieren" },
      { category: "mood", label: "Stimmung festhalten" },
      { category: "exercise", label: "Bewegung festhalten" },
    ];
    const completedQuests = new Set(entries.filter(({ category, entry }) =>
      quests.some((quest) => quest.category === category) && entryCreatedDate(entry))
      .map(({ category, entry }) => `${entryCreatedDate(entry)}:${category}`));
    setText("#total-entries", formatAmount(entries.length));
    setText("#total-days", formatAmount(activityDates.size));
    setText("#total-quests", formatAmount(completedQuests.size));
    const xp = entries.length * 10 + completedQuests.size * 20;
    const level = Math.floor(xp / 100) + 1;
    setText("#reward-level", formatAmount(level));
    setText("#reward-xp", formatAmount(xp));
    setText("#reward-next", `${100 - xp % 100} XP bis zum nächsten Level`);
    $("#reward-progress").style.width = `${xp % 100}%`;
    const questList = $("#daily-quests");
    questList.replaceChildren();
    for (const quest of quests) {
      const done = completedQuests.has(`${todayISO()}:${quest.category}`);
      const row = document.createElement("div");
      row.className = `quest${done ? " done" : ""}`;
      row.textContent = `${done ? "✓" : "○"} ${quest.label} · ${done ? "erledigt" : "offen"}`;
      questList.append(row);
    }
    const badges = [
      { label: "Erster Schritt", detail: "1 Eintrag", earned: entries.length >= 1 },
      { label: "Dranbleiben", detail: "10 Einträge", earned: entries.length >= 10 },
      { label: "Dein Weg", detail: "50 Einträge", earned: entries.length >= 50 },
      { label: "Kleine Momente", detail: "3 Tage mit Einträgen", earned: activityDates.size >= 3 },
      { label: "Für dich da", detail: "7 Tage mit Einträgen", earned: activityDates.size >= 7 },
      { label: "Viele kleine Schritte", detail: "30 Tage mit Einträgen", earned: activityDates.size >= 30 },
    ];
    const badgeList = $("#reward-badges");
    badgeList.replaceChildren();
    for (const badge of badges) {
      const row = document.createElement("div");
      row.className = `badge${badge.earned ? " earned" : ""}`;
      row.textContent = `${badge.earned ? "✦" : "◇"} ${badge.label} · ${badge.detail}${badge.earned ? " – erreicht" : ""}`;
      badgeList.append(row);
    }
    const petStatus = $("#pet-status");
    petStatus.replaceChildren();
    if (!state.settings.pet) {
      petStatus.textContent = "Wähle ein Tier und gib ihm einen Namen.";
      return;
    }
    const icons = { Katze: "🐱", Hund: "🐶", Fuchs: "🦊", Hase: "🐰" };
    const icon = document.createElement("span");
    icon.className = "pet-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = icons[state.settings.pet.type];
    const info = document.createElement("span");
    const lastDate = [...activityDates].filter((date) => date <= todayISO()).sort().at(-1);
    if (lastDate) {
      const daysSince = Math.max(0, Math.round((Date.parse(`${todayISO()}T00:00:00Z`) - Date.parse(`${lastDate}T00:00:00Z`)) / 86400000));
      const care = Math.max(0, 100 - daysSince * 20);
      info.textContent = `${state.settings.pet.name} (${state.settings.pet.type}) · Pflegezustand: ${care} %. ${care === 100 ? "Heute gepflegt!" : "Ein neuer Eintrag pflegt deinen Begleiter wieder."}`;
    } else {
      info.textContent = `${state.settings.pet.name} (${state.settings.pet.type}) wartet auf deinen ersten Eintrag.`;
    }
    petStatus.append(icon, info);
  }

  function scheduleDailyRefresh() {
    const tomorrow = new Date();
    tomorrow.setHours(24, 0, 0, 0);
    window.setTimeout(() => {
      renderDate();
      renderProgress();
      scheduleDailyRefresh();
    }, tomorrow.getTime() - Date.now() + 50);
  }

  function render() {
    renderWater();
    renderSummary();
    renderSteps();
    renderProgress();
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
    renderPlans();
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
    if (name === "autoren") {
      $("#authors-pin-form").hidden = false;
      $("#authors-content").hidden = true;
      $("#authors-pin-error").hidden = true;
      $("#authors-pin").value = "";
    }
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
    const titles = { start: "Überblick", routine: "Meine Routine", tagebuch: "Tagebuch", planung: "Planung", ernaehrung: "Ernährung", bewegung: "Bewegung", fortschritt: "Mein Fortschritt", plaene: "Pläne", autoren: "Autoren", forum: "Forum" };
    setText("#page-name", titles[name] || titles.start);
    if (name === "fortschritt") renderProgress();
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
    setupIcons();
    renderDate();
    scheduleDailyRefresh();
    renderSnacks();
    $("#sleep-date").value = previousDayISO();
    $("#appointment-date").value = todayISO();

    try {
      $("#profile-name").value = localStorage.getItem(PROFILE_NAME_KEY) || "";
    } catch (error) {
      $("#profile-error").textContent = "Dein Name kann gerade nicht aus dem Browserspeicher gelesen werden.";
      $("#profile-error").hidden = false;
    }

    function openProfile(kind, name) {
      profile = kind;
      window.dispatchEvent(new CustomEvent("mindfulme-profile", { detail: kind }));
      storageAvailable = true;
      $("#storage-notice").hidden = true;
      $("#profile-screen").hidden = true;
      $("#app-shell").hidden = false;
      state = loadState();
      setText("#welcome-name", name);
      loadRecipePreferences();
      $("#pet-type").value = state.settings.pet?.type || "";
      $("#pet-name").value = state.settings.pet?.name || "";
      render();
      setView("start");
    }

    $("#profile-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const input = $("#profile-name");
      const name = input.value.trim();
      input.setCustomValidity(name ? "" : "Bitte gib deinen Namen ein.");
      if (!event.currentTarget.reportValidity()) return;
      try {
        localStorage.setItem(PROFILE_NAME_KEY, name);
      } catch (error) {
        $("#profile-error").textContent = "Dein Name kann nicht gespeichert werden. Bitte prüfe die Browsereinstellungen.";
        $("#profile-error").hidden = false;
        return;
      }
      openProfile("personal", name);
    });
    $("#profile-name").addEventListener("input", (event) => event.currentTarget.setCustomValidity(""));
    $("#guest-start").addEventListener("click", () => openProfile("guest", "Lara"));
    $("#authors-pin-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const input = $("#authors-pin");
      if (!event.currentTarget.reportValidity()) return;
      if (input.value !== "1312") {
        $("#authors-pin-error").hidden = false;
        input.select();
        return;
      }
      $("#authors-pin-form").hidden = true;
      $("#authors-pin-error").hidden = true;
      $("#authors-content").hidden = false;
    });
    $("#switch-profile").addEventListener("click", () => {
      stopStepCounter();
      if (profile === "guest") {
        try {
          sessionStorage.removeItem(GUEST_STORAGE_KEY);
        } catch (error) {
          showStorageNotice("Die Gastdaten konnten nicht gelöscht werden. Bitte lösche die Websitedaten in deinen Browsereinstellungen.");
          return;
        }
      }
      window.location.reload();
    });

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
    $("#plan-upload-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const fileInput = $("#plan-file");
      if (!form.reportValidity()) return;
      const file = fileInput.files[0];
      if (!file) return;
      const extension = file.name.split(".").pop().toLocaleLowerCase("en-US");
      if (!["pdf", "txt", "csv"].includes(extension)) {
        showStorageNotice("Bitte lade einen PDF-, TXT- oder CSV-Plan hoch.");
        return;
      }
      if (file.size === 0 || file.size > 1024 * 1024) {
        showStorageNotice("Die Datei darf nicht leer sein und höchstens 1 MB groß sein.");
        return;
      }
      const reader = new FileReader();
      reader.addEventListener("error", () => showStorageNotice("Die Datei konnte nicht gelesen werden. Bitte versuche es erneut."));
      reader.addEventListener("load", () => {
        if (typeof reader.result !== "string") {
          showStorageNotice("Die Datei konnte nicht gelesen werden. Bitte versuche es erneut.");
          return;
        }
        let fileText = "";
        if (extension === "txt" || extension === "csv") {
          try {
            const encoded = reader.result.split(",")[1];
            const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
            fileText = new TextDecoder().decode(bytes);
          } catch (error) {
            showStorageNotice("Der Textinhalt der Datei konnte nicht gelesen werden. Bitte prüfe die Datei und versuche es erneut.");
            return;
          }
        }
        addEntry("plans", {
          title: file.name,
          kind: "upload",
          fileName: file.name,
          fileType: file.type || (extension === "pdf" ? "application/pdf" : "text/plain"),
          fileData: reader.result,
          fileText,
        });
        form.reset();
      });
      reader.readAsDataURL(file);
    });
    $("#generate-week-plan").addEventListener("click", generateWeeklyPlan);

    $("#goal-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      addEntry("goals", { title: escapeText($("#goal-title").value), done: false });
      form.reset();
    });
    $("#week-previous").addEventListener("click", () => {
      weekOffset -= 1;
      renderProgress();
    });
    $("#week-next").addEventListener("click", () => {
      if (weekOffset < 0) weekOffset += 1;
      renderProgress();
    });
    $("#pet-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const name = $("#pet-name");
      name.setCustomValidity(name.value.trim() ? "" : "Bitte gib einen Namen ein.");
      if (!event.currentTarget.reportValidity()) return;
      state.settings.pet = { type: $("#pet-type").value, name: name.value.trim() };
      saveState();
      renderProgress();
    });
    $("#pet-name").addEventListener("input", (event) => event.currentTarget.setCustomValidity(""));
    $("#water-goal-form").addEventListener("submit", (event) => {
      event.preventDefault();
      if (!event.currentTarget.reportValidity()) return;
      state.settings.waterGoal = Number($("#water-goal").value);
      saveState();
      render();
    });
    $("#bmi-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const weight = Number($("#bmi-weight").value);
      const height = Number($("#bmi-height").value) / 100;
      const bmi = weight / (height * height);
      const category = bmi < 18.5 ? "unter dem Orientierungsbereich"
        : bmi < 25 ? "im Orientierungsbereich"
          : bmi < 30 ? "über dem Orientierungsbereich"
            : "deutlich über dem Orientierungsbereich";
      const result = $("#bmi-result");
      result.textContent = `Dein BMI: ${bmi.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} – ${category} für Erwachsene.`;
      result.hidden = false;
    });
    $("#bmi-form").addEventListener("input", () => {
      $("#bmi-result").hidden = true;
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
        diet: form.querySelector('input[name="diet"]:checked')?.value || "Alle",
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
    const setNutritionMode = (mode) => {
      document.querySelectorAll(".nutrition-choice").forEach((button) => {
        const active = button.dataset.nutrition === mode;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      });
      const recipeMode = mode !== "snacks";
      $("#recipe-preferences-panel").hidden = !recipeMode;
      $("#recipe-heading").hidden = !recipeMode;
      $("#recipe-suggestions").hidden = !recipeMode;
      $("#saved-recipes-panel").hidden = !recipeMode;
      $("#snack-heading").hidden = recipeMode;
      $("#snack-suggestions").hidden = recipeMode;
      if (recipeMode) {
        selectedMeal = mode;
        setText("#recipe-meal-title", mode);
        renderRecipes();
      } else {
        renderSnacks();
      }
    };
    document.querySelectorAll("[data-nutrition]").forEach((button) => {
      button.addEventListener("click", () => setNutritionMode(button.dataset.nutrition));
    });
    $("#snack-craving").addEventListener("change", renderSnacks);
    $("#start-step-counter").addEventListener("click", startStepCounter);
    $("#stop-step-counter").addEventListener("click", () => stopStepCounter());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") stopStepCounter({ paused: true });
      if (document.visibilityState === "visible") {
        renderDate();
        renderProgress();
      }
    });
    window.addEventListener("pagehide", saveStepCount);

    for (const [inputId, outputId] of [["stress", "stress-output"], ["symptom-severity", "severity-output"]]) {
      $(`#${inputId}`).addEventListener("input", (event) => setText(`#${outputId}`, event.currentTarget.value));
    }

    document.addEventListener("click", (event) => {
      const share = event.target.closest("[data-share-category], [data-share-recipe], [data-share-snack]");
      if (share) {
        let payload;
        if (share.dataset.shareCategory) {
          const category = share.dataset.shareCategory;
          const entry = state.logs[category]?.find((item) => item.id === share.dataset.shareId);
          if (!entry) return;
          const { id, createdAt, fileData, fileText, ...details } = entry;
          payload = { title: categoryMeta[category].label, details, fileData: fileData || null };
        } else {
          const item = share.dataset.shareRecipe
            ? recipes.find((recipe) => recipe.id === share.dataset.shareRecipe)
            : snacks.find((snack) => snack.id === share.dataset.shareSnack);
          if (!item) return;
          payload = { title: item.name, details: { Zutaten: item.ingredients, Anleitung: item.instructions }, fileData: null };
        }
        setView("forum");
        window.dispatchEvent(new CustomEvent("mindfulme-share", { detail: payload }));
        return;
      }
      const recipeAction = event.target.closest("[data-recipe-action]");
      if (recipeAction) {
        const { recipeId, recipeAction: action } = recipeAction.dataset;
        const feedback = state.settings.recipeFeedback[recipeId] || {};
        if (action === "rate") feedback.rating = Number(recipeAction.dataset.rating);
        if (action === "like") feedback.liked = feedback.liked === true ? false : true;
        if (action === "tried") feedback.tried = !feedback.tried;
        if (action === "remove-save") {
          feedback.liked = false;
          feedback.tried = false;
        }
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
      link.download = `mindfulme-${todayISO()}.json`;
      link.click();
      URL.revokeObjectURL(url);
    });
    $("#delete-data").addEventListener("click", () => {
      if (!window.confirm(profile === "guest"
        ? "Möchtest du alle Einträge und Ziele im Gastbereich löschen?"
        : "Möchtest du alle Einträge und Ziele in deinem persönlichen Profil auf diesem Gerät löschen?")) return;
      stopStepCounter();
      state = initialState();
      $("#pet-form").reset();
      $("#pet-name").setCustomValidity("");
      weekOffset = 0;
      try {
        (profile === "guest" ? sessionStorage : localStorage)
          .removeItem(profile === "guest" ? GUEST_STORAGE_KEY : STORAGE_KEY);
        storageAvailable = true;
        $("#storage-notice").hidden = true;
      } catch (error) {
        storageAvailable = false;
        showStorageNotice("Daten konnten nicht aus dem Browserspeicher gelöscht werden. Bitte lösche die Websitedaten in deinen Browsereinstellungen.");
      }
      render();
    });

  }

  setup();
})();
