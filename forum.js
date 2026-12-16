"use strict";

(() => {
  const projectUrl = "https://zilgapigrmgahklbhcbw.supabase.co";
  const publicKey = "sb_publishable_P9KTDiEDnNG_tRSUAOe_lw_ghH8ALWd";
  const $ = (selector) => document.querySelector(selector);
  let session = null;
  let admin = false;
  let channel = "allgemein";
  let share = null;
  let loading = false;
  let refreshPromise = null;

  function notice(message) {
    const element = $("#forum-status");
    element.textContent = message;
    element.hidden = !message;
  }

  async function request(path, { method = "GET", data, token = session?.access_token, headers = {} } = {}) {
    const response = await fetch(`${projectUrl}${path}`, {
      method,
      headers: {
        apikey: publicKey,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(data === undefined ? {} : { "Content-Type": "application/json" }),
        ...headers,
      },
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    });
    const text = await response.text();
    let result = null;
    if (text) {
      try {
        result = JSON.parse(text);
      } catch {
        throw new Error("Der Forum-Server hat eine ungültige Antwort gesendet.");
      }
    }
    if (!response.ok) throw new Error(result?.msg || result?.message || result?.error_description || `Serverfehler (${response.status})`);
    return result;
  }

  function setSession(value) {
    session = value;
    if (session) session.expires_at = Math.floor(Date.now() / 1000) + Number(session.expires_in || 3600);
  }

  async function ensureSession() {
    if (!session) throw new Error("Bitte melde dich zuerst im Forum an.");
    if (session.expires_at > Date.now() / 1000 + 60) return;
    if (!refreshPromise) {
      refreshPromise = request("/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        token: null,
        data: { refresh_token: session.refresh_token },
      }).then(setSession).finally(() => { refreshPromise = null; });
    }
    await refreshPromise;
  }

  async function api(path, options = {}) {
    await ensureSession();
    return request(path, options);
  }

  function updateShare() {
    $("#forum-share-preview").hidden = !share;
    $("#forum-share-consent").checked = false;
    $("#forum-share-text").textContent = share
      ? `${share.title}\n${JSON.stringify(share.details, null, 2)}${share.fileData ? "\nDie zugehörige Datei wird vollständig mitgeteilt." : ""}`
      : "";
  }

  function updateChannel() {
    document.querySelectorAll("[data-forum-channel]").forEach((button) => {
      const active = button.dataset.forumChannel === channel;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    const readOnly = channel === "admin" && !admin;
    $("#forum-post-form").hidden = readOnly;
    $("#forum-read-only").hidden = !readOnly;
  }

  function resetMember() {
    setSession(null);
    admin = false;
    $("#forum-member").hidden = true;
    $("#forum-auth").hidden = false;
    $("#forum-posts").replaceChildren();
    $("#forum-auth-form").reset();
  }

  async function openMember(auth) {
    setSession(auth);
    try {
      const user = session.user;
      const profiles = await api(`/rest/v1/forum_profiles?select=display_name&user_id=eq.${encodeURIComponent(user.id)}`);
      let name = profiles[0]?.display_name;
      if (!name) {
        name = ($("#forum-display-name").value || user.user_metadata?.display_name || "").trim();
        if (!name || name.length > 40) throw new Error("Bitte gib einen Anzeigenamen für dein Forum-Konto ein.");
        await api("/rest/v1/forum_profiles", { method: "POST", data: { user_id: user.id, display_name: name } });
      }
      admin = await api("/rest/v1/rpc/is_forum_admin", { method: "POST", data: {} });
      $("#forum-welcome").textContent = `Angemeldet als ${name}`;
      $("#forum-auth").hidden = true;
      $("#forum-member").hidden = false;
      $("#forum-password").value = "";
      notice("");
      updateChannel();
      await loadPosts();
    } catch (error) {
      resetMember();
      throw error;
    }
  }

  function button(label, action) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = "button button-secondary";
    element.textContent = label;
    element.addEventListener("click", () => action().catch((error) => notice(error.message)));
    return element;
  }

  function textElement(tag, value, className = "") {
    const element = document.createElement(tag);
    element.textContent = value;
    if (className) element.className = className;
    return element;
  }

  async function removeItem(table, id) {
    if (!window.confirm("Möchtest du diesen Inhalt wirklich löschen?")) return;
    await api(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
    await loadPosts();
  }

  async function showAttachment(id, container) {
    const items = await api(`/rest/v1/forum_posts?id=eq.${encodeURIComponent(id)}&select=attachment`);
    const attachment = items[0]?.attachment;
    if (!attachment || typeof attachment.title !== "string" || typeof attachment.details !== "object") {
      throw new Error("Der geteilte Inhalt ist nicht verfügbar oder ungültig.");
    }
    const section = document.createElement("div");
    section.className = "forum-attachment";
    section.append(textElement("strong", attachment.title));
    section.append(textElement("pre", JSON.stringify(attachment.details, null, 2), "plan-content"));
    if (attachment.fileData) {
      const match = /^data:[^,]*;base64,([A-Za-z0-9+/=]+)$/.exec(attachment.fileData);
      if (!match || match[1].length > 1400000) throw new Error("Die geteilte Datei ist ungültig oder zu groß.");
      const raw = atob(match[1]);
      const bytes = Uint8Array.from(raw, (character) => character.charCodeAt(0));
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
      link.download = String(attachment.details.fileName || "plan").replace(/[\\/]/g, "_");
      link.textContent = "Geteilte Datei herunterladen";
      link.addEventListener("click", () => window.setTimeout(() => URL.revokeObjectURL(link.href), 60000), { once: true });
      section.append(link);
    }
    container.replaceChildren(section);
  }

  function renderPosts(posts, comments) {
    const container = $("#forum-posts");
    container.replaceChildren();
    if (!posts.length) {
      container.append(textElement("p", "In diesem Kanal gibt es noch keine Beiträge.", "empty-state"));
      return;
    }
    for (const post of posts) {
      const card = document.createElement("article");
      card.className = "panel module-card forum-post";
      const author = post.profile?.display_name || "Forum-Mitglied";
      card.append(textElement("strong", author));
      card.append(textElement("small", ` · ${new Date(post.created_at).toLocaleString("de-DE")}`));
      card.append(textElement("p", post.body, "forum-message"));
      if (post.has_attachment) {
        const attachment = document.createElement("div");
        attachment.append(button("Geteilten Inhalt anzeigen", () => showAttachment(post.id, attachment)));
        card.append(attachment);
      }
      if (admin || post.author_id === session.user.id) {
        card.append(button("Beitrag löschen", () => removeItem("forum_posts", post.id)));
      }
      const thread = document.createElement("div");
      thread.className = "forum-comments";
      for (const comment of comments.filter((item) => item.post_id === post.id)) {
        const row = document.createElement("div");
        row.append(textElement("strong", `${comment.profile?.display_name || "Forum-Mitglied"}: `));
        row.append(textElement("span", comment.body));
        if (admin || comment.author_id === session.user.id) {
          row.append(button("Kommentar löschen", () => removeItem("forum_comments", comment.id)));
        }
        thread.append(row);
      }
      card.append(thread);
      if (channel !== "admin" || admin) {
        const form = document.createElement("form");
        form.className = "form-stack";
        const input = document.createElement("textarea");
        input.rows = 2;
        input.required = true;
        input.maxLength = 2000;
        input.placeholder = "Kommentar schreiben";
        input.setAttribute("aria-label", `Kommentar zu Beitrag von ${author}`);
        const submit = document.createElement("button");
        submit.type = "submit";
        submit.className = "button button-secondary";
        submit.textContent = "Kommentieren";
        form.append(input, submit);
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          if (!input.value.trim()) return;
          submit.disabled = true;
          try {
            await api("/rest/v1/forum_comments", {
              method: "POST", data: { post_id: post.id, author_id: session.user.id, body: input.value.trim() },
            });
            await loadPosts();
          } catch (error) {
            notice(error.message);
          } finally {
            submit.disabled = false;
          }
        });
        card.append(form);
      }
      container.append(card);
    }
  }

  async function loadPosts() {
    if (!session || loading) return;
    loading = true;
    const selected = channel;
    try {
      const posts = await api(`/rest/v1/forum_posts?select=id,author_id,body,created_at,has_attachment,profile:forum_profiles(display_name)&channel=eq.${encodeURIComponent(selected)}&order=created_at.desc,id.desc&limit=50`);
      const ids = posts.map((post) => post.id);
      const comments = ids.length ? await api(`/rest/v1/forum_comments?select=id,post_id,author_id,body,created_at,profile:forum_profiles(display_name)&post_id=in.(${ids.join(",")})&order=created_at.asc,id.asc&limit=1000`) : [];
      if (session && channel === selected) renderPosts(posts, comments);
    } finally {
      loading = false;
    }
    if (session && channel !== selected) await loadPosts();
  }

  $("#forum-auth-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    try {
      notice("Anmeldung läuft …");
      const auth = await request("/auth/v1/token?grant_type=password", {
        method: "POST", token: null,
        data: { email: $("#forum-email").value.trim(), password: $("#forum-password").value },
      });
      await openMember(auth);
    } catch (error) {
      notice(`Anmeldung nicht möglich: ${error.message}`);
    }
  });

  $("#forum-signup").addEventListener("click", async () => {
    const form = $("#forum-auth-form");
    if (!form.reportValidity()) return;
    const name = $("#forum-display-name").value.trim();
    if (!name) { notice("Bitte wähle einen Anzeigenamen für dein Forum-Konto."); return; }
    if ($("#forum-password").value.length < 8) { notice("Bitte wähle ein Passwort mit mindestens acht Zeichen."); return; }
    try {
      notice("Konto wird erstellt …");
      const redirectUrl = new URL(window.location.href);
      redirectUrl.search = "";
      redirectUrl.hash = "";
      const auth = await request(`/auth/v1/signup?redirect_to=${encodeURIComponent(redirectUrl.toString())}`, {
        method: "POST", token: null,
        data: { email: $("#forum-email").value.trim(), password: $("#forum-password").value, data: { display_name: name } },
      });
      if (auth.access_token) await openMember(auth);
      else {
        $("#forum-password").value = "";
        notice("Bitte bestätige deine E-Mail-Adresse über die Nachricht von Supabase. Der Link sollte zu MindfulMe zurückführen; melde dich danach hier mit derselben E-Mail-Adresse und deinem Passwort an.");
      }
    } catch (error) {
      notice(`Konto konnte nicht erstellt werden: ${error.message}`);
    }
  });

  $("#forum-logout").addEventListener("click", async () => {
    try {
      await api("/auth/v1/logout", { method: "POST" });
      notice("Du bist vom Forum abgemeldet.");
    } catch (error) {
      notice(`Du bist auf dieser Seite abgemeldet. Die Abmeldung beim Server ist fehlgeschlagen: ${error.message}`);
    } finally {
      resetMember();
    }
  });

  document.querySelectorAll("[data-forum-channel]").forEach((element) => {
    element.addEventListener("click", () => {
      channel = element.dataset.forumChannel;
      $("#forum-share-consent").checked = false;
      updateChannel();
      loadPosts().catch((error) => notice(`Beiträge konnten nicht geladen werden: ${error.message}`));
    });
  });

  window.addEventListener("mindfulme-share", (event) => {
    share = event.detail;
    updateShare();
    notice(session ? "Prüfe den Inhalt und wähle den gewünschten Kanal." : "Melde dich zuerst an. Deine Auswahl bleibt bis dahin in dieser geöffneten Seite.");
  });
  $("#forum-share-clear").addEventListener("click", () => { share = null; updateShare(); });

  $("#forum-post-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const body = $("#forum-post-body").value.trim();
    if (!body) return;
    if (share && !$("#forum-share-consent").checked) {
      notice("Bitte bestätige ausdrücklich, dass du den ausgewählten Inhalt teilen möchtest.");
      return;
    }
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await api("/rest/v1/forum_posts", {
        method: "POST",
        data: { author_id: session.user.id, channel, body, attachment: share },
      });
      $("#forum-post-body").value = "";
      share = null;
      updateShare();
      notice("Dein Beitrag wurde veröffentlicht.");
      await loadPosts();
    } catch (error) {
      notice(`Beitrag konnte nicht veröffentlicht werden: ${error.message}`);
    } finally {
      submit.disabled = false;
    }
  });

  window.setInterval(() => {
    if (!session || $("#view-forum").hidden || document.hidden || $("#forum-posts").contains(document.activeElement)) return;
    loadPosts().catch((error) => notice(`Beiträge konnten nicht aktualisiert werden: ${error.message}`));
  }, 15000);
})();
