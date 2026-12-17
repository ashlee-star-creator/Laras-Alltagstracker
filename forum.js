"use strict";

(() => {
  const projectUrl = "https://zilgapigrmgahklbhcbw.supabase.co";
  const storageUploadUrl = "https://zilgapigrmgahklbhcbw.storage.supabase.co";
  const publicKey = "sb_publishable_P9KTDiEDnNG_tRSUAOe_lw_ghH8ALWd";
  const sessionKey = "mindfulme.forum.session";
  const protectedAdminId = "24f73baf-7fe1-4f29-b992-0d5d1515b341";
  const ownerAccountIds = new Set([protectedAdminId, "2566e39a-7fb3-4f2d-9313-5c53bc11e506"]);
  const ownerSessionsKey = "mindfulme.forum.owner-sessions";
  const $ = (selector) => document.querySelector(selector);
  let session = null;
  let admin = false;
  let channel = "allgemein";
  let share = null;
  let loading = false;
  let refreshPromise = null;
  let privateMode = false;
  let privateContact = null;
  let privateContacts = [];
  let privateLoading = false;
  let groupMode = false;
  let selectedGroup = null;
  let groupLoading = false;
  let profileMode = false;
  let selectedProfile = null;
  let cleanupPromise = null;
  let sessionVersion = 0;
  let guestMode = false;
  let profileSelected = false;
  let inboxMode = false;
  let inboxLoading = false;
  let inboxSignature = "";
  let inboxFromNotification = false;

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
    if (!response.ok) {
      const error = new Error(result?.msg || result?.message || result?.error_description || `Serverfehler (${response.status})`);
      error.status = response.status;
      throw error;
    }
    return result;
  }

  function readSession() {
    const raw = localStorage.getItem(sessionKey);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!value || typeof value.access_token !== "string" || typeof value.refresh_token !== "string"
      || !Number.isFinite(value.expires_at) || typeof value.user?.id !== "string") {
      throw new Error("Die gespeicherte Forum-Anmeldung ist ungültig.");
    }
    return value;
  }

  function setSession(value) {
    if (!value) {
      session = null;
      localStorage.removeItem(sessionKey);
      return;
    }
    const stored = {
      access_token: value.access_token,
      refresh_token: value.refresh_token,
      expires_at: value.expires_at || Math.floor(Date.now() / 1000) + Number(value.expires_in || 3600),
      user: value.user,
    };
    if (!stored.access_token || !stored.refresh_token || !Number.isFinite(stored.expires_at) || !stored.user?.id) {
      throw new Error("Der Forum-Server hat eine unvollständige Anmeldung zurückgegeben.");
    }
    localStorage.setItem(sessionKey, JSON.stringify(stored));
    session = stored;
    const raw = localStorage.getItem(ownerSessionsKey);
    if (raw && ownerAccountIds.has(stored.user.id)) {
      const saved = JSON.parse(raw);
      saved[stored.user.id] = stored;
      localStorage.setItem(ownerSessionsKey, JSON.stringify(saved));
    }
  }

  function linkedOwnerSessions() {
    const raw = localStorage.getItem(ownerSessionsKey);
    if (!raw) return {};
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) throw new Error("Die gespeicherten Konten sind ungültig.");
    for (const [id, value] of Object.entries(saved)) {
      if (!ownerAccountIds.has(id) || value?.user?.id !== id
        || typeof value.access_token !== "string" || typeof value.refresh_token !== "string"
        || !Number.isFinite(value.expires_at)) throw new Error("Die gespeicherten Konten sind ungültig.");
    }
    return saved;
  }

  function updateAccountSwitch() {
    const allowed = !!session && ownerAccountIds.has(session.user.id);
    $("#account-switch-controls").hidden = !allowed;
    $("#account-link-form").hidden = true;
    $("#account-link-form").reset();
    if (!allowed) return;
    const saved = linkedOwnerSessions();
    const otherId = [...ownerAccountIds].find((id) => id !== session.user.id);
    $("#account-switch").hidden = !saved[otherId];
    $("#account-link").hidden = !!saved[otherId];
  }

  async function ensureSession() {
    if (!session) throw new Error("Bitte melde dich zuerst im Forum an.");
    if (session.expires_at > Date.now() / 1000 + 60) return;
    if (!refreshPromise) {
      const refresh = async () => {
        const saved = readSession();
        if (!session || !saved || saved.user.id !== session.user.id) throw new Error("Die Forum-Anmeldung wurde beendet.");
        session = saved;
        if (saved.expires_at > Date.now() / 1000 + 60) return;
        const refreshed = await request("/auth/v1/token?grant_type=refresh_token", {
          method: "POST",
          token: null,
          data: { refresh_token: saved.refresh_token },
        });
        const current = readSession();
        if (!session || !current || current.refresh_token !== saved.refresh_token) {
          throw new Error("Die Forum-Anmeldung wurde während der Aktualisierung geändert.");
        }
        setSession({ ...refreshed, expires_at: refreshed.expires_at || Math.floor(Date.now() / 1000) + Number(refreshed.expires_in || 3600) });
      };
      refreshPromise = (navigator.locks
        ? navigator.locks.request("mindfulme.forum.refresh", refresh)
        : refresh()).finally(() => { refreshPromise = null; });
    }
    await refreshPromise;
  }

  async function api(path, options = {}) {
    if (guestMode) throw new Error("Im Gastbereich ist das Forum nur lesbar.");
    await ensureSession();
    return request(path, options);
  }

  function updateShare() {
    $("#forum-share-preview").hidden = !share;
    $("#forum-share-consent").checked = false;
    const text = share
      ? `${share.title}\n${JSON.stringify(share.details, null, 2)}${share.fileData ? "\nDie zugehörige Datei wird vollständig mitgeteilt." : ""}`
      : "";
    $("#forum-share-text").textContent = text;
    $("#private-share-preview").hidden = !share;
    $("#private-share-text").textContent = text;
    $("#private-share-consent").checked = false;
  }

  function updateChannel() {
    document.querySelectorAll("[data-forum-channel]").forEach((button) => {
      const active = button.dataset.forumChannel === channel;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    const readOnly = guestMode || (channel === "admin" && !admin);
    $("#forum-post-form").hidden = readOnly;
    $("#forum-read-only").hidden = !readOnly;
    $("#forum-read-only").textContent = guestMode ? "Im Gastbereich kannst du Beiträge und Kommentare lesen, aber nicht schreiben." : "Im Admin-Kanal kann nur die Administration schreiben.";
  }

  function resetMember(clearStored = true) {
    releaseMedia(document);
    sessionVersion++;
    let removed = true;
    if (clearStored) {
      session = null;
      try { localStorage.removeItem(sessionKey); }
      catch { removed = false; }
    } else session = null;
    admin = false;
    privateContact = null;
    privateContacts = [];
    share = null;
    updateShare();
    $("#private-body").value = "";
    $("#forum-post-body").value = "";
    $("#private-code").textContent = "";
    $("#private-contacts").replaceChildren();
    $("#private-messages").replaceChildren();
    $("#private-conversation").hidden = true;
    selectedGroup = null;
    $("#group-conversation").hidden = true;
    $("#group-list").replaceChildren();
    $("#group-messages").replaceChildren();
    $("#group-message-body").value = "";
    for (const selector of ["#forum-post-media", "#private-media", "#group-message-media", "#profile-avatar-file"]) $(selector).value = "";
    $("#profile-avatar").replaceChildren();
    $("#profile-avatar-remove").checked = false;
    $("#profile-bio").value = "";
    $("#profile-bio-text").textContent = "";
    $("#profile-friends").replaceChildren();
    showMode(false);
    $("#forum-member").hidden = true;
    $("#forum-auth").hidden = false;
    $("#forum-posts").replaceChildren();
    $("#forum-auth-form").reset();
    $("#forum-forget-session").hidden = true;
    $("#inbox-open").hidden = true;
    $("#inbox-count").textContent = "";
    $("#inbox-list").replaceChildren();
    inboxSignature = "";
    $("#account-switch-controls").hidden = true;
    $("#account-link-form").hidden = true;
    $("#account-link-form").reset();
    return removed;
  }

  async function openMember(auth, restoring = false) {
    const version = ++sessionVersion;
    try {
      setSession(auth);
      const user = session.user;
      const profiles = await api(`/rest/v1/forum_profiles?select=display_name&user_id=eq.${encodeURIComponent(user.id)}`);
      if (version !== sessionVersion) return;
      let name = profiles[0]?.display_name;
      if (!name) {
        name = ($("#forum-display-name").value || user.user_metadata?.display_name || "").trim();
        if (!name || name.length > 40) throw new Error("Bitte gib einen Anzeigenamen für dein Forum-Konto ein.");
        await api("/rest/v1/forum_profiles", { method: "POST", data: { user_id: user.id, display_name: name } });
      }
      admin = await api("/rest/v1/rpc/is_forum_admin", { method: "POST", data: {} });
      if (version !== sessionVersion) return;
      $("#forum-welcome").textContent = `Angemeldet als ${name}`;
      updateAccountSwitch();
      $("#forum-auth").hidden = true;
      $("#forum-member").hidden = false;
      $("#forum-password").value = "";
      notice("");
      updateChannel();
      $("#inbox-open").hidden = false;
      refreshInbox().catch((error) => notice(`Inbox konnte nicht geladen werden: ${error.message}`));
      const currentUrl = new URL(window.location.href);
      if (inboxFromNotification || currentUrl.searchParams.get("inbox") === "1") {
        inboxFromNotification = false;
        currentUrl.searchParams.delete("inbox");
        window.history.replaceState(null, "", currentUrl);
        $("#inbox-open").click();
      }
      await loadPosts();
      try { await cleanupMedia(); }
      catch (error) { notice(`Nicht mehr benötigte Dateien konnten nicht bereinigt werden: ${error.message}`); }
    } catch (error) {
      if (version === sessionVersion) resetMember(!restoring || error.status === 400 || error.status === 401);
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
    if (table === "forum_posts") await cleanupAfterChange("Beitrag gelöscht.");
  }

  async function showAttachment(id, container) {
    const attachment = guestMode
      ? await request("/rest/v1/rpc/public_forum_attachment", { method: "POST", token: null, data: { target_id: id } })
      : (await api(`/rest/v1/forum_posts?id=eq.${encodeURIComponent(id)}&select=attachment`))[0]?.attachment;
    if (!attachment || typeof attachment.title !== "string" || typeof attachment.details !== "object") {
      throw new Error("Der geteilte Inhalt ist nicht verfügbar oder ungültig.");
    }
    renderAttachment(attachment, container);
  }

  function renderAttachment(attachment, container) {
    if (!attachment || typeof attachment.title !== "string" || typeof attachment.details !== "object" || attachment.details === null) {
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
    releaseMedia(container);
    container.replaceChildren();
    if (!posts.length) {
      container.append(textElement("p", "In diesem Kanal gibt es noch keine Beiträge.", "empty-state"));
      return;
    }
    for (const post of posts) {
      const card = document.createElement("article");
      card.className = "panel module-card forum-post";
      const author = post.display_name || post.profile?.display_name || "Forum-Mitglied";
      card.append(guestMode ? textElement("strong", author) : button(author, async () => openProfile(post.author_id)));
      card.append(textElement("small", ` · ${new Date(post.created_at).toLocaleString("de-DE")}`));
      card.append(textElement("p", post.body, "forum-message"));
      if (post.media_id) card.append(mediaHolder(post.media_id));
      if (post.has_attachment) {
        const attachment = document.createElement("div");
        attachment.append(button("Geteilten Inhalt anzeigen", () => showAttachment(post.id, attachment)));
        card.append(attachment);
      }
      if (!guestMode && (admin || post.author_id === session.user.id)) {
        card.append(button("Beitrag löschen", () => removeItem("forum_posts", post.id)));
      }
      const thread = document.createElement("div");
      thread.className = "forum-comments";
      for (const comment of comments.filter((item) => item.post_id === post.id)) {
        const row = document.createElement("div");
        row.append(textElement("strong", `${comment.display_name || comment.profile?.display_name || "Forum-Mitglied"}: `));
        row.append(textElement("span", comment.body));
        if (!guestMode && (admin || comment.author_id === session.user.id)) {
          row.append(button("Kommentar löschen", () => removeItem("forum_comments", comment.id)));
        }
        thread.append(row);
      }
      card.append(thread);
      if (!guestMode && (channel !== "admin" || admin)) {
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
    if ((!session && !guestMode) || loading) return;
    loading = true;
    const selected = channel;
    const guest = guestMode;
    try {
      const posts = guest
        ? await request("/rest/v1/rpc/public_forum_posts", { method: "POST", token: null, data: { target_channel: selected } })
        : await api(`/rest/v1/forum_posts?select=id,author_id,body,created_at,has_attachment,media_id,profile:forum_profiles(display_name)&channel=eq.${encodeURIComponent(selected)}&order=created_at.desc,id.desc&limit=50`);
      const ids = posts.map((post) => post.id);
      const comments = !ids.length ? [] : guest
        ? await request("/rest/v1/rpc/public_forum_comments", { method: "POST", token: null, data: { target_channel: selected } })
        : await api(`/rest/v1/forum_comments?select=id,post_id,author_id,body,created_at,profile:forum_profiles(display_name)&post_id=in.(${ids.join(",")})&order=created_at.asc,id.asc&limit=1000`);
      if ((session || guestMode) && guestMode === guest && channel === selected) renderPosts(posts, comments);
    } finally {
      loading = false;
    }
    if ((session || guestMode) && (channel !== selected || guestMode !== guest)) await loadPosts();
  }

  function showMode(isPrivate) {
    inboxMode = false;
    $("#inbox-view").hidden = true;
    profileMode = false;
    selectedProfile = null;
    groupMode = false;
    privateMode = isPrivate;
    $("#forum-channel-view").hidden = isPrivate;
    $("#private-view").hidden = !isPrivate;
    $("#group-view").hidden = true;
    $("#profile-view").hidden = true;
    $("#forum-open-groups").classList.remove("active");
    $("#forum-open-profile").classList.remove("active");
    $("#forum-open-private").classList.toggle("active", isPrivate);
    $("#forum-open-channels").classList.toggle("active", !isPrivate);
    $("#forum-share-consent").checked = false;
    $("#private-share-consent").checked = false;
  }

  async function rpc(name, data = {}) {
    return api(`/rest/v1/rpc/${name}`, { method: "POST", data });
  }

  async function refreshInbox() {
    if (!session || inboxLoading) return;
    inboxLoading = true;
    const user = session.user.id;
    try {
      const entries = await rpc("forum_inbox");
      if (!session || session.user.id !== user) return;
      $("#inbox-count").textContent = entries.length ? `(${entries.length === 100 ? "100+" : entries.length})` : "";
      const signature = JSON.stringify(entries);
      if (signature === inboxSignature) return;
      inboxSignature = signature;
      const list = $("#inbox-list");
      list.replaceChildren();
      if (!entries.length) list.append(textElement("p", "Keine neuen Benachrichtigungen.", "forum-copy"));
      for (const entry of entries) {
        const row = document.createElement("div");
        row.className = "forum-actions";
        const description = entry.kind === "private" ? `Neue Nachricht von ${entry.actor_name}`
          : entry.kind === "group" ? `Neue Nachricht in ${entry.group_name} von ${entry.actor_name}`
          : `Freundschaftsanfrage von ${entry.actor_name}`;
        row.append(textElement("span", description));
        row.append(button("Öffnen", async () => {
          if (entry.kind === "group") {
            const groups = await rpc("group_list");
            const group = groups.find((item) => item.group_id === entry.group_id && item.member_status === "accepted");
            if (!group) throw new Error("Gruppe nicht mehr verfügbar.");
            if (selectedGroup && selectedGroup.group_id !== group.group_id && ($("#group-message-body").value.trim() || $("#group-message-media").files.length)
              && !window.confirm("Beim Gruppenwechsel wird dein Nachrichtenentwurf gelöscht. Fortfahren?")) return;
            if (selectedGroup?.group_id !== group.group_id) { $("#group-message-body").value = ""; $("#group-message-media").value = ""; }
            showMode(false);
            groupMode = true;
            $("#forum-channel-view").hidden = true;
            $("#group-view").hidden = false;
            $("#forum-open-channels").classList.remove("active");
            $("#forum-open-groups").classList.add("active");
            selectedGroup = group;
            await loadGroups();
          } else {
            showMode(true);
            await refreshPrivate();
            if (entry.kind === "private") {
              const contact = privateContacts.find((item) => item.other_id === entry.actor_id && ["accepted", "admin", "admin_pending"].includes(item.state) && !item.blocked_by_me);
              if (!contact) throw new Error("Chat nicht mehr verfügbar.");
              if (!await openPrivateContact(contact)) return;
            }
          }
          await rpc("forum_inbox_dismiss", { notification_id: entry.id });
          await refreshInbox();
        }));
        row.append(button("Entfernen", async () => {
          await rpc("forum_inbox_dismiss", { notification_id: entry.id });
          await refreshInbox();
        }));
        list.append(row);
      }
    } finally { inboxLoading = false; }
  }

  $("#inbox-open").addEventListener("click", () => {
    document.querySelector('[data-view="forum"]').click();
    showMode(false);
    inboxMode = true;
    $("#forum-channel-view").hidden = true;
    $("#inbox-view").hidden = false;
    $("#forum-open-channels").classList.remove("active");
    refreshInbox().catch((error) => notice(`Inbox konnte nicht geladen werden: ${error.message}`));
  });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", (event) => {
      if (event.data?.type !== "mindfulme-open-inbox") return;
      if (session && !guestMode) $("#inbox-open").click();
      else inboxFromNotification = true;
    });
  }

  function pushSupported() {
    return window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  }

  function decodePushKey(value) {
    const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4));
    return Uint8Array.from(raw, (character) => character.charCodeAt(0));
  }

  $("#push-enable").addEventListener("click", async () => {
    if (!session) { notice("Bitte melde dich zuerst im Forum an."); return; }
    if (!pushSupported()) {
      notice("Push-Mitteilungen werden hier nicht unterstützt. Auf dem iPhone öffne MindfulMe vom Home-Bildschirm.");
      return;
    }
    const owner = session.user.id;
    const version = sessionVersion;
    const submit = $("#push-enable");
    submit.disabled = true;
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Die Benachrichtigungsberechtigung wurde nicht erteilt.");
      const publicKey = await rpc("forum_push_public_key");
      if (typeof publicKey !== "string" || !/^B[A-Za-z0-9_-]{86}$/.test(publicKey)) {
        throw new Error("Push-Mitteilungen sind noch nicht vollständig eingerichtet.");
      }
      const registration = await navigator.serviceWorker.register("./service-worker.js", { scope: "./" });
      await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      let created = false;
      if (subscription) {
        const key = subscription.options.applicationServerKey;
        const expected = decodePushKey(publicKey);
        if (!key || new Uint8Array(key).length !== expected.length
          || !new Uint8Array(key).every((byte, index) => byte === expected[index])) {
          throw new Error("Die Push-Konfiguration hat sich geändert. Bitte deaktiviere Push auf diesem Gerät und aktiviere es erneut.");
        }
      } else {
        subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodePushKey(publicKey) });
        created = true;
      }
      if (!session || session.user.id !== owner || sessionVersion !== version) {
        if (created && !await subscription.unsubscribe()) throw new Error("Die Push-Anmeldung konnte nicht entfernt werden.");
        throw new Error("Das Forum-Konto wurde während der Aktivierung geändert.");
      }
      const data = subscription.toJSON();
      if (!data.endpoint || !data.keys?.p256dh || !data.keys?.auth) {
        if (created && !await subscription.unsubscribe()) {
          throw new Error("Die unvollständige Push-Anmeldung konnte nicht entfernt werden.");
        }
        throw new Error("Der Browser hat eine unvollständige Push-Anmeldung zurückgegeben.");
      }
      try {
        await ensureSession();
      } catch (error) {
        if (created && !await subscription.unsubscribe()) {
          throw new Error(`Die Anmeldung konnte nicht erneuert werden: ${error.message}. Die Push-Anmeldung konnte nicht entfernt werden.`);
        }
        throw error;
      }
      if (!session || session.user.id !== owner || sessionVersion !== version) {
        if (created && !await subscription.unsubscribe()) throw new Error("Die Push-Anmeldung konnte nicht entfernt werden.");
        throw new Error("Das Forum-Konto wurde während der Aktivierung geändert.");
      }
      const registrationToken = session.access_token;
      try {
        await request("/rest/v1/rpc/forum_push_subscribe", {
          method: "POST",
          token: registrationToken,
          data: { target_endpoint: data.endpoint, client_key: data.keys.p256dh, client_auth: data.keys.auth },
        });
      } catch (error) {
        if (created && !await subscription.unsubscribe()) {
          throw new Error(`Push konnte nicht registriert werden: ${error.message}. Die Browser-Anmeldung konnte nicht entfernt werden.`);
        }
        throw error;
      }
      if (!session || session.user.id !== owner || sessionVersion !== version) {
        let cleanupError = "";
        try {
          await request("/rest/v1/rpc/forum_push_unsubscribe", {
            method: "POST", token: registrationToken, data: { target_endpoint: data.endpoint },
          });
        } catch (error) { cleanupError = ` Server-Abmeldung fehlgeschlagen: ${error.message}`; }
        try {
          if (!await subscription.unsubscribe()) cleanupError += " Die Browser-Anmeldung konnte nicht entfernt werden.";
        } catch (error) { cleanupError += ` Browser-Abmeldung fehlgeschlagen: ${error.message}`; }
        throw new Error(`Das Forum-Konto wurde während der Aktivierung geändert.${cleanupError}`);
      }
      notice("Push-Mitteilungen sind auf diesem Gerät aktiviert.");
    } catch (error) {
      notice(`Push-Mitteilungen konnten nicht aktiviert werden: ${error.message}`);
    } finally {
      submit.disabled = false;
    }
  });

  async function disablePush(savedToken = null, linkedTokens = []) {
    if (!pushSupported()) return;
    const registration = await navigator.serviceWorker.getRegistration("./");
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    const errors = [];
    if (session) {
      try { await rpc("forum_push_unsubscribe", { target_endpoint: subscription.endpoint }); }
      catch (error) { errors.push(error.message); }
    } else if (savedToken) {
      try {
        await request("/rest/v1/rpc/forum_push_unsubscribe", {
          method: "POST", token: savedToken, data: { target_endpoint: subscription.endpoint },
        });
      } catch (error) { errors.push(error.message); }
    } else {
      errors.push("Keine Forum-Anmeldung für die Server-Abmeldung verfügbar.");
    }
    for (const token of linkedTokens) {
      try {
        await request("/rest/v1/rpc/forum_push_unsubscribe", {
          method: "POST", token, data: { target_endpoint: subscription.endpoint },
        });
      } catch (error) { errors.push(error.message); }
    }
    const removed = await subscription.unsubscribe();
    if (!removed) throw new Error("Die Push-Anmeldung konnte im Browser nicht entfernt werden.");
    if (errors.length) throw new Error(`Die Browser-Anmeldung wurde entfernt, aber die Server-Abmeldung ist fehlgeschlagen: ${errors.join("; ")}`);
  }

  $("#push-disable").addEventListener("click", async () => {
    const submit = $("#push-disable");
    submit.disabled = true;
    try {
      if (!pushSupported()) throw new Error("Push-Mitteilungen werden hier nicht unterstützt.");
      const activeId = session?.user.id;
      const linkedTokens = Object.values(linkedOwnerSessions())
        .filter((value) => value.user.id !== activeId)
        .map((value) => value.access_token);
      await disablePush(null, linkedTokens);
      notice("Push-Mitteilungen sind auf diesem Gerät deaktiviert.");
    } catch (error) {
      notice(`Push-Mitteilungen konnten nicht vollständig deaktiviert werden: ${error.message}`);
    } finally {
      submit.disabled = false;
    }
  });

  const mediaTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/webm", "video/quicktime"]);
  const mediaChunkSize = 6 * 1024 * 1024;
  const mediaBucket = "mindfulme-media";

  function validateMedia(file, imageOnly = false) {
    if (!mediaTypes.has(file.type) || (imageOnly && !file.type.startsWith("image/"))) {
      throw new Error(imageOnly ? "Bitte wähle ein JPEG-, PNG-, WebP- oder GIF-Bild." : "Dieses Foto- oder Videoformat wird nicht unterstützt.");
    }
    const limit = (file.type.startsWith("image/") ? 5 : 25) * 1024 * 1024;
    if (!file.size || file.size > limit) throw new Error(`Die Datei muss zwischen 1 Byte und ${limit / 1024 / 1024} MB groß sein.`);
    if (file.name.length > 255) throw new Error("Der Dateiname darf höchstens 255 Zeichen lang sein.");
  }

  async function storageRequest(path, { method = "GET", headers = {}, body, publicRead = false } = {}) {
    if (!publicRead) {
      if (guestMode) throw new Error("Im Gastbereich ist das Forum nur lesbar.");
      await ensureSession();
    }
    const url = new URL(path, projectUrl);
    if (![new URL(projectUrl).origin, new URL(storageUploadUrl).origin].includes(url.origin) || !url.pathname.startsWith("/storage/v1/")) {
      throw new Error("Ungültige Adresse des Dateispeichers.");
    }
    const response = await fetch(url.href, {
      method,
      redirect: "error",
      cache: "no-store",
      headers: { apikey: publicKey, ...(!publicRead ? { Authorization: `Bearer ${session.access_token}` } : {}), ...headers },
      ...(body === undefined ? {} : { body }),
    });
    if (!response.ok) {
      const text = await response.text();
      let detail = "";
      try { detail = JSON.parse(text).message || ""; } catch { detail = text.slice(0, 200); }
      throw new Error(detail || `Dateispeicherfehler (${response.status})`);
    }
    return response;
  }

  async function deleteStoredMedia(id) {
    await storageRequest(`/storage/v1/object/${mediaBucket}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: [id] }),
    });
    await rpc("media_forget", { target: id });
  }

  async function cleanupMedia() {
    if (!cleanupPromise) {
      cleanupPromise = (async () => {
        const items = await rpc("media_cleanup_candidates");
        for (const item of items) await deleteStoredMedia(item.object_name);
      })().finally(() => { cleanupPromise = null; });
    }
    await cleanupPromise;
  }

  async function cleanupAfterChange(message) {
    try {
      await cleanupMedia();
      notice(message);
    } catch (error) {
      notice(`${message} Eine nicht mehr benötigte Datei konnte nicht entfernt werden: ${error.message}`);
    }
  }

  async function uploadMedia(id, file, user) {
    const metadata = `bucketName ${btoa(mediaBucket)},objectName ${btoa(id)},contentType ${btoa(file.type)},cacheControl ${btoa("0")}`;
    const creation = await storageRequest(`${storageUploadUrl}/storage/v1/upload/resumable`, {
      method: "POST",
      headers: { "Tus-Resumable": "1.0.0", "Upload-Length": String(file.size), "Upload-Metadata": metadata },
    });
    const location = creation.headers.get("Location");
    if (!location) throw new Error("Der Dateispeicher hat keine Upload-Adresse zurückgegeben.");
    const uploadUrl = new URL(location, `${storageUploadUrl}/storage/v1/upload/resumable`).href;
    let offset = 0;
    let retries = 0;
    try {
      while (offset < file.size) {
        if (!session || session.user.id !== user) throw new Error("Die Anmeldung wurde während des Uploads geändert.");
        const end = Math.min(offset + mediaChunkSize, file.size);
        notice(`Datei wird hochgeladen: ${end} von ${file.size} Bytes.`);
        try {
          const response = await storageRequest(uploadUrl, {
            method: "PATCH",
            headers: { "Tus-Resumable": "1.0.0", "Upload-Offset": String(offset), "Content-Type": "application/offset+octet-stream" },
            body: file.slice(offset, end),
          });
          const header = response.headers.get("Upload-Offset");
          const next = Number(header);
          if (header === null || !Number.isInteger(next) || next !== end) throw new Error("Der Dateispeicher hat einen ungültigen Upload-Fortschritt gemeldet.");
          offset = next;
          retries = 0;
        } catch (error) {
          if (++retries > 3) throw error;
          await new Promise((resolve) => window.setTimeout(resolve, retries * 1000));
          const response = await storageRequest(uploadUrl, { method: "HEAD", headers: { "Tus-Resumable": "1.0.0" } });
          const header = response.headers.get("Upload-Offset");
          const next = Number(header);
          if (header === null || !Number.isInteger(next) || next < offset || next > end) throw new Error("Der Upload-Fortschritt konnte nicht bestätigt werden.");
          offset = next;
        }
      }
    } catch (error) {
      try { await storageRequest(uploadUrl, { method: "DELETE", headers: { "Tus-Resumable": "1.0.0" } }); }
      catch (terminationError) { throw new Error(`${error.message} Der abgebrochene Upload konnte nicht beendet werden: ${terminationError.message}`); }
      throw error;
    }
  }

  async function publishWithMedia(file, audience, send, imageOnly = false) {
    if (!file) {
      await send(null);
      return true;
    }
    validateMedia(file, imageOnly);
    if (!window.confirm(`„${file.name}“ wird ${audience} sichtbar. Jetzt hochladen und teilen?`)) return false;
    const user = session.user.id;
    await cleanupMedia();
    const id = await rpc("media_begin", { file_type: file.type, original_name: file.name, total_bytes: file.size });
    try {
      await uploadMedia(id, file, user);
      if (!session || session.user.id !== user) throw new Error("Die Anmeldung wurde während des Uploads geändert.");
      await send(id);
      return true;
    } catch (error) {
      try { await deleteStoredMedia(id); }
      catch (cleanupError) { throw new Error(`${error.message} Der Upload konnte nicht vollständig bereinigt werden: ${cleanupError.message}`); }
      throw error;
    }
  }

  function releaseMedia(container) {
    container.querySelectorAll("[data-media-url]").forEach((element) => {
      URL.revokeObjectURL(element.dataset.mediaUrl);
      delete element.dataset.mediaUrl;
    });
  }

  async function showMedia(id, holder, avatar = false) {
    holder.dataset.currentMedia = id;
    holder.dataset.mediaLoading = "true";
    try {
      const guest = guestMode;
      const user = session?.user.id;
      const rows = guest
        ? await request("/rest/v1/rpc/public_forum_media_info", { method: "POST", token: null, data: { target: id } })
        : await rpc("media_info", { target: id });
      const info = rows[0];
      if (!info || info.object_name !== id || !mediaTypes.has(info.mime)) {
        throw new Error("Die Datei ist nicht verfügbar oder ungültig.");
      }
      const response = await storageRequest(`/storage/v1/object/authenticated/${mediaBucket}/${encodeURIComponent(id)}`, { publicRead: guest });
      const blob = await response.blob();
      if (guestMode !== guest || (!guest && (!session || session.user.id !== user)) || !holder.isConnected || holder.dataset.currentMedia !== id) return;
      if (blob.size !== info.byte_size) throw new Error("Die Datei wurde unvollständig geladen.");
      const url = URL.createObjectURL(blob);
      const media = document.createElement(info.mime.startsWith("image/") ? "img" : "video");
      media.dataset.mediaUrl = url;
      media.className = avatar ? "forum-avatar" : "forum-media";
      if (media.tagName === "IMG") media.alt = avatar ? "Profilbild" : `Geteiltes Bild: ${info.file_name}`;
      else { media.controls = true; media.preload = "metadata"; }
      media.src = url;
      releaseMedia(holder);
      holder.replaceChildren(media);
      if (!avatar) holder.append(button("Datei schließen", async () => {
        releaseMedia(holder);
        holder.replaceChildren(mediaOpenButton(id, holder));
      }));
    } finally {
      if (holder.dataset.currentMedia === id) delete holder.dataset.mediaLoading;
    }
  }

  function mediaOpenButton(id, holder) {
    return button("Foto oder Video laden", async () => {
      holder.textContent = "Datei wird geladen …";
      try {
        await showMedia(id, holder);
      } catch (error) {
        holder.replaceChildren(mediaOpenButton(id, holder));
        throw error;
      }
    });
  }

  function mediaHolder(id) {
    const holder = document.createElement("div");
    holder.append(mediaOpenButton(id, holder));
    return holder;
  }

  async function refreshPrivate() {
    if (!session || privateLoading) return;
    privateLoading = true;
    try {
      const user = session.user.id;
      const [code, contacts, admins] = await Promise.all([rpc("chat_my_code"), rpc("chat_contacts"), rpc("chat_admins")]);
      if (!session || session.user.id !== user) return;
      privateContacts = contacts;
      $("#private-code").textContent = code;
      const adminList = $("#private-admins");
      adminList.replaceChildren();
      if (!admins.length) adminList.append(textElement("p", "Kein Admin-Profil verfügbar.", "forum-copy"));
      for (const person of admins) {
        adminList.append(button(`${person.display_name} anschreiben`, async () => {
          await rpc("chat_open_admin", { admin_id: person.user_id });
          await refreshPrivate();
          const contact = privateContacts.find((item) => item.other_id === person.user_id);
          if (!contact) throw new Error("Admin-Chat nicht verfügbar.");
          await openPrivateContact(contact);
        }));
      }
      const container = $("#private-contacts");
      container.replaceChildren();
      if (!contacts.length) container.append(textElement("p", "Noch keine Freundschaften oder Anfragen.", "forum-copy"));
      for (const contact of contacts) {
        const row = document.createElement("div");
        row.className = "forum-actions";
        const label = contact.blocked_by_me ? "Blockiert" : contact.state === "accepted" ? "Befreundet" : contact.state === "admin" ? "Admin-Chat" : contact.incoming ? "Eingehende Anfrage" : "Anfrage gesendet";
        row.append(textElement("strong", `${contact.display_name} – ${label}`));
        if (contact.blocked_by_me) {
          row.append(button("Blockierung aufheben", async () => {
            await rpc("chat_block", { other_id: contact.other_id, blocked_state: false });
            await refreshPrivate();
          }));
        } else {
          if (["pending", "admin_pending"].includes(contact.state) && contact.incoming) {
            row.append(button("Annehmen", async () => {
              await rpc("chat_respond", { other_id: contact.other_id, accept_request: true });
              await refreshPrivate();
            }));
            row.append(button("Ablehnen", async () => {
              await rpc("chat_respond", { other_id: contact.other_id, accept_request: false });
              await refreshPrivate();
            }));
          }
          if (["accepted", "admin", "admin_pending"].includes(contact.state)) {
            row.append(button("Chat öffnen", async () => {
              await openPrivateContact(contact);
            }));
          }
          if (contact.state !== "admin") row.append(button(contact.state === "accepted" ? "Freundschaft entfernen" : "Anfrage zurückziehen", async () => {
            if (!window.confirm("Möchtest du die Verbindung wirklich entfernen? Der Chat ist dann für beide nicht mehr sichtbar.")) return;
            await rpc("chat_remove", { other_id: contact.other_id });
            await refreshPrivate();
          }));
          if (contact.other_id !== protectedAdminId) row.append(button("Blockieren", async () => {
            if (!window.confirm("Person blockieren? Der Chat und die Freundschaft werden für beide gesperrt.")) return;
            await rpc("chat_block", { other_id: contact.other_id, blocked_state: true });
            await refreshPrivate();
          }));
        }
        container.append(row);
      }
      if (privateContact && !contacts.some((item) => item.other_id === privateContact.other_id && ["accepted", "admin", "admin_pending"].includes(item.state) && !item.blocked_by_me)) {
        privateContact = null;
        $("#private-conversation").hidden = true;
        releaseMedia($("#private-messages"));
        $("#private-messages").replaceChildren();
      }
      if (privateContact) await loadPrivateMessages();
    } finally {
      privateLoading = false;
    }
  }

  async function openPrivateContact(contact) {
    if (privateContact && privateContact.other_id !== contact.other_id && ($("#private-body").value.trim() || $("#private-media").files.length)
      && !window.confirm("Beim Chatwechsel wird dein Nachrichtenentwurf gelöscht. Fortfahren?")) return false;
    if (privateContact?.other_id !== contact.other_id) { $("#private-body").value = ""; $("#private-media").value = ""; }
    privateContact = contact;
    $("#private-share-consent").checked = false;
    await loadPrivateMessages();
    return true;
  }

  async function loadPrivateMessages() {
    if (!session || !privateContact) return;
    const contact = privateContact;
    const me = session.user.id;
    const ids = [me, contact.other_id].sort();
    const messages = await api(`/rest/v1/chat_messages?select=id,sender,body,has_attachment,media_id,created_at&user_low=eq.${encodeURIComponent(ids[0])}&user_high=eq.${encodeURIComponent(ids[1])}&order=id.desc&limit=100`);
    if (!session || session.user.id !== me || privateContact?.other_id !== contact.other_id) return;
    $("#private-title").textContent = `Chat mit ${contact.display_name}`;
    $("#private-conversation").hidden = false;
    const container = $("#private-messages");
    releaseMedia(container);
    container.replaceChildren();
    for (const message of messages.reverse()) {
      const card = document.createElement("div");
      card.className = "forum-message";
      card.append(textElement("strong", message.sender === me ? "Du" : contact.display_name));
      card.append(textElement("small", ` · ${new Date(message.created_at).toLocaleString("de-DE")}`));
      card.append(textElement("p", message.body));
      if (message.media_id) card.append(mediaHolder(message.media_id));
      if (message.has_attachment) {
        const holder = document.createElement("div");
        holder.append(button("Geteilten Inhalt anzeigen", async () => {
          const result = await api(`/rest/v1/chat_messages?id=eq.${encodeURIComponent(message.id)}&select=attachment`);
          renderAttachment(result[0]?.attachment, holder);
        }));
        card.append(holder);
      }
      container.append(card);
    }
  }

  async function loadGroups() {
    if (!session || groupLoading) return;
    groupLoading = true;
    try {
      const currentUser = session.user.id;
      const groups = await rpc("group_list");
      if (!session || session.user.id !== currentUser) return;
      const list = $("#group-list");
      list.replaceChildren();
      if (!groups.length) list.append(textElement("p", "Noch keine Gruppen oder Einladungen.", "forum-copy"));
      for (const group of groups) {
        const row = document.createElement("div");
        row.className = "forum-actions";
        row.append(textElement("strong", `${group.group_name} – ${group.member_status === "pending" ? "Einladung" : "Mitglied"}`));
        if (group.member_status === "pending") {
          for (const [label, accept] of [["Annehmen", true], ["Ablehnen", false]]) {
            row.append(button(label, async () => {
              await rpc("group_respond", { target_group: group.group_id, accept_invitation: accept });
              await loadGroups();
            }));
          }
        } else {
          row.append(button("Gruppe öffnen", async () => {
            if (selectedGroup && selectedGroup.group_id !== group.group_id && ($("#group-message-body").value.trim() || $("#group-message-media").files.length)
              && !window.confirm("Beim Gruppenwechsel wird dein Nachrichtenentwurf gelöscht. Fortfahren?")) return;
            if (selectedGroup?.group_id !== group.group_id) { $("#group-message-body").value = ""; $("#group-message-media").value = ""; }
            selectedGroup = group;
            await loadGroupConversation();
          }));
        }
        list.append(row);
      }
      if (selectedGroup) {
        selectedGroup = groups.find((group) => group.group_id === selectedGroup.group_id && group.member_status === "accepted") || null;
        if (selectedGroup) await loadGroupConversation();
        else {
          $("#group-conversation").hidden = true;
          releaseMedia($("#group-messages"));
          $("#group-messages").replaceChildren();
        }
      }
    } finally { groupLoading = false; }
  }

  async function openProfile(userId) {
    if (!session) return;
    showMode(false);
    profileMode = true;
    selectedProfile = userId;
    delete $("#profile-avatar").dataset.currentMedia;
    releaseMedia($("#profile-avatar"));
    $("#profile-avatar").replaceChildren();
    $("#forum-channel-view").hidden = true;
    $("#profile-view").hidden = false;
    $("#forum-open-channels").classList.remove("active");
    $("#forum-open-profile").classList.toggle("active", userId === session.user.id);
    const [profiles, friends] = await Promise.all([
      api(`/rest/v1/forum_profiles?select=user_id,display_name,bio,avatar_media&user_id=eq.${encodeURIComponent(userId)}`),
      rpc("profile_friends", { target_user: userId }),
    ]);
    if (!session || !profileMode || selectedProfile !== userId) return;
    if (!profiles[0]) throw new Error("Profil nicht gefunden.");
    $("#profile-display-name").textContent = profiles[0].display_name;
    $("#profile-bio-text").textContent = profiles[0].bio || "Noch keine Bio.";
    const friendList = $("#profile-friends");
    friendList.replaceChildren();
    if (!friends.length) friendList.textContent = "Noch keine Freunde.";
    for (const friend of friends) friendList.append(button(friend.display_name, () => openProfile(friend.user_id)));
    const avatar = $("#profile-avatar");
    releaseMedia(avatar);
    avatar.replaceChildren();
    if (profiles[0].avatar_media) {
      showMedia(profiles[0].avatar_media, avatar, true).catch((error) => {
        if (profileMode && selectedProfile === userId) notice(`Profilbild konnte nicht geladen werden: ${error.message}`);
      });
    }
    $("#profile-edit-form").hidden = userId !== session.user.id;
    $("#profile-bio").value = profiles[0].bio || "";
    $("#profile-avatar-file").value = "";
    $("#profile-avatar-remove").checked = false;
  }
  $("#forum-open-profile").addEventListener("click", () => openProfile(session.user.id).catch((error) => notice(`Profil konnte nicht geladen werden: ${error.message}`)));
  $("#profile-edit-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    const file = $("#profile-avatar-file").files[0];
    const removeAvatar = $("#profile-avatar-remove").checked;
    if (file && removeAvatar) { notice("Bitte wähle entweder ein neues Profilbild oder das Entfernen des bisherigen Bildes."); return; }
    const bio = $("#profile-bio").value.trim();
    const userId = session.user.id;
    submit.disabled = true;
    try {
      if (!await publishWithMedia(file, "für alle Forum-Mitglieder", (id) => rpc("profile_save", { new_bio: bio, target: id, remove_avatar: removeAvatar }), true)) return;
      await cleanupAfterChange("Profil gespeichert.");
      if (session?.user.id === userId && profileMode && selectedProfile === userId) await openProfile(userId);
    } catch (error) { notice(`Profil konnte nicht gespeichert werden: ${error.message}`); }
    finally { submit.disabled = false; }
  });

  async function loadGroupConversation() {
    if (!selectedGroup || !session) return;
    const group = selectedGroup;
    const [members, contacts, messages] = await Promise.all([
      rpc("group_members", { target_group: group.group_id }),
      rpc("chat_contacts"),
      api(`/rest/v1/group_chat_messages?select=id,sender,body,media_id,created_at&group_id=eq.${encodeURIComponent(group.group_id)}&order=id.desc&limit=100`),
    ]);
    if (!session || selectedGroup?.group_id !== group.group_id) return;
    $("#group-title").textContent = group.group_name;
    $("#group-conversation").hidden = false;
    $("#group-members").textContent = `Mitglieder: ${members.filter((m) => m.status === "accepted").map((m) => m.display_name).join(", ")}`;
    const owner = session.user.id === group.owner_id;
    $("#group-invite-controls").hidden = !owner;
    const invitedIds = new Set(members.map((member) => member.user_id));
    const friends = contacts.filter((contact) => contact.state === "accepted" && !contact.blocked_by_me && !invitedIds.has(contact.other_id));
    const select = $("#group-invite-friend");
    select.replaceChildren();
    for (const friend of friends) select.add(new Option(friend.display_name, friend.other_id));
    $("#group-invite").disabled = !friends.length;
    const newOwner = $("#group-new-owner");
    newOwner.replaceChildren();
    for (const member of members.filter((item) => item.status === "accepted" && item.user_id !== session.user.id)) {
      newOwner.add(new Option(member.display_name, member.user_id));
    }
    newOwner.hidden = !owner;
    $("#group-new-owner-label").hidden = !owner;
    $("#group-leave").disabled = owner && !newOwner.options.length;
    const container = $("#group-messages");
    releaseMedia(container);
    container.replaceChildren();
    for (const message of messages.reverse()) {
      const card = document.createElement("div");
      card.className = "forum-message";
      const name = members.find((member) => member.user_id === message.sender)?.display_name || "Ehemaliges Mitglied";
      card.append(textElement("strong", message.sender === session.user.id ? "Du" : name));
      card.append(textElement("small", ` · ${new Date(message.created_at).toLocaleString("de-DE")}`));
      card.append(textElement("p", message.body));
      if (message.media_id) card.append(mediaHolder(message.media_id));
      container.append(card);
    }
  }

  $("#forum-open-groups").addEventListener("click", () => {
    showMode(false);
    groupMode = true;
    $("#forum-channel-view").hidden = true;
    $("#group-view").hidden = false;
    $("#forum-open-channels").classList.remove("active");
    $("#forum-open-groups").classList.add("active");
    loadGroups().catch((error) => notice(`Gruppen konnten nicht geladen werden: ${error.message}`));
  });
  $("#group-refresh").addEventListener("click", () => loadGroups().catch((error) => notice(error.message)));
  $("#group-create-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = $("#group-name").value.trim();
    if (!name) return;
    try {
      await rpc("group_create", { group_name: name });
      $("#group-name").value = "";
      notice("Gruppe erstellt. Öffne sie, um Freunde einzuladen.");
      await loadGroups();
    } catch (error) { notice(`Gruppe konnte nicht erstellt werden: ${error.message}`); }
  });
  $("#group-invite").addEventListener("click", async () => {
    if (!selectedGroup || !$("#group-invite-friend").value) return;
    try {
      await rpc("group_invite", { target_group: selectedGroup.group_id, friend_id: $("#group-invite-friend").value });
      notice("Einladung gesendet.");
      await loadGroupConversation();
    } catch (error) { notice(`Einladung fehlgeschlagen: ${error.message}`); }
  });
  $("#group-leave").addEventListener("click", async () => {
    if (!selectedGroup || !window.confirm("Möchtest du die Gruppe verlassen?")) return;
    try {
      const newOwner = selectedGroup.owner_id === session.user.id ? $("#group-new-owner").value : null;
      await rpc("group_leave", { target_group: selectedGroup.group_id, new_owner: newOwner });
      selectedGroup = null;
      $("#group-conversation").hidden = true;
      releaseMedia($("#group-messages"));
      $("#group-messages").replaceChildren();
      $("#group-message-body").value = "";
      $("#group-message-media").value = "";
      notice("Du hast die Gruppe verlassen.");
      await loadGroups();
    } catch (error) { notice(`Gruppe konnte nicht verlassen werden: ${error.message}`); }
  });
  $("#group-message-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const body = $("#group-message-body").value.trim();
    const file = $("#group-message-media").files[0];
    if (!selectedGroup || (!body && !file)) { notice("Bitte gib eine Nachricht ein oder wähle eine Datei."); return; }
    const group = selectedGroup;
    const send = event.currentTarget.querySelector('button[type="submit"]');
    send.disabled = true;
    try {
      if (!await publishWithMedia(file, `für die Mitglieder der Gruppe „${group.group_name}“`, (id) => id
        ? rpc("media_group_message", { target_group: group.group_id, message_body: body, target_media: id })
        : rpc("group_send", { target_group: group.group_id, message_body: body }))) return;
      if (selectedGroup?.group_id === group.group_id) {
        if ($("#group-message-body").value.trim() === body) $("#group-message-body").value = "";
        if ($("#group-message-media").files[0] === file) $("#group-message-media").value = "";
        await loadGroupConversation();
      }
      notice("Nachricht gesendet.");
    } catch (error) { notice(`Nachricht konnte nicht gesendet werden: ${error.message}`); }
    finally { send.disabled = false; }
  });

  $("#forum-open-channels").addEventListener("click", () => { showMode(false); loadPosts().catch((error) => notice(error.message)); });
  $("#forum-open-private").addEventListener("click", () => {
    showMode(true);
    refreshPrivate().catch((error) => notice(`Private Chats konnten nicht geladen werden: ${error.message}`));
  });
  $("#private-refresh").addEventListener("click", () => refreshPrivate().catch((error) => notice(error.message)));
  $("#private-request-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const value = $("#private-code-input").value.trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
      notice("Bitte gib einen gültigen Freundschaftscode ein.");
      return;
    }
    try {
      await rpc("chat_request", { friend_code: value });
      $("#private-code-input").value = "";
      notice("Freundschaftsanfrage gesendet.");
      await refreshPrivate();
    } catch (error) { notice(`Anfrage fehlgeschlagen: ${error.message}`); }
  });
  $("#private-share-clear").addEventListener("click", () => { share = null; updateShare(); });
  $("#private-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!privateContact) return;
    const body = $("#private-body").value.trim();
    const file = $("#private-media").files[0];
    if (!body && !file) { notice("Bitte gib eine Nachricht ein oder wähle eine Datei."); return; }
    if (share && !$("#private-share-consent").checked) {
      notice("Bitte bestätige ausdrücklich, dass du den ausgewählten Inhalt mit dieser Person teilen möchtest.");
      return;
    }
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    const contact = privateContact;
    const shared = share;
    submit.disabled = true;
    try {
      if (!await publishWithMedia(file, `für ${contact.display_name} und dich`, (id) => id
        ? rpc("media_direct_message", { other_id: contact.other_id, message_body: body, shared_content: shared, target_media: id })
        : rpc("chat_send", { other_id: contact.other_id, message_body: body, shared_content: shared }))) return;
      if (privateContact?.other_id === contact.other_id) {
        if ($("#private-body").value.trim() === body) $("#private-body").value = "";
        if ($("#private-media").files[0] === file) $("#private-media").value = "";
      }
      if (share === shared) { share = null; updateShare(); }
      notice("Private Nachricht gesendet.");
      if (privateContact?.other_id === contact.other_id) await loadPrivateMessages();
    } catch (error) { notice(`Nachricht konnte nicht gesendet werden: ${error.message}`); }
    finally { submit.disabled = false; }
  });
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

  $("#account-link").addEventListener("click", () => { $("#account-link-form").hidden = false; });
  $("#account-link-cancel").addEventListener("click", () => {
    $("#account-link-form").reset();
    $("#account-link-form").hidden = true;
  });
  $("#account-link-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!session || !ownerAccountIds.has(session.user.id) || !event.currentTarget.reportValidity()) return;
    const owner = session.user.id;
    const version = sessionVersion;
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await ensureSession();
      const auth = await request("/auth/v1/token?grant_type=password", {
        method: "POST", token: null,
        data: { email: $("#account-link-email").value.trim(), password: $("#account-link-password").value },
      });
      if (!session || session.user.id !== owner || sessionVersion !== version) throw new Error("Das aktive Konto wurde geändert.");
      if (!ownerAccountIds.has(auth.user?.id) || auth.user.id === owner) throw new Error("Bitte melde das andere vorgesehene Konto an.");
      if (!auth.access_token || !auth.refresh_token) throw new Error("Die Anmeldung ist unvollständig.");
      const other = {
        access_token: auth.access_token, refresh_token: auth.refresh_token,
        expires_at: auth.expires_at || Math.floor(Date.now() / 1000) + Number(auth.expires_in || 3600),
        user: auth.user,
      };
      if (!Number.isFinite(other.expires_at)) throw new Error("Die Anmeldung ist unvollständig.");
      localStorage.setItem(ownerSessionsKey, JSON.stringify({ [owner]: session, [other.user.id]: other }));
      updateAccountSwitch();
      notice("Beide Konten sind auf diesem Gerät angemeldet. Du kannst jetzt wechseln.");
    } catch (error) { notice(`Das andere Konto konnte nicht angemeldet werden: ${error.message}`); }
    finally { $("#account-link-password").value = ""; submit.disabled = false; }
  });
  $("#account-switch").addEventListener("click", async () => {
    if (!session || !ownerAccountIds.has(session.user.id)) return;
    if (!window.confirm("Beim Kontowechsel werden ungesendete Entwürfe im Forum verworfen. Fortfahren?")) return;
    try {
      await ensureSession();
      const otherId = [...ownerAccountIds].find((id) => id !== session.user.id);
      const other = linkedOwnerSessions()[otherId];
      if (!other) throw new Error("Bitte melde das andere Konto erneut an.");
      resetMember(false);
      await openMember(other);
      notice("Das Forum-Konto wurde gewechselt.");
    } catch (error) { notice(`Kontowechsel nicht möglich: ${error.message}`); }
  });

  $("#forum-signup").addEventListener("click", async () => {
    const form = $("#forum-auth-form");
    if (!form.reportValidity()) return;
    const name = $("#forum-display-name").value.trim();
    if (!name) { notice("Bitte wähle einen Anzeigenamen für dein Forum-Konto."); return; }
    if ($("#forum-password").value.length < 8) { notice("Bitte wähle ein Passwort mit mindestens acht Zeichen."); return; }
    try {
      notice("Konto wird erstellt …");
      const available = await request("/rest/v1/rpc/forum_nickname_available", {
        method: "POST", token: null, data: { target_name: name },
      });
      if (!available) {
        notice("Dieser Nickname ist bereits vergeben. Bitte wähle einen anderen.");
        return;
      }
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

  async function logout() {
    let linked = {};
    let linkedError = "";
    try { linked = linkedOwnerSessions(); }
    catch (error) { linkedError = ` Gespeicherte Konten konnten nicht gelesen werden: ${error.message}`; }
    let token = session?.access_token;
    if (!token) {
      try { token = readSession()?.access_token; }
      catch { /* The local session can still be removed if it is unreadable. */ }
    }
    let pushError = null;
    const linkedTokens = Object.values(linked)
      .filter((value) => value.user.id !== session?.user.id)
      .map((value) => value.access_token);
    try { await disablePush(session ? null : token, linkedTokens); }
    catch (error) { pushError = error; }
    token = session?.access_token || token;
    const removed = resetMember();
    try { localStorage.removeItem(ownerSessionsKey); }
    catch { linkedError += " Die gespeicherten Konten konnten nicht entfernt werden."; }
    const tokens = [token, ...Object.values(linked).filter((saved) => saved.user.id !== activeId).map((saved) => saved.access_token)].filter(Boolean);
    for (const savedToken of new Set(tokens)) {
      try { await request("/auth/v1/logout", { method: "POST", token: savedToken }); }
      catch (error) { linkedError += ` Eine serverseitige Abmeldung ist fehlgeschlagen: ${error.message}`; }
    }
    notice(`${removed ? "Du bist vom Forum abgemeldet." : "Die gespeicherte Anmeldung konnte nicht entfernt werden. Bitte lösche die Websitedaten im Browser."}${pushError ? ` Push konnte nicht vollständig deaktiviert werden: ${pushError.message}` : ""}${linkedError}`);
  }
  $("#forum-logout").addEventListener("click", logout);
  $("#forum-forget-session").addEventListener("click", logout);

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
    notice(session ? "Prüfe den Inhalt und wähle den gewünschten Kanal oder einen privaten Chat." : "Melde dich zuerst an. Deine Auswahl bleibt bis dahin in dieser geöffneten Seite.");
  });
  $("#forum-share-clear").addEventListener("click", () => { share = null; updateShare(); });

  $("#forum-post-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const body = $("#forum-post-body").value.trim();
    const file = $("#forum-post-media").files[0];
    if (!body && !file) { notice("Bitte gib eine Nachricht ein oder wähle eine Datei."); return; }
    if (share && !$("#forum-share-consent").checked) {
      notice("Bitte bestätige ausdrücklich, dass du den ausgewählten Inhalt öffentlich teilen möchtest.");
      return;
    }
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    const targetChannel = channel;
    const shared = share;
    submit.disabled = true;
    try {
      if (!await publishWithMedia(file, `im Kanal „${targetChannel}“ öffentlich`, (id) => id
        ? rpc("media_post", { target_channel: targetChannel, message_body: body, shared_content: shared, target_media: id })
        : api("/rest/v1/forum_posts", { method: "POST", data: { author_id: session.user.id, channel: targetChannel, body, attachment: shared } }))) return;
      if ($("#forum-post-body").value.trim() === body) $("#forum-post-body").value = "";
      if ($("#forum-post-media").files[0] === file) $("#forum-post-media").value = "";
      if (share === shared) { share = null; updateShare(); }
      notice("Dein Beitrag wurde veröffentlicht.");
      await loadPosts();
    } catch (error) {
      notice(`Beitrag konnte nicht veröffentlicht werden: ${error.message}`);
    } finally {
      submit.disabled = false;
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== sessionKey && event.key !== null) return;
    if (!profileSelected || guestMode) return;
    try {
      const saved = readSession();
      if (!saved) {
        if (session) { resetMember(false); notice("Du wurdest auf diesem Gerät vom Forum abgemeldet."); }
      } else if (session?.user.id === saved.user.id) {
        session = saved;
      } else {
        restoreMember(saved);
      }
    } catch (error) {
      notice(`Forum-Anmeldung konnte nicht gelesen werden: ${error.message}`);
    }
  });

  function restoreMember(saved) {
    openMember(saved, true).catch((error) => {
      try { $("#forum-forget-session").hidden = !readSession(); }
      catch { $("#forum-forget-session").hidden = false; }
      notice(`Forum-Anmeldung konnte nicht wiederhergestellt werden: ${error.message}`);
    });
  }

  window.addEventListener("mindfulme-profile", (event) => {
    profileSelected = true;
    guestMode = event.detail === "guest";
    for (const selector of ["#forum-logout", "#forum-open-private", "#forum-open-groups", "#forum-open-profile"]) {
      $(selector).hidden = guestMode;
    }
    if (guestMode) {
      resetMember(false);
      $("#forum-auth").hidden = true;
      $("#forum-member").hidden = false;
      $("#forum-welcome").textContent = "Gast Lara – Forum nur lesen";
      updateChannel();
      loadPosts().catch((error) => notice(`Forum konnte nicht geladen werden: ${error.message}`));
      return;
    }
    try {
      const saved = readSession();
      if (saved) restoreMember(saved);
    } catch (error) {
      $("#forum-forget-session").hidden = false;
      notice(`Forum-Anmeldung konnte nicht gelesen werden: ${error.message}`);
    }
  });

  window.setInterval(() => {
    if ((!session && !guestMode) || $("#view-forum").hidden || document.hidden || $("#forum-posts").contains(document.activeElement)) return;
    if (document.querySelector("#forum-channel-view:not([hidden]) .forum-media, #private-view:not([hidden]) .forum-media, #group-view:not([hidden]) .forum-media, #forum-channel-view:not([hidden]) [data-media-loading], #private-view:not([hidden]) [data-media-loading], #group-view:not([hidden]) [data-media-loading]")) return;
    if (profileMode || inboxMode) return;
    if (groupMode) {
      if ($("#group-view").contains(document.activeElement) && ["TEXTAREA", "INPUT", "SELECT"].includes(document.activeElement.tagName)) return;
      loadGroups().catch((error) => notice(`Gruppen konnten nicht aktualisiert werden: ${error.message}`));
    } else if (privateMode) {
      if ($("#private-view").contains(document.activeElement) && ["TEXTAREA", "INPUT"].includes(document.activeElement.tagName)) return;
      refreshPrivate().catch((error) => notice(`Private Chats konnten nicht aktualisiert werden: ${error.message}`));
    } else loadPosts().catch((error) => notice(`Beiträge konnten nicht aktualisiert werden: ${error.message}`));
  }, 15000);

  function updateInboxWhenVisible() {
    if (session && !guestMode && !document.hidden) {
      refreshInbox().catch((error) => notice(`Inbox konnte nicht aktualisiert werden: ${error.message}`));
    }
  }
  window.setInterval(updateInboxWhenVisible, 5000);
  document.addEventListener("visibilitychange", updateInboxWhenVisible);
})();
