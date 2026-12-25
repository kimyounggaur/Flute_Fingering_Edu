"use strict";

const CACHE_VERSION = "flute-edu-v3.2.0";
const THREE_DIR = "./vendor/three-0.170.0";
const HAND_DIR = "./vendor/human-hands-0.1.0";
const APP_SHELL = [
  "./index.html",
  "./3d.html",
  "./quiz3d.mjs",
  "./audio3d.mjs",
  "./print3d.mjs",
  "./instruments3d.mjs",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  `${THREE_DIR}/three.module.min.js`,
  `${THREE_DIR}/addons/OrbitControls.js`,
  `${THREE_DIR}/addons/RoomEnvironment.js`,
  `${THREE_DIR}/addons/RoundedBoxGeometry.js`,
  `${HAND_DIR}/human-hands.js`,
  `${HAND_DIR}/flute-hands.json`
];
/* 도메인 루트 및 하위 경로에서 동일한 앱 셸을 쓴다. */
const scoped = path => new URL(path, self.registration.scope).href;
/* 다른 악기의 손 데이터는 처음 고를 때 받아 두고, 그 뒤에는 오프라인에서도 쓴다 */
const LAZY = ["alto", "piccolo", "bass"].map(id => scoped(`${HAND_DIR}/${id}-hands.json`));
const INDEX = scoped("./index.html");
const PAGE_KEYS = new Map([[scoped("./"), INDEX], [INDEX, INDEX], [scoped("./3d.html"), scoped("./3d.html")]]);

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_VERSION).then(cache => cache.addAll(APP_SHELL.map(scoped))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith("flute-edu-") && key !== CACHE_VERSION).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", event => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || request.method !== "GET") return;

  if (request.mode === "navigate"){
    const pageKey = PAGE_KEYS.get(url.origin + url.pathname);
    if (!pageKey) return;
    event.respondWith(
      fetch(request)
        .then(async response => {
          if (response.ok && pageKey){
            const cache = await caches.open(CACHE_VERSION);
            await cache.put(pageKey, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          return (await cache.match(pageKey)) || (await cache.match(INDEX));
        })
    );
    return;
  }

  if (LAZY.includes(url.origin + url.pathname)){
    event.respondWith(caches.open(CACHE_VERSION).then(async cache => {
      const cached = await cache.match(request, {ignoreSearch:true});
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(url.origin + url.pathname, response.clone());
      return response;
    }));
    return;
  }

  /* 앱 모듈·아이콘·매니페스트·라이브러리는 버전별 캐시 우선 */
  if (["./quiz3d.mjs","./audio3d.mjs","./print3d.mjs","./instruments3d.mjs"].some(file=>url.origin+url.pathname===scoped(file)) || url.href.startsWith(scoped("./icons/")) || url.href.startsWith(scoped("./vendor/")) || url.href.startsWith(scoped("./manifest.webmanifest"))){
    event.respondWith(caches.open(CACHE_VERSION).then(cache => cache.match(request, {ignoreSearch:true})).then(cached => cached || fetch(request)));
  }
});
