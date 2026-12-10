import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { CacheFirst, ExpirationPlugin, NetworkFirst, RangeRequestsPlugin, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ sameOrigin, url }) => sameOrigin && url.pathname === "/api/courses",
      handler: new NetworkFirst({
        cacheName: "brainly-courses-v1",
        networkTimeoutSeconds: 3,
        plugins: [new ExpirationPlugin({ maxEntries: 1, maxAgeSeconds: 60 * 60 * 24 * 30 })],
      }),
    },
    {
      matcher: ({ sameOrigin, url }) => sameOrigin && url.pathname === "/api/student/scores" && url.searchParams.has("studentId"),
      handler: new NetworkFirst({
        cacheName: "brainly-student-results-v1",
        networkTimeoutSeconds: 3,
        plugins: [new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 30 })],
      }),
    },
    {
      matcher: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith("/uploads/"),
      handler: new CacheFirst({
        cacheName: "brainly-course-documents-v1",
        plugins: [new RangeRequestsPlugin(), new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 * 90 })],
      }),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: "/~offline",
        matcher({ request }) {
          return request.destination === "document";
        },
      },
    ],
  },
});

serwist.addEventListeners();

self.addEventListener("message", (event: ExtendableMessageEvent) => {
  const message = event.data as { type?: string; urls?: unknown; studentId?: string } | null;
  if (message?.type === "CACHE_COURSE_RESOURCES" && Array.isArray(message.urls)) {
    const requestedUrls: unknown[] = message.urls;
    event.waitUntil((async () => {
      const cache = await caches.open("brainly-course-documents-v1");
      const urls = requestedUrls.filter((url): url is string => typeof url === "string" && url.startsWith("/uploads/"));
      for (const url of urls.slice(0, 50)) {
        try { await cache.add(new Request(url, { credentials: "same-origin" })); } catch { /* offline, unsupported range, or storage quota */ }
      }
    })());
  }
  if (message?.type === "CLEAR_STUDENT_CACHE" && message.studentId) {
    event.waitUntil((async () => {
      const cache = await caches.open("brainly-student-results-v1");
      const url = new URL("/api/student/scores", self.location.origin);
      url.searchParams.set("studentId", message.studentId!);
      await cache.delete(url.href);
    })());
  }
});
