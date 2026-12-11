const CACHE = "opentill-v2"

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(["./", "./index.html"])),
  )
  self.skipWaiting()
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  )
})

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return
  event.respondWith(networkFirst(event.request))
})

async function networkFirst(request) {
  const cache = await caches.open(CACHE)
  try {
    const response = await fetch(request)
    if (response.ok) cache.put(request, response.clone())
    return response
  } catch {
    const cached = await cache.match(request)
    if (cached) return cached
    if (request.mode === "navigate") {
      return (
        (await cache.match("./index.html")) ||
        (await cache.match("/index.html")) ||
        (await cache.match("./")) ||
        new Response("Open this till once while online so it can be saved on the device.", {
          status: 503,
          headers: { "content-type": "text/plain" },
        })
      )
    }
    return new Response("", { status: 503 })
  }
}
