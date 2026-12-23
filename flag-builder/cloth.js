// A flag that hangs like cloth and can wave.
//
// How it works: the flag is cut into vertical strips. Every strip moves up or down along a sine wave
// and is slanted (sheared) so that its right edge ends exactly where the next strip begins. That way
// straight strips together look like one smooth, curved piece of cloth. The pole side never moves.
import { flagShapes, FLAG_W as W, FLAG_H as H } from './flag.js';

const STRIPS = 20;
const STEP = W / STRIPS;
const REST = 5; // height of the folds when the flag hangs still (flag units, the flag is 200 high)
const ROOM = 14; // empty space above and below, so a wave never leaves the picture
const WAVES = 1.1; // how many waves fit in the width of the flag
const REST_PHASE = 0.15; // which part of the wave you see when it hangs still
let uid = 0;

export function clothSVG(flag, label) {
  const id = `cloth-${++uid}`;
  const strips = Array.from({ length: STRIPS }, (_, i) => {
    // A bit wider than needed: otherwise thin lines show between the strips
    const box = `x="${i * STEP}" y="0" width="${Math.min(STEP + 2, W - i * STEP)}" height="${H}"`;
    return `<g data-strip><clipPath id="${id}-${i}"><rect ${box}/></clipPath>
      <use href="#${id}" clip-path="url(#${id}-${i})"/></g>`;
  }).join('');
  // Light and shadow lie over the whole flag as one gradient, so you don't see where the strips meet
  const stops = Array.from({ length: STRIPS }, (_, i) => `<stop offset="${(i + 0.5) / STRIPS}"/>`).join('');
  return `<svg class="cloth" viewBox="0 ${-ROOM} ${W} ${H + 2 * ROOM}" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">
    <defs><g id="${id}">${flagShapes(flag)}</g>
    <linearGradient id="${id}-shade" gradientUnits="userSpaceOnUse" x1="0" x2="${W}" y1="0" y2="0">${stops}</linearGradient></defs>
    ${strips}<path class="cloth__edge" fill="url(#${id}-shade)" data-edge/></svg>`;
}

// Puts the strips in one position of the wave.
function pose(svg, height, phase) {
  // The further from the pole, the more it moves
  const y = (x) => height * (x / W) * Math.sin(2 * Math.PI * ((x / W) * WAVES - phase));
  const top = [];
  const stops = svg.querySelectorAll('stop');
  svg.querySelectorAll('[data-strip]').forEach((strip, i) => {
    const x = i * STEP;
    const slope = (y(x + STEP) - y(x)) / STEP;
    strip.setAttribute('transform', `matrix(1 ${slope.toFixed(4)} 0 1 0 ${(y(x) - slope * x).toFixed(2)})`);
    // Light on one side of a fold, shadow on the other
    stops[i].setAttribute('stop-color', slope > 0 ? '#000' : '#fff');
    stops[i].setAttribute('stop-opacity', Math.min(0.25, Math.abs(slope) * 0.9).toFixed(3));
    top.push([x, y(x)]);
  });
  top.push([W, y(W)]);
  const bottom = top.map(([x, dy]) => [x, dy + H]).reverse();
  svg.querySelector('[data-edge]').setAttribute(
    'd',
    `M${[...top, ...bottom].map(([x, dy]) => `${x} ${dy.toFixed(1)}`).join('L')}Z`,
  );
}

// Draws the flag in `box`. With wave > 0 it waves for `ms` and then hangs still again.
export function hangFlag(box, flag, label, { wave = 0, ms = 3000 } = {}) {
  box.innerHTML = clothSVG(flag, label);
  const svg = box.firstElementChild;
  pose(svg, REST, REST_PHASE);
  if (!wave) return;

  const start = performance.now();
  const frame = (now) => {
    if (!svg.isConnected) return; // a newer flag took its place
    const p = Math.min(1, Math.max(0, (now - start) / ms));
    // Starts and ends at rest: the height swells and fades, three whole waves pass by, slower and slower
    const height = REST + wave * Math.sin(Math.PI * Math.sqrt(p));
    pose(svg, height, REST_PHASE + 3 * (1 - (1 - p) ** 2));
    if (p < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
