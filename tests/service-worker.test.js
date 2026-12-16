"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

function worker(clients = []) {
  const handlers = {};
  const shown = [];
  const opened = [];
  const scope = "https://example.test/MindfulMe/";
  const self = {
    addEventListener: (type, handler) => { handlers[type] = handler; },
    registration: {
      scope,
      showNotification: async (title, options) => { shown.push({ title, options }); },
    },
    clients: {
      matchAll: async () => clients,
      openWindow: async (url) => { opened.push(url); },
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../service-worker.js"), "utf8"), { self, URL });
  return { handlers, shown, opened };
}

test("push shows only a fixed generic notification", async () => {
  const { handlers, shown } = worker();
  let task;
  handlers.push({
    get data() { throw new Error("Push content must not be used"); },
    waitUntil: (promise) => { task = promise; },
  });
  await task;
  assert.equal(shown[0].title, "MindfulMe");
  assert.equal(shown[0].options.body, "Neue Nachricht oder Anfrage");
});

test("click opens the inbox in a new app window when needed", async () => {
  const { handlers, opened } = worker();
  let task;
  let closed = false;
  handlers.notificationclick({
    notification: { close: () => { closed = true; } },
    waitUntil: (promise) => { task = promise; },
  });
  await task;
  assert.equal(closed, true);
  assert.equal(opened[0], "https://example.test/MindfulMe/?inbox=1");
});

test("click focuses an existing app window", async () => {
  let focused = false;
  let message;
  const client = {
    url: "https://example.test/MindfulMe/",
    postMessage: (value) => { message = value; },
    focus: async () => { focused = true; },
  };
  const { handlers, opened } = worker([client]);
  let task;
  handlers.notificationclick({
    notification: { close() {} },
    waitUntil: (promise) => { task = promise; },
  });
  await task;
  assert.equal(focused, true);
  assert.equal(message.type, "mindfulme-open-inbox");
  assert.equal(opened.length, 0);
});
