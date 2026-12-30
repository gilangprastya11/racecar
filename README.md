# Apex Five

Supercar racing in the browser for up to five people. One person creates a room, the others join with a six-digit PIN, a link or a QR code. Bots fill empty places, and you can race alone.

**Play it: https://game.brainmelter.org/racecar/**

![Racing through the rain on Neon Mile](docs/pictures/neon.jpg)

## Eight tracks

Five for full-size supercars:

| | |
| --- | --- |
| ![Neon Mile](docs/pictures/neon.jpg) **Neon Mile**, a city at night in heavy rain | ![Maple Pass](docs/pictures/touge.jpg) **Maple Pass**, a mountain road in autumn |
| ![Costa Alta](docs/pictures/cliffs.jpg) **Costa Alta**, cliffs above the sea | ![Red Canyon](docs/pictures/canyon.jpg) **Red Canyon**, desert dust at golden hour |
| ![Aurora Ridge](docs/pictures/alps.jpg) **Aurora Ridge**, snow under northern lights | |

And three where the cars are toys:

| | |
| --- | --- |
| ![Backyard Dash](docs/pictures/garden.jpg) **Backyard Dash**, a muddy garden path between giant flowers | ![Living Room GP](docs/pictures/lounge.jpg) **Living Room GP**, under the sofa and over the coffee table, watched by the cat |
| ![Pocket 4WD Cup](docs/pictures/circuit.jpg) **Pocket 4WD Cup**, a plastic circuit with a bridge in a toy workshop at night | |

The road is different on each: wet tarmac slides, snow slides more, and sand beside the road slows you down. On the toy tracks, striped pads push you, and the raised edges of the plastic lead you back.

People watch from stands and beside the road, and what stands on the verge can be smashed.

![The crowd at Costa Alta, taken with the photo mode](docs/pictures/crowd.jpg)

## Five cars

| Car | Engine | Character |
| --- | --- | --- |
| Vantora GT-S | V12 | 1980s wedge, loves to drift |
| Corsari Strada | V10 | grips best in corners |
| Aurelio 812 Lungo | V12 in front | long nose, wide slides |
| Ravager W16 | W16, four turbos | highest top speed |
| Ion Kestrel | four electric motors | fastest away from the line |

## Run it

Needs Node 20 or newer.

    npm install
    npm run build
    npm start

Open http://localhost:3000.

| Where your friends are | What to do |
| --- | --- |
| Same wifi | They scan the QR code in the room. If Windows asks, allow Node through the firewall on private networks. |
| Anywhere else | Run the game on a server that supports WebSockets, one instance, and set `PUBLIC_URL` to its address. Set `TRUST_PROXY=1` only behind a proxy you trust. |

## Controls

| | Keyboard | Gamepad | Phone |
| --- | --- | --- | --- |
| Steer | A D or left right | left stick | slide the left thumb |
| Gas, brake | W S or up down | right, left trigger | gas by itself, brake button |
| Handbrake | Space | A | curved arrow |
| Camera | C | Y | camera button |
| Back on the road | R | X | round arrow |
| Go back in time (racing alone) | hold T | hold D-pad down | hold the two arrows |
| Look back | Q | left bumper | |
| Horn | H | B | |
| Menu | Esc | Start | menu button |

To drift, steer into a corner, pull the handbrake for a moment and keep the gas down: the car slides round the bend. Steer more or less to change the angle, and let go of the steering to straighten. Driving close behind another car makes you faster.

**Skills** give points: drift, drive clean, stay close behind somebody, pass them, jump, or smash what stands beside the road. Skills in a row multiply each other; a hard crash loses the points that are still open. Points raise your level. Your best laps, speed-trap speeds and level stay on your device, and in a race alone a ghost shows your best lap.

**Take a photo** is in the menu when you race alone: the race stands still, you move the camera, choose a look and save the picture.

**Help for the driver** is in the menu, also during a race, each kind by itself. *Steering help* keeps the car steady (*Easy* also follows the road and always brakes, for small children; *Little* leaves most of it to you). *Brake for corners* is automatic until you choose to do it yourself; a red light at the speed shows when the car brakes for you. The *driving line* on the road is blue where your speed is fine, yellow where it is quick, and red where you must brake.

Music plays outside the race; it starts with your first press, and the buttons at the top right skip a track or turn it off. Settings also has the volume of both, picture quality, less camera motion, vibration, the ghost, a gas pedal for phones, and arrow buttons for steering.

## For developers

`docs/CODE.md` explains where everything is. `npm test` checks physics, tracks, races and rooms; `npm run test:e2e` plays the game in Chrome on PC and phone sizes. Sources and licences are in `docs/CREDITS.md`.
