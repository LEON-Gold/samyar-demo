// This worker does two things and stores one page:
// 1. when a page cannot be opened because the server is not reachable (no Wi-Fi, server restarting), a Persian page that tries again by
//    itself is shown in place of the browser's own error page. No other page is kept, no API answer, no file.
// 2. it shows the notices that SAMYAR sends to this device while no page is open (src/modules/push), and opens the right page on a tap.
// To take it away one day, publish a sw.js that calls registration.unregister().
const PAGE = "/offline.html", STORE = "samyar-offline-1";

self.addEventListener("install", e => e.waitUntil(caches.open(STORE).then(c => c.add(new Request(PAGE, { cache: "reload" }))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith("samyar-offline-") && k !== STORE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.mode !== "navigate" || r.method !== "GET" || new URL(r.url).pathname.startsWith("/api/")) return;
  const away = answer => caches.match(PAGE).then(p => p ?? answer ?? Response.error());
  e.respondWith(fetch(r).then(a => ([502, 503, 504].includes(a.status) ? away(a) : a), () => away()));   // 502–504: the gateway is up, the app behind it is not
});

// ---------- notices: { t title, b body, u page, g tag, c a call } ----------
const inApp = c => !/^\/(login|join|waiting|new-password|design)(\/|$)/.test(new URL(c.url).pathname);
const pages = () => self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => l.filter(inApp));
// a page in front already tells the person. Safari takes the permission away from a site that receives a notice and shows none: there it is always shown.
const maySkip = () => /Chrome\/|Firefox\//.test(self.navigator?.userAgent ?? "");

async function show(n) {
  if (maySkip() && (await pages()).some(c => c.focused && c.visibilityState === "visible")) return;
  const tag = n.g || "samyar";
  await self.registration.showNotification(n.t || "سام‌یار", { body: n.b || "", tag, renotify: true, dir: "rtl", lang: "fa", icon: "/icon-180.png", badge: "/badge-96.png", data: { u: n.u, c: !!n.c },
    ...(n.c ? { requireInteraction: true, vibrate: [400, 200, 400, 200, 400] } : {}) });
  if (!n.c) return;
  await new Promise(r => setTimeout(r, 40_000));   // it has stopped ringing by then
  for (const x of await self.registration.getNotifications({ tag })) if (x.data?.c) x.close();
}
self.addEventListener("push", e => {
  let n = {}; try { n = e.data?.json() ?? {}; } catch { /* a notice that cannot be read is still announced */ }
  e.waitUntil(show(n));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const d = e.notification.data ?? {}, to = new URL(typeof d.u === "string" ? d.u : "/notifications", self.location.origin);
  const u = to.origin === self.location.origin ? to.pathname + to.search + to.hash : "/notifications";
  e.waitUntil(pages().then(async list => {
    const c = list.find(x => x.focused) ?? list.find(x => x.visibilityState === "visible") ?? list[0];
    if (!c) return self.clients.openWindow(u);
    await c.focus();
    if (!d.c) c.postMessage({ go: u });   // a call rings on whatever page is open
  }));
});

// the browser has changed this device's address by itself
self.addEventListener("pushsubscriptionchange", e => e.waitUntil((async () => {
  const { key, on } = await (await fetch("/api/push")).json();
  if (!on) return;   // nobody is signed in here, or notices are off
  const s = await self.registration.pushManager.getSubscription() ?? await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(s) });
})().catch(() => {})));
