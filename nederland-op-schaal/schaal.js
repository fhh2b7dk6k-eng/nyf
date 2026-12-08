// Heel Nederland op schaal
// Zie Kennis/Scrollschaal.md in de vault voor de uitleg van de twee formules.

const PX_PER_METER = 10;

const schaal = document.querySelector('[data-schaal]');
const liniaal = schaal.querySelector('[data-liniaal]');
const meetlijn = document.querySelector('[data-meetlijn]');
const meter = document.querySelector('[data-hoogtemeter]');
const meterWaarde = meter.querySelector('[data-hoogtemeter-waarde]');
const meterVolgende = meter.querySelector('[data-hoogtemeter-volgende]');

// 1. Data uit de HTML lezen
const punten = [...schaal.querySelectorAll('[data-hoogte]')].map((el) => ({
  el,
  hoogte: Number(el.dataset.hoogte),
  naam: el.querySelector('.punt__naam').textContent,
}));

const hoogtes = punten.map((p) => p.hoogte);
// Afronden op hele tientallen, zodat de streepjes van de liniaal precies op 10, 20, 30 … m vallen.
const MAX = Math.ceil((Math.max(...hoogtes) + 30) / 10) * 10;  // ruimte boven het hoogste punt
const MIN = Math.floor((Math.min(...hoogtes) - 40) / 10) * 10; // ruimte voor het label onder het laagste punt

// 2. De twee formules
const hoogteNaarY = (hoogte) => (MAX - hoogte) * PX_PER_METER;
const yNaarHoogte = (y) => MAX - y / PX_PER_METER;

// 3. Alles op zijn plek zetten
document.documentElement.classList.add('js');
schaal.style.setProperty('--schaal-hoogte', `${(MAX - MIN) * PX_PER_METER}px`);
schaal.style.setProperty('--nap-y', `${hoogteNaarY(0)}px`);
schaal.style.setProperty('--px-per-10m', `${10 * PX_PER_METER}px`);

for (const p of punten) {
  p.el.style.setProperty('--y', `${hoogteNaarY(p.hoogte)}px`);
  if (p.hoogte < 0) p.el.classList.add('punt--onder');
}

// Liniaal-labels om de 50 meter (0 m niet: NAP heeft een eigen punt)
for (let h = Math.ceil(MIN / 50) * 50; h <= MAX; h += 50) {
  if (h === 0) continue;
  const label = document.createElement('span');
  label.className = 'liniaal__label' + (h < 0 ? ' liniaal__label--onder' : '');
  label.textContent = `${h} m`;
  label.style.setProperty('--y', `${hoogteNaarY(h)}px`);
  liniaal.append(label);
}

// 4. Hoogtemeter
const getal = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 });

function update() {
  const rect = schaal.getBoundingClientRect();
  const midden = window.innerHeight / 2;
  const inBeeld = rect.top < midden && rect.bottom > midden;

  meter.hidden = !inBeeld;
  meetlijn.hidden = !inBeeld;
  if (!inBeeld) return;

  const hoogte = yNaarHoogte(midden - rect.top);
  const afgerond = Math.round(hoogte);
  meterWaarde.textContent = afgerond === 0 ? 'NAP' : `${getal.format(afgerond)} m`;

  // Het eerstvolgende punt onder je (punten staan in de HTML van hoog naar laag)
  const volgende = punten.find((p) => p.hoogte < hoogte - 0.5);
  meterVolgende.textContent = volgende
    ? `${volgende.naam}: nog ${getal.format(hoogte - volgende.hoogte)} m`
    : 'Je bent bij het laagste punt';
}

// Scroll-events vuren vaak; reken hooguit één keer per frame.
let gepland = false;
function plan() {
  if (gepland) return;
  gepland = true;
  requestAnimationFrame(() => {
    update();
    gepland = false;
  });
}

addEventListener('scroll', plan, { passive: true });
addEventListener('resize', plan);
update();
