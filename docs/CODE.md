# Where everything is

Your own car moves on your device at once. Twenty times a second its state goes to the room, which passes it on, drives the bots, counts laps and decides the finish. A race alone runs the same room inside the browser.

| Folder | What is in it |
| --- | --- |
| `shared/` | Runs on the server and in the browser: arenas and tracks, cars, physics (`physics/`), bots, race rules, rooms |
| `server/` | Web server, sockets, room list. `dev.js` is for development |
| `client/src/app/` | Start, connection (`net.js`), messages (`session.js`), the canvas (`theatre.js`), what is remembered (`state.js`) |
| `client/src/screens/` | Home, room, result, settings |
| `client/src/play/` | A race: your car, other cars, cameras, keys, touch, display |
| `client/src/render/` | Light, fog, light in the air (`volume.js`, `beams.js`), reflections, glow, drops on the lens, quality levels |
| `client/src/world/` | Ground, road, plants, weather, buildings, garage; one file per arena in `places/` |
| `client/src/cars/` | Loads the car models, paint and lamps |
| `client/src/effects/` | Smoke, spray, sparks, tyre marks |
| `client/src/sound/` | Plays the recordings; `clips.json` says where each one is |
| `tools/` | Makes the models, pictures and sounds; takes pictures; measures laps |
| `test/` | `*.test.js` run in Node, `browser/` runs in Chrome |

## Common changes

| To change | Edit |
| --- | --- |
| How a car drives | its numbers in `shared/cars.js`, then `node tools/laps.js` and `npm test` |
| The shape of a track | `shared/arenas.js` |
| How an arena looks | `client/src/world/places/<arena>.js`, then `node tools/world-photo.js <arena> 40,700` |
| The body of a car | `tools/cars/designs/<car>.js`, then the generator in `tools/cars/` |
| A sound | `tools/sound/clips.js` or `engines.js`, then `node tools/sounds-get.js` once and `node tools/sounds.js` |
| Music on the home page | `tools/music-sources.js`, then `node tools/music.js`, and the list in `client/src/sound/music.js` |
| The city | `client/src/world/city/`: `towers.js` (walls, rooms), `facades.js` (balconies, awnings), `street-things.js` (lanterns, machines) |
| Picture quality levels | `client/src/render/quality.js` |

## Conventions

- Metres, seconds, radians. Up is +y, a car's nose is +z. Left is positive for steering and for the distance from the middle of the road.
- Addresses inside the page are relative, so the game also works in a folder such as `/racing/`.
- Messages are short objects with a kind `k`; the list is at the top of `shared/room.js`.
