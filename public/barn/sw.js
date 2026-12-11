/** Cache ONLY public app shell files. Never cache sessions, school APIs or private responses. */
const CACHE='skoleuka-child-shell-v70';
const FILES=['/barn/','/barn/index.html','/barn/child.css','/barn/child-app-v4-3.css','/barn/child-dashboard-core.mjs','/barn/child-quiz-studio.css','/barn/child.mjs',
 '/barn/child-adventure.css','/barn/child-adventure.css?v=expedition53b','/barn/child.mjs?v=expedition53b','/barn/child-adventure.mjs?v=expedition53b','/barn/companion-idle.css','/barn/companion-idle-motion.mjs','/barn/companion-frame-motion.mjs','/barn/child-adventure.mjs','/barn/child-adventure-core.mjs','/barn/expedition-core.mjs','/barn/expedition-art.mjs','/barn/expedition-content.mjs','/barn/expedition-content.mjs?v=expedition53b','/barn/expedition-core.mjs?v=expedition53b','/barn/expedition-art.mjs?v=expedition53b','/barn/companion-art.mjs','/barn/room-scene-art.mjs','/barn/room-rewards-core.mjs','/barn/room-collection.mjs','/barn/room-layout.mjs','/barn/room-treasure-art.mjs','/barn/companion-evolution-art.mjs','/barn/adventure-art.mjs','/barn/companion-bonus-core.mjs','/barn/companion-characters.mjs','/barn/companion-feedback.mjs',
 '/barn/content-categories.css','/shared/content-categories.mjs',
 '/mobile-keyboard.css','/mobile-keyboard.mjs',
 '/shared/school-weather.css','/shared/school-weather-ui.mjs',
 '/barn/manifest.webmanifest','/brand/skoleuka-icon-v5.svg',
 '/brand/skoleuka-brand.css','/brand/skoleuka-wordmark-v5.svg','/brand/skoleuka-v5-192.png','/brand/skoleuka-v5-512.png',
 '/site-config.mjs','/shared/calendar.mjs','/shared/family-core.mjs',
 '/shared/selection.mjs','/shared/homework-view.mjs','/shared/homework-card-groups.mjs','/shared/family-activities.mjs',
 '/barn/child-learning.mjs','/barn/child-quiz.mjs','/barn/quiz-companion-core.mjs','/barn/child-helper.mjs','/barn/child-helper-voice.mjs',
 '/shared/word-quiz-core.mjs','/shared/word-quiz-audio.mjs','/shared/word-practice-core.mjs',
 '/shared/homework-help-eligibility.mjs','/shared/plan-display.mjs',
 '/shared/day-view.mjs','/shared/group-scope.mjs',
 '/barn/child-progress.mjs','/shared/task-fingerprint.mjs',
 '/shared/packing-fingerprint.mjs','/shared/family-homework-schedule.mjs'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES))
 .then(()=>self.skipWaiting()).catch(()=>{}));});
self.addEventListener('activate',event=>{event.waitUntil(
 caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE&&key.startsWith('skoleuka-child-'))
  .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
 // Pairing credentials, all API responses and document requests must be network-only.
 if(url.pathname.startsWith('/api/')||url.pathname.startsWith('/.netlify/'))return;
 const avatar=/^\/barn\/avatar-assets\/(birk|luna|flamme|pixel)-(0[1-9]|1[0-2])\.webp$/.test(url.pathname);
 const motion=/^\/barn\/avatar-motion\/(birk|luna|flamme|pixel)-(0[1-9]|1[0-2])\.webp$/.test(url.pathname);
 const room=/^\/barn\/room-assets\/room-(birk|luna|flamme|pixel)(-mobile)?\.webp$/.test(url.pathname);
 // Only known public asset versions may use query-bearing cache keys. Never cache demo or pairing URLs.
 const expeditionAsset=['/barn/child.mjs','/barn/child-adventure.mjs','/barn/child-adventure.css','/barn/expedition-core.mjs','/barn/expedition-art.mjs','/barn/expedition-content.mjs'].includes(url.pathname)&&url.search==='?v=expedition53b';
 if(url.search&&!expeditionAsset&&!(motion&&/^\?v=\d{8}$/.test(url.search)))return;
 if(!FILES.includes(url.pathname)&&!avatar&&!motion&&!room)return;
 event.respondWith(fetch(event.request,motion?{cache:'no-cache'}:undefined).then(async response=>{
  if(response.ok){const cache=await caches.open(CACHE);await cache.put(event.request,response.clone());}
  return response;
 }).catch(()=>caches.match(event.request)));
});
