# Where everything is

Your own car moves on your device at once. Twenty times a second its state goes to the room, which passes it on, drives the bots, counts laps and decides the finish. A race alone runs the same room inside the browser.

| Folder | What is in it |
| --- | --- |
| `shared/` | Runs on the server and in the browser: arenas and tracks, cars, physics (`physics/`), bots, race rules, rooms, skills, speed traps, going back in time |
| `server/` | Web server, sockets, room list. `dev.js` is for development |
| `client/src/app/` | Start, connection (`net.js`), messages (`session.js`), the canvas (`theatre.js`), what is remembered (`state.js`, `records.js`) |
| `client/src/screens/` | Home, room, result, settings |
| `client/src/play/` | A race: your car, other cars, cameras, keys, touch, display, skills (`skill-show.js`), the film before the start, the ghost, `rewind.js`, `photo.js` |
| `client/src/render/` | Light, fog, light in the air (`volume.js`, `beams.js`), reflections, glow, drops on the lens, quality levels |
| `client/src/world/` | Ground, road, plants, weather, buildings, garage; one file per arena in `places/` |
| `client/src/world/crowd/` | The people: where they stand (`places.js`), how they move (`people.js`), stands, flags, camera flashes |
| `client/src/world/loose/` | Things that can be knocked over: kinds, places, how they fly and break |
| `client/src/world/toy/` | What the toy-sized arenas are made of: plastic track, rooms, the cat, toys, garden flowers, models of furniture |
| `client/src/cars/` | Loads the car models, paint, lamps, dirt and scratches (`wear.js`) |
| `client/src/effects/` | Smoke, spray, sparks, flying bits, tyre marks, the driving line |
| `client/src/sound/` | Plays the recordings; `clips.json` says where each one is |
| `tools/` | Makes the models, pictures and sounds; takes pictures; measures laps |
| `test/` | `*.test.js` run in Node, `browser/` runs in Chrome |

## Common changes

| To change | Edit |
| --- | --- |
| How a car drives | its numbers in `shared/cars.js`, then `node tools/laps.js` and `npm test` |
| The shape of a track | `shared/arenas.js`, and `shared/toy-arenas.js` for the three toy tracks |
| How an arena looks | `client/src/world/places/<arena>.js`, then `node tools/world-photo.js <arena> 40,700` |
| Furniture on a toy track | its file in `places/`, then `node tools/blocked.js` finds things that stand in the road |
| The body of a car | `tools/cars/designs/<car>.js`, then the generator in `tools/cars/` |
| A sound | `tools/sound/clips.js` or `engines.js`, then `node tools/sounds-get.js` once and `node tools/sounds.js` |
| What a skill is worth | `shared/skills.js` |
| What stands beside the road to smash | `client/src/world/loose/kinds.js` and `layout.js`; look with `node tools/loose-photo.js` |
| The people | `tools/people/cast.js` (faces, clothes), then `node tools/people/build.js`; look at `dev/people.html` |
| Music on the home page | `tools/music-sources.js`, then `node tools/music.js`, and the list in `client/src/sound/music.js` |
| The city | `client/src/world/city/`: `towers.js` (walls, rooms), `facades.js` (balconies, awnings), `street-things.js` (lanterns, machines) |
| Speed of the picture | `node tools/world-cost.js <arena> 20` shows what costs most |
| Picture quality levels | `client/src/render/quality.js` |

## Conventions

- Metres, seconds, radians. Up is +y, a car's nose is +z. Left is positive for steering and for the distance from the middle of the road.
- In the toy arenas the cars keep their size and the house is 32 times too big (`SCALE` in `client/src/world/toy/things.js`).
- Roads may cross on a bridge, so give `track.locate` the height too.
- Addresses inside the page are relative, so the game also works in a folder such as `/racing/`.
- Messages are short objects with a kind `k`; the list is at the top of `shared/room.js`.
