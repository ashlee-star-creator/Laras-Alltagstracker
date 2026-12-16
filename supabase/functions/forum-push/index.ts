import { withSupabase } from "npm:@supabase/server@1.10.0";
import * as webpush from "npm:web-push@4.0.0";

type PushTarget = { endpoint: string; p256dh: string; auth_secret: string };

function isPushTarget(value: unknown): value is PushTarget {
  if (!value || typeof value !== "object") return false;
  const target = value as Record<string, unknown>;
  if (typeof target.endpoint !== "string" || typeof target.p256dh !== "string" || typeof target.auth_secret !== "string") return false;
  try {
    const url = new URL(target.endpoint);
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && (url.hostname === "fcm.googleapis.com"
        || url.hostname === "updates.push.services.mozilla.com"
        || /^[a-z0-9-]+[.]push[.]apple[.]com$/.test(url.hostname));
  } catch {
    return false;
  }
}

Deno.serve(withSupabase({ auth: "secret" }, async (request, ctx) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  let event: unknown;
  try {
    event = await request.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  if (!event || typeof event !== "object") return new Response("Invalid webhook", { status: 400 });
  const webhook = event as Record<string, unknown>;
  if (webhook.type !== "INSERT" || webhook.schema !== "public" || webhook.table !== "forum_notifications"
    || !webhook.record || typeof webhook.record !== "object") {
    return new Response("Invalid webhook", { status: 400 });
  }
  const notificationId = (webhook.record as Record<string, unknown>).id;
  if (typeof notificationId !== "number" || !Number.isSafeInteger(notificationId) || notificationId < 1) {
    return new Response("Invalid notification", { status: 400 });
  }
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  if (!publicKey || !privateKey) {
    console.error("VAPID keys are not configured.");
    return new Response("Push is not configured", { status: 500 });
  }
  const { data, error } = await ctx.supabaseAdmin.rpc("forum_push_targets", { notification_id: notificationId });
  if (error || !Array.isArray(data)) {
    console.error("Push targets could not be loaded:", error?.message);
    return new Response("Could not load targets", { status: 500 });
  }
  let failed = false;
  for (const target of data) {
    if (!isPushTarget(target)) {
      console.error("Invalid push target returned by the database.");
      failed = true;
      continue;
    }
    try {
      await webpush.sendNotification(
        { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth_secret } },
        null,
        { TTL: 3600, vapidDetails: {
          subject: "https://ashlee-star-creator.github.io/Laras-Alltagstracker/",
          publicKey,
          privateKey,
        } },
      );
    } catch (sendError) {
      const status = sendError && typeof sendError === "object" && "statusCode" in sendError
        ? sendError.statusCode : undefined;
      if (status === 404 || status === 410) {
        const { error: removeError } = await ctx.supabaseAdmin.rpc("forum_push_remove_expired", {
          target_endpoint: target.endpoint,
          expected_key: target.p256dh,
        });
        if (removeError) {
          console.error("Expired push subscription could not be removed:", removeError.message);
          failed = true;
        }
      } else {
        console.error("Push delivery failed:", typeof status === "number" ? `HTTP ${status}` : "network or configuration error");
        failed = true;
      }
    }
  }
  return new Response(failed ? "Some deliveries failed" : "OK", { status: failed ? 503 : 200 });
}));
