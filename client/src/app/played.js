// On game.brainmelter.org: tells the page once per browser that somebody played. All games there share one number.
const KEY = 'brainmelter.played';
let told = false;

export async function played() {
  if (told || location.hostname !== 'game.brainmelter.org') return;
  told = true;
  try {
    if (localStorage.getItem(KEY)) return;
    const answer = await fetch('/players', { method: 'POST' });
    if (answer.ok) localStorage.setItem(KEY, '1');
  } catch {
    /* offline or no storage: the game goes on */
  }
}
