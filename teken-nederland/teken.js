// Teken Nederland: tekenen, onthullen en de uitslag tonen.
// Alle punten staan in kaarteenheden (de viewBox van de SVG), niet in pixels. Daardoor blijft
// je tekening kloppen als het venster van grootte verandert.

import { maakPad, omvang, ringenUitPad, verdeel, vereenvoudig, verzacht } from "./lijn.js";
import { cirkel, vergelijk } from "./score.js";

const TIK = 6;            // schermpixels: wie minder beweegt, plaatst een punt; wie meer beweegt, tekent
const PUNTAFSTAND = 3;    // schermpixels tussen twee punten voordat we de lijn verzachten
const FIJN = 0.6;         // schermpixels: zoveel mag een getekende lijn afwijken na het vereenvoudigen
const STAP = 50;          // kaarteenheden per pijltjestoets
const GROTE_STAP = 250;   // idem, met Shift
const MINIMAAL = 0.01;    // deel van het tekenvlak dat een tekening minstens moet vullen
const MARGE = 60;         // kaarteenheden rond alles wat je bij de uitslag ziet
const KLEINSTE_ZOOM = 0.6; // een heel lange tekening mag het land niet piepklein maken
const BESTE = "teken-nederland-beste";

// De onthulling, in ms: tekening naar zijn plek, omtrek schuift eroverheen, vlakken verschijnen
const PLAATSEN = 600;
const SCHUIVEN = 1000;
const KLEUREN = 400;

const $ = (id) => document.getElementById(id);
const canvas = $("tekenvlak");
const ctx = canvas.getContext("2d");
const omtrek = $("omtrek");
const { width: BREED, height: HOOG } = omtrek.viewBox.baseVal;
const land = ringenUitPad($("land").getAttribute("d"));
const paden = {
  land: new Path2D($("land").getAttribute("d")),
  wadden: new Path2D($("wadden").getAttribute("d")),
  water: new Path2D($("water").getAttribute("d")),
};
const stijl = getComputedStyle(document.documentElement);
const kleur = (naam) => stijl.getPropertyValue(`--${naam}`).trim();
const INKT = kleur("inkt");
const minderBeweging = matchMedia("(prefers-reduced-motion: reduce)");

// ---------- State ----------

let stappen = [];      // elke stap is een lijst punten: één punt (klik) of een getekende lijn
let gewist = null;     // de stappen van vóór Opnieuw, zodat je dat ongedaan kunt maken
let bezig = null;      // de lijn die je nu tekent: { pointerId, punten }
let cursor = null;     // de stip voor het toetsenbord
let onthulling = null; // null tijdens het tekenen, anders { plaatsing, beeld, pad, start, tijd }

const alleLijnen = () => (bezig ? [...stappen, bezig.punten] : stappen);

// ---------- Canvas: scherp op elk scherm ----------

let pixelsPerEenheid = 1; // schermpixels (CSS) per kaarteenheid

function pasMaatAan() {
  const { clientWidth } = canvas;
  if (!clientWidth) return;
  // Een scherm met devicePixelRatio 2 heeft 2 x 2 echte pixels per CSS-pixel. Het canvas krijgt
  // zoveel echte pixels; de CSS bepaalt hoe groot hij eruitziet.
  const dichtheid = window.devicePixelRatio || 1;
  canvas.width = Math.round(clientWidth * dichtheid);
  canvas.height = Math.round((clientWidth * HOOG / BREED) * dichtheid);
  pixelsPerEenheid = clientWidth / BREED;
  teken();
}

let ingepland = false;
function plan() { // hooguit één keer per beeldje tekenen, hoeveel pointer events er ook komen
  if (ingepland) return;
  ingepland = true;
  requestAnimationFrame(() => {
    ingepland = false;
    teken();
  });
}

function teken() {
  const k = canvas.width / BREED;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(k, 0, 0, k, 0, 0); // vanaf hier tekenen we in kaarteenheden
  ctx.lineJoin = ctx.lineCap = "round";
  zoom = 1;
  if (onthulling) tekenOnthulling(k);
  else tekenTekening();
}

