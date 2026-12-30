import '@fontsource-variable/saira/wdth.css';
import '@fontsource-variable/saira/wdth-italic.css';
import '@fontsource-variable/archivo/wdth.css';
import './styles/base.css';
import './styles/garage.css';
import './styles/lobby.css';
import './styles/race.css';
import './styles/skills.css';
import './styles/timing.css';
import './styles/photo.css';
import './styles/finish.css';
import './styles/touch.css';
import { Net } from './app/net.js';
import { S, isTouch, paintFor, prefs } from './app/state.js';
import { openTheatre, showCar } from './app/theatre.js';
import { net } from './app/session.js';
import { dragToTurn } from './screens/car-picker.js';
import { home } from './screens/home.js';
import { loading } from './app/widgets.js';

document.body.classList.toggle('touch', isTouch());
try {
  openTheatre();
} catch (e) {
  console.error(e);
  document.body.classList.add('no-graphics');
}
dragToTurn(document.querySelector('canvas'));
document.fonts.load('italic 700 50px "Saira Variable"').then(() => showCar());
const pin = new URLSearchParams(location.search).get('pin')?.replace(/\D/g, '') ?? '',
  seat = Net.seat.get();
home(pin.length === 6 ? pin : '');
if (seat && seat.pin === pin) {
  // the page was opened again during a race: take the same place
  S.solo = false;
  net.enter({ k: 'join', pin, token: seat.token, name: prefs.name, car: prefs.car, paint: paintFor(prefs.car) });
}
loading(null);
if (import.meta.env.DEV) import('./app/dev.js');
