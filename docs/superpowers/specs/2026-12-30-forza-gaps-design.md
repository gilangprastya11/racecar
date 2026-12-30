# What the game lacks next to a big racing game

Asked for: "check the Forza files again, and what we can bring to fix what is poor or missing. A full scan."

The folder of Forza Horizon 2 was read for ideas only. Nothing is copied from it: no code, numbers, sounds, pictures or models.
Its settings, screens, effect lists and event names were compared with our code, and every map was driven and photographed.

## Findings

| Part | There | Here, before | Decision |
| --- | --- | --- | --- |
| Skills | 20 kinds in a chain with a multiplier; a crash loses it | nothing | build |
| Things to smash | fences, signs, bins, hay; each breaks in its own way | nothing on the road side moves | build |
| Rewind | yes, not against people | only "back on the road" | build, racing alone |
| People | crowds, flags, flares, camera flashes, confetti cannons | nobody anywhere | build |
| Before the start | several short films, name of the race, engines revving | one camera circle under the full display | build |
| Camera | separate movements for braking, landing, wind, hits from each side | one shake for everything | build |
| Vibration | controller, for hits, tyres, bumps, gears | none | build, phones too |
| Passing sounds | a rush of air for every car and large thing passed | none | build |
| Echo | open road, walls, tunnels | none | build |
| Records | best times, rivals, ghost, speed cameras | the best lap is forgotten after the race | build |
| Driver level | points after every race | none | build |
| End of the race | a clock for those still driving | the race stops without warning | build |
| Photo mode | yes | none | build |
| Dirt on the car | yes | always clean | build |
| Cars at the start | stand there | **fault:** the others blink and vanish after 3 seconds | fix |
| Changing weather and time of day | yes | fixed for each map | later: every map has one sky picture |
| Tag games (King, Infected) | yes | races only | later: a game of its own |
| Upgrades, painting your own designs, open world | yes | paint colours | not planned |

## Rules

- Skills, records and level belong to the device; the room does not need to know them. Rules in `shared/skills.js`, so they can be tested.
- Things to smash stand at the same places on every device (seeded), and every device lets all cars it sees knock them over. No messages.
- They cost little speed, so that hitting one is fun and never a punishment.
- Rewind works only when racing alone, where this device runs the race.
- `calm` (less motion) turns off the new camera movements, flashes and flares. Vibration has a switch.
- 60 pictures a second on the test computer; the low quality draws fewer people and pieces.
- Every new sound is a CC0 recording.