let zoom = 1; // alleen tijdens de onthulling kleiner dan 1
const px = (aantal) => aantal / (pixelsPerEenheid * zoom); // schermpixels -> kaarteenheden

function lijn(dikte, streep = []) {
  ctx.strokeStyle = INKT;
  ctx.lineWidth = px(dikte);
  ctx.setLineDash(streep.map(px));
}

function stip([x, y], straal, vulling) {
  ctx.beginPath();
  ctx.arc(x, y, px(straal), 0, 2 * Math.PI);
  ctx.fillStyle = vulling;
  ctx.fill();
  lijn(2);
  ctx.stroke();
}

function tekenTekening() {
  const lijnen = alleLijnen();
  const punten = lijnen.flat();

  if (punten.length > 1) {
    ctx.beginPath();
    punten.forEach(([x, y]) => ctx.lineTo(x, y)); // de eerste lineTo werkt als moveTo
    lijn(3.5);
    ctx.stroke();
  }
  if (punten.length > 2 && !bezig) { // zo wordt de vorm straks gesloten
    ctx.beginPath();
    ctx.moveTo(...punten.at(-1));
    ctx.lineTo(...punten[0]);
    lijn(1.5, [3, 6]);
    ctx.stroke();
  }
  for (const stap of stappen) {
    if (stap.length === 1) stip(stap[0], 4, kleur("lila"));
  }
  if (punten.length) stip(punten[0], 5, kleur("lila")); // het begin, om naar terug te tekenen

  if (cursor) {
    const [x, y] = cursor;
    ctx.beginPath();
    ctx.moveTo(x - px(14), y);
    ctx.lineTo(x + px(14), y);
    ctx.moveTo(x, y - px(14));
    ctx.lineTo(x, y + px(14));
    lijn(2);
    ctx.stroke();
    stip(cursor, 5, kleur("paneel"));
  }
}

// ---------- Tekenen met muis, vinger of pen ----------

function puntVan(event) {
  const vak = canvas.getBoundingClientRect();
  const x = ((event.clientX - vak.left) / vak.width) * BREED;
  const y = ((event.clientY - vak.top) / vak.height) * HOOG;
  // Met setPointerCapture blijven de events komen buiten het vlak: daar volgen we de rand
  return [Math.min(BREED, Math.max(0, x)), Math.min(HOOG, Math.max(0, y))];
}

