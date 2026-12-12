'use strict';
const CACHE='lernkompass-v15-local-ai';
const SHELL=['./','./index.html','./local-ai.html','./manifest.webmanifest','./assets/icon-192.png','./assets/icon-512.png','./assets/apple-touch-icon.png'];
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(SHELL);await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith('lernkompass-')&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim()})()));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);if(u.origin!==self.location.origin)return;if(r.mode==='navigate'){e.respondWith((async()=>{try{const n=await fetch(r);if(n.ok){const c=await caches.open(CACHE);await c.put('./local-ai.html',n.clone())}return n}catch{return(await caches.match('./index.html'))||new Response('LernKompass ist offline.',{status:503})}})());return}e.respondWith((async()=>{const c=await caches.match(r);if(c)return c;const n=await fetch(r);if(n.ok){const cache=await caches.open(CACHE);await cache.put(r,n.clone())}return n})())});
