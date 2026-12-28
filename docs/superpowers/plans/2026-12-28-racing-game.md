# Racing game: build plan

> Execution: natively in one session (`superpowers:executing-plans`), as the user asked to build at once.

**Goal:** a multiplayer supercar race for 1 to 5 people in the browser, on PC and phone.

**Architecture:** `shared/` holds track geometry, car physics, bots, race rules and rooms, and runs in Node and in the browser. Every device drives its own car locally and sends its state 20 times a second; the server relays states, drives the bots, checks progress and owns countdown, laps and finishing order. Racing alone runs the same room inside the browser. `client/src/` draws and plays it. `tools/` builds cars, textures and sounds ahead of time.

**Tech stack:** Node 20+, three 0.188 (WebGLRenderer), Vite, ws, sirv, qrcode; tests with `node --test` and playwright-core driving the installed Chrome.

**Spec:** `docs/superpowers/specs/2026-12-28-racing-game-design.md`

## Global constraints

- At most 5 cars in a race and 5 people in a room. PIN of 6 digits.
- 5 cars: `wedge`, `strada`, `granturo`, `titan`, `volt`. 5 arenas: `neon`, `touge`, `cliffs`, `canyon`, `alps`.
- Units are metres, seconds, radians. +Y up. A car's nose points to +Z in its own frame.
- All file paths used by the page are relative, so the game works under `/racing/`.
- One readable file per feature, formatted with Prettier. Assets are CC0 or public domain and listed in `docs/CREDITS.md`.
- MengTo library: model-procedural-3d-cars, build-lens-raindrops, aaa-realism-persistence, build-japanese-driving-towns, build-mobile-threejs-games, optimize-threejs-games, test-playable-web-games.

## Review focus

1. Somebody's phone locks or loses wifi mid-race: the car keeps its place, they come back to the same car, others are not held up.
2. A car is stuck, turned round or off the road: it can always get back on the track within 2 seconds.
3. A slow device (15 frames a second) or a tab in the background: physics stays stable, no tunnelling through walls.
4. A device sends nonsense (NaN, teleports, a lap in 3 seconds): the race ignores it and other players see nothing odd.
5. The host leaves during the race, or everyone else does: the race still ends and somebody can start the next.

## Tasks

### 1. Track geometry — `shared/track.js`, `shared/arenas.js`, `test/track.test.js`
Produces `buildTrack(arena) → Track` with `length`, `samples`, `at(s) → {x,y,z,yaw,bank,grade,width}`, `locate(x,z,hint) → {s,lat,i}`, `height(s,lat)`, `curvature(s)`, `gridSlot(n)`.
Tests: every arena is a closed loop of 1.5–5 km; no two non-neighbouring road parts closer than their corridors; no turn tighter than the road's half width; `locate(at(s))` returns `s` within 0.5 m; grades below 14 %.

### 2. Car physics — `shared/cars.js`, `shared/physics/{car,tyres,engine,walls}.js`, `test/physics.test.js`
Produces `new CarBody(spec, track)`, `.step(dt, input)`, `.state()`, input `{steer,throttle,brake,hand}`.
Tests: each car reaches 100 km/h and top speed within its spec's range; stops from 100 km/h in 28–60 m; steady corner between 0.8 and 1.6 g; wet and snow give longer stops; handbrake turn slides and recovers without spinning when the wheel is released; full-speed hit on a wall never leaves the corridor, at 15 and 144 frames a second; NaN input is ignored.

### 3. Bots and race — `shared/bots.js`, `shared/race.js`, `test/race.test.js`
Produces `new Race({track,laps,entries})`, `.step(dt)`, `.report(id,state)`, `.snapshot()`, `.standings()`, `.flush()` events `count,go,lap,finish,over`.
Tests: bots finish every arena without getting stuck; a teleport or lap skip is not counted; race ends 30 s after the first finisher at the latest when others are idle; standings order by progress.

### 4. Rooms and server — `shared/room.js`, `server/*.js`, `test/server.test.js`
Same protocol idea as Tennis Yuk (`host, join, check, me, cfg, start, lobby, kick, leave`), plus `st` for car states.
Tests: PIN join, sixth person refused, reconnect with token keeps the car, host handover, bad messages ignored, bots fill to 5.

### 5. Car models — `tools/cars/*.js` → `client/public/assets/cars/*.glb`
A smooth body lofted from measured sections, then cut with implicit shapes (arches, glass, lamps, shut lines, intakes) that keep the original normals; wheels, brakes, cockpit, wings, lamps; baked ambient occlusion; a lighter version for phones.
Check: pictures from front, side, rear and chase camera in the real renderer, reviewed by eye against the silhouettes in the spec.

### 6. Renderer — `client/src/render/*.js`
Sky and environment light, sun shadow, height fog, planar reflection for the wet road, live reflections on paint, bloom, light shafts, speed blur, lens drops, colour grading, automatic quality.

### 7. Arenas — `client/src/world/*.js`, `client/src/world/places/<arena>.js`
Road, kerbs, barriers, terrain, plants, buildings, signs, weather. Check: pictures along each lap, reviewed by eye.

### 8. Play — `client/src/play/*.js`, `client/src/input/*.js`, `client/src/hud/*.js`
Local car, smooth remote cars, contacts, cameras, keyboard, touch, gamepad, HUD, minimap, results.

### 9. Screens — `client/src/screens/*.js`, `client/src/styles/*.css`
Garage home, join, lobby with PIN and QR, pickers, menu, settings.

### 10. Effects and sound — `client/src/effects/*.js`, `client/src/sound/*.js`, `tools/sounds.js`
Smoke, dust, snow, spray, skid marks, sparks, exhaust flames; engine per car, tyres, wind, hits, places.

### 11. Whole-game tests — `test/e2e-*.js`
Real Chrome: five devices in one race (PC and phone sizes), drop and return, race alone in every arena with every car, buttons reachable, no console errors, frame times per arena. Independent parts run side by side.

### 12. Review and hand over
One review of the whole branch, `README.md`, `docs/CODE.md`, `docs/CREDITS.md`.