canvas.addEventListener("pointerdown", (event) => {
  // Alleen de eerste vinger en de linkermuisknop
  if (onthulling || bezig || !event.isPrimary || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  cursor = null;
  bezig = { pointerId: event.pointerId, punten: [puntVan(event)] };
  werkBij();
});

canvas.addEventListener("pointermove", (event) => {
  if (bezig?.pointerId !== event.pointerId) return;
  // De browser bundelt bewegingen per beeldje. De tussenliggende punten zitten hierin,
  // en die maken een snelle lijn minder hoekig. Oudere browsers kennen het niet.
  const gebundeld = event.getCoalescedEvents?.() ?? [];
  for (const e of gebundeld.length ? gebundeld : [event]) bezig.punten.push(puntVan(e));
  plan();
});

function rondLijnAf(event) {
  if (bezig?.pointerId !== event.pointerId) return;
  const { punten } = bezig;
  bezig = null;
  const [x0, y0] = punten[0];
  const bewogen = punten.some(([x, y]) => Math.hypot(x - x0, y - y0) > px(TIK));
  // Wat je ziet is ook wat de score meet: dezelfde verzachte en vereenvoudigde punten
  voegToe(bewogen ? vereenvoudig(verzacht(verdeel(punten, px(PUNTAFSTAND))), px(FIJN)) : [punten[0]]);
}

canvas.addEventListener("pointerup", rondLijnAf);
canvas.addEventListener("pointercancel", rondLijnAf); // bijvoorbeeld bij een binnenkomend gesprek

// ---------- Tekenen met het toetsenbord ----------

const RICHTING = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

canvas.addEventListener("keydown", (event) => {
  if (onthulling || bezig || event.ctrlKey || event.metaKey || event.altKey) return;
  const richting = RICHTING[event.key];

  if (richting) {
    const stap = event.shiftKey ? GROTE_STAP : STAP;
    const [x, y] = cursor ?? stappen.at(-1)?.at(-1) ?? [BREED / 2, HOOG / 2];
    cursor = [
      Math.min(BREED, Math.max(0, x + richting[0] * stap)),
      Math.min(HOOG, Math.max(0, y + richting[1] * stap)),
    ];
    leesVoor(`Stip ${plek(cursor)}`, 400); // pas voorlezen als je even stopt
    plan();
  } else if (event.key === " ") {
    cursor ??= [BREED / 2, HOOG / 2];
    voegToe([cursor]);
    leesVoor(`Punt geplaatst ${plek(cursor)}`);
  } else if (event.key === "Backspace") {
    maakOngedaan();
  } else if (event.key === "Enter") {
    klaar();
  } else {
    return; // andere toetsen, zoals Tab, doen wat ze altijd doen
  }
  event.preventDefault();
});

const plek = ([x, y]) =>
  `op ${Math.round((x / BREED) * 100)}% van links en ${Math.round((y / HOOG) * 100)}% van boven`;

let voorleesTimer;
function leesVoor(tekst, wacht = 0) {
  clearTimeout(voorleesTimer);
  voorleesTimer = setTimeout(() => { $("voorlezen").textContent = tekst; }, wacht);
}

// ---------- Stappen ----------

function voegToe(punten) {
  stappen.push(punten);
  gewist = null;
  werkBij();
}

function maakOngedaan() {
  if (stappen.length) stappen.pop();
  else if (gewist) [stappen, gewist] = [gewist, null];
  else return;
  leesVoor("Laatste stap ongedaan gemaakt");
  werkBij();
}

function begin() { // Opnieuw: het lege vlak terug, maar nog te herstellen
  if (stappen.length) gewist = stappen;
  stappen = [];
  leesVoor("Tekenvlak is leeg");
  werkBij();
}

function werkBij() {
  $("ongedaan").disabled = !stappen.length && !gewist;
  $("opnieuw").disabled = !stappen.length;
  $("hint").hidden = Boolean(stappen.length || bezig || cursor);
  $("melding").textContent = "";
  plan();
}

$("ongedaan").addEventListener("click", () => {
  maakOngedaan();
  if ($("ongedaan").disabled) canvas.focus({ preventScroll: true }); // een knop die uitgaat verliest de focus
});
$("opnieuw").addEventListener("click", () => {
  begin();
  canvas.focus({ preventScroll: true });
});
$("klaar").addEventListener("click", klaar);
$("nogeens").addEventListener("click", () => {
  onthulling = null;
  stappen = [];
  gewist = null;
  cursor = null;
  toonUitslag(false);
  toonBeste();
  werkBij();
  canvas.focus({ preventScroll: true });
  naarTekenvlak();
});

// ---------- Uitslag ----------

function klaar() {
  if (onthulling || bezig) return;
  const punten = stappen.flat();
  const uitslag = vergelijk(punten, land, BREED * HOOG * MINIMAAL);
  if (!uitslag) {
    $("melding").textContent = punten.length
      ? "Je tekening is nog te klein om te vergelijken. Teken verder rond het land."
      : "Je hebt nog niets getekend.";
    return;
  }

  cursor = null;
  $("klaar").disabled = $("ongedaan").disabled = $("opnieuw").disabled = true;
  $("hint").hidden = true;
  naarTekenvlak();
  onthulling = {
    plaatsing: uitslag.plaatsing,
    beeld: kiesBeeld(punten, uitslag.plaatsing),
    pad: maakPad([punten]),
    start: null,
    tijd: 0,
  };

  const af = () => {
    onthulling.tijd = Infinity;
    teken();
    vulUitslag(uitslag);
    toonUitslag(true);
    $("uitslag-titel").focus({ preventScroll: true });
  };
  if (minderBeweging.matches) af();
  else speelAf(onthulling, af);
}

function speelAf(deze, af) {
  requestAnimationFrame(function beeldje(nu) {
    if (onthulling !== deze) return;
    deze.start ??= nu;
    deze.tijd = nu - deze.start;
    if (deze.tijd >= PLAATSEN + SCHUIVEN + KLEUREN) return af();
    teken();
    requestAnimationFrame(beeldje);
  });
}

function naarTekenvlak() {
  const { top } = canvas.getBoundingClientRect();
  if (top >= 0) return; // alleen als de bovenkant buiten beeld is
  canvas.scrollIntoView({ block: "start", behavior: minderBeweging.matches ? "auto" : "smooth" });
}

const procent = (deel) => `${Math.round(deel * 100)}%`;

function vulUitslag({ score, gemist, vergetenIn, teveelIn }) {
  const beste = leesBeste();
  const punten = Math.round(score * 100);
  $("uitslag-titel").textContent = `Score: ${punten}%`;

  if (beste === null) $("uitslag-record").textContent = "Dit is je eerste score.";
  else if (punten > beste) $("uitslag-record").textContent = `Nieuw record! Je beste score was ${beste}%.`;
  else $("uitslag-record").textContent = `Je beste score is ${beste}%.`;
  if (punten > (beste ?? -1)) bewaarBeste(punten);

  const vanCirkel = procent(vergelijk(cirkel(), land).score);
  const waar = (streek) => (streek === "midden" ? "in het midden" : `in het ${streek}`);
  $("uitslag-tekst").textContent = Math.round(gemist * 100) === 0
    ? "Je lijn ligt bijna precies op de echte omtrek."
    : `Je vergat ${procent(gemist)} van het land, het meest ${waar(vergetenIn)}. ` +
      `Je tekende ongeveer evenveel te veel, het meest ${waar(teveelIn)}. ` +
      `Ter vergelijking: een cirkel krijgt ${vanCirkel}.`;
}

function toonUitslag(aan) {
  $("uitslag").hidden = !aan;
  $("tekenen").hidden = aan;
  $("beste").hidden = true;
  $("klaar").disabled = false;
  canvas.classList.toggle("is-klaar", aan);
  canvas.tabIndex = aan ? -1 : 0;
  canvas.setAttribute("role", aan ? "img" : "application");
  canvas.setAttribute("aria-label", aan ? "Je tekening met de echte omtrek eroverheen" : "Tekenvlak");
}

// localStorage kan geblokkeerd zijn (privévenster). Dan werkt alles, alleen zonder beste score.
function leesBeste() {
  try {
    const tekst = localStorage.getItem(BESTE);
    const getal = Number(tekst);
    return tekst !== null && getal >= 0 && getal <= 100 ? getal : null;
  } catch {
    return null;
  }
}

function bewaarBeste(punten) {
  try {
    localStorage.setItem(BESTE, punten);
  } catch { /* geen opslag, geen probleem */ }
}

function toonBeste() {
  const beste = leesBeste();
  $("beste").hidden = beste === null;
  $("beste").textContent = `Je beste score: ${beste}%`;
}

// ---------- Onthulling ----------

const deel = (tijd, begin, duur) => Math.min(1, Math.max(0, (tijd - begin) / duur));
const tussen = (van, naar, t) => van + (naar - van) * t;
const uitlopen = (t) => 1 - (1 - t) ** 3; // snel beginnen, rustig aankomen

// Zoom uit tot de kaart en de geplaatste tekening allebei passen, en zet ze in het midden
function kiesBeeld(punten, { schaal, dx, dy }) {
  const geplaatst = punten.map(([x, y]) => [x * schaal + dx, y * schaal + dy]);
  const vak = omvang([geplaatst, [[MARGE, MARGE], [BREED - MARGE, HOOG - MARGE]]]);
  const passend = Math.min(BREED / (vak.breed + 2 * MARGE), HOOG / (vak.hoog + 2 * MARGE));
  if (passend < KLEINSTE_ZOOM) { // past niet: het land in het midden, de tekening loopt eraf
    return {
      zoom: KLEINSTE_ZOOM,
      dx: (BREED * (1 - KLEINSTE_ZOOM)) / 2,
      dy: (HOOG * (1 - KLEINSTE_ZOOM)) / 2,
    };
  }
  return {
    zoom: passend,
    dx: BREED / 2 - (vak.links + vak.breed / 2) * passend,
    dy: HOOG / 2 - (vak.boven + vak.hoog / 2) * passend,
  };
}

function tekenOnthulling(k) {
  const { plaatsing, beeld, pad, tijd } = onthulling;
  const geplaatst = uitlopen(deel(tijd, 0, PLAATSEN));
  const geschoven = uitlopen(deel(tijd, PLAATSEN, SCHUIVEN));
  const gekleurd = deel(tijd, PLAATSEN + SCHUIVEN, KLEUREN);

  zoom = tussen(1, beeld.zoom, geplaatst);
  ctx.translate(beeld.dx * geplaatst, beeld.dy * geplaatst);
  ctx.scale(zoom, zoom);

  // Je tekening schuift en schaalt naar dezelfde plaats en grootte als waarmee de score rekent
  const tekening = new Path2D();
  const schaal = tussen(1, plaatsing.schaal, geplaatst);
  tekening.addPath(pad, new DOMMatrix([
    schaal, 0, 0, schaal, plaatsing.dx * geplaatst, plaatsing.dy * geplaatst,
  ]));

  if (gekleurd > 0) {
    // Van onder naar boven: te veel, vergeten, en waar ze overlappen goed
    ctx.globalAlpha = gekleurd;
    vul(tekening, "teveel", stippen, k * zoom);
    vul(paden.land, "vergeten", strepen, k * zoom);
    ctx.save();
    ctx.clip(paden.land);
    vul(tekening, "goed");
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  lijn(2.5, [2, 6]);
  ctx.stroke(tekening);

  if (geschoven > 0) {
    ctx.save();
    ctx.translate((BREED / zoom) * (1 - geschoven), 0); // vanaf rechts, van buiten beeld
    lijn(1);
    ctx.stroke(paden.water);
    ctx.stroke(paden.wadden);
    lijn(3);
    ctx.stroke(paden.land);
    ctx.restore();
  }
}

function vul(pad, naam, patroon, k) {
  ctx.fillStyle = kleur(naam);
  ctx.fill(pad);
  if (!patroon) return;
  ctx.fillStyle = patroon(k);
  ctx.fill(pad);
}

// Patronen, zodat je de vlakken ook zonder kleur uit elkaar houdt. Een tegel is in echte pixels
// getekend; setTransform heft de schaal van het canvas weer op.
function tegel(k, maat, tekenTegel) {
  const dichtheid = window.devicePixelRatio || 1;
  const blad = document.createElement("canvas");
  blad.width = blad.height = Math.round(maat * dichtheid);
  const t = blad.getContext("2d");
  t.scale(blad.width / maat, blad.width / maat);
  t.fillStyle = t.strokeStyle = INKT;
  tekenTegel(t, maat);
  const patroon = ctx.createPattern(blad, "repeat");
  patroon.setTransform(new DOMMatrix().scale(1 / k));
  return patroon;
}

const strepen = (k) => tegel(k, 8, (t, m) => {
  t.lineWidth = 1.2;
  t.beginPath();
  for (const x of [-m, 0, m]) { // ook de hoeken, anders sluiten de tegels niet aan
    t.moveTo(x - 1, m + 1);
    t.lineTo(x + m + 1, -1);
  }
  t.stroke();
});

const stippen = (k) => tegel(k, 7, (t, m) => {
  t.beginPath();
  t.arc(m / 2, m / 2, 1.2, 0, 2 * Math.PI);
  t.fill();
});

// ---------- Start ----------

new ResizeObserver(pasMaatAan).observe(canvas);
toonBeste();
werkBij();
