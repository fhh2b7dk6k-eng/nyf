// De score: hoeveel lijkt een tekening op het echte land? Staat los van de pagina.
// Testen: open tools/test-score.html.
//
// 1. Meet van beide vlakken de oppervlakte en het middelpunt, door pixels te tellen.
// 2. Schaal en verschuif de tekening tot die twee gelijk zijn.
// 3. Tel de pixels waar ze overlappen en deel door het vlak dat ze samen innemen
//    (intersection over union).

import { maakPad, omvang } from "./lijn.js";

const MEET = 400;       // pixels: canvas om één vlak op te meten
const VERGELIJK = 600;  // pixels: canvas om twee vlakken te vergelijken
const RUIMTE = 1.5;     // het vergelijkvlak is 1,5 keer zo groot als het land

const WINDSTREKEN = [
  ["noordwesten", "noorden", "noordoosten"],
  ["westen", "midden", "oosten"],
  ["zuidwesten", "zuiden", "zuidoosten"],
];

// Vult de ringen op een onzichtbaar canvas en geeft per pixel 1 (binnen) of 0 (buiten).
// Kruist een tekening zichzelf, dan telt alles binnen de lijn mee (de "nonzero"-regel van canvas).
function masker(ringen, { schaal, dx, dy }, maat) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = maat;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.setTransform(schaal, 0, 0, schaal, dx, dy);
  ctx.fill(maakPad(ringen));

  const { data } = ctx.getImageData(0, 0, maat, maat);
  const binnen = new Uint8Array(maat * maat);
  // data heeft vier getallen per pixel (rood, groen, blauw, dekking). Op de rand is een pixel
  // half gevuld: hij telt mee vanaf de helft.
  for (let i = 0; i < binnen.length; i++) binnen[i] = data[i * 4 + 3] >= 128 ? 1 : 0;
  return binnen;
}

// Oppervlakte en middelpunt, in de eenheden van de tekening zelf
export function meet(ringen) {
  const { links, boven, breed, hoog } = omvang(ringen);
  const grootste = Math.max(breed, hoog);
  if (!(grootste > 0) || !Number.isFinite(grootste)) return { oppervlakte: 0 };

  const schaal = MEET / grootste;
  const pixels = masker(ringen, { schaal, dx: -links * schaal, dy: -boven * schaal }, MEET);
  let aantal = 0, somX = 0, somY = 0;
  for (let i = 0; i < pixels.length; i++) {
    if (!pixels[i]) continue;
    aantal++;
    somX += (i % MEET) + 0.5; // + 0,5: het midden van de pixel
    somY += Math.floor(i / MEET) + 0.5;
  }
  if (aantal === 0) return { oppervlakte: 0 };
  return {
    oppervlakte: aantal / schaal ** 2,
    x: somX / aantal / schaal + links,
    y: somY / aantal / schaal + boven,
  };
}

// lijn: de punten van de tekening. land: de ringen van het echte land.
// minimaal: een kleinere oppervlakte dan dit vergelijken we niet.
// Geeft null bij een lege of te kleine tekening.
export function vergelijk(lijn, land, minimaal = 0) {
  if (lijn.length < 3) return null;
  const tekening = [lijn];
  const van = meet(tekening);
  if (van.oppervlakte === 0 || van.oppervlakte < minimaal) return null;
  const naar = meet(land);

  // Oppervlakte groeit met het kwadraat van de schaal, vandaar de wortel
  const schaal = Math.sqrt(naar.oppervlakte / van.oppervlakte);
  const plaatsing = { schaal, dx: naar.x - van.x * schaal, dy: naar.y - van.y * schaal };

  // Van kaart naar vergelijkvlak: het land in het midden, met ruimte eromheen
  const kader = omvang(land);
  const zoom = VERGELIJK / (Math.max(kader.breed, kader.hoog) * RUIMTE);
  const schuifX = VERGELIJK / 2 - (kader.links + kader.breed / 2) * zoom;
  const schuifY = VERGELIJK / 2 - (kader.boven + kader.hoog / 2) * zoom;

  const echt = masker(land, { schaal: zoom, dx: schuifX, dy: schuifY }, VERGELIJK);
  const jouw = masker(tekening, {
    schaal: schaal * zoom,
    dx: plaatsing.dx * zoom + schuifX,
    dy: plaatsing.dy * zoom + schuifY,
  }, VERGELIJK);

  let landPixels = 0, overlap = 0;
  const vergeten = {};
  const teveel = {};
  for (let i = 0; i < echt.length; i++) {
    landPixels += echt[i];
    overlap += echt[i] & jouw[i];
    if (echt[i] === jouw[i]) continue;
    const x = ((i % VERGELIJK) - schuifX) / zoom;
    const y = (Math.floor(i / VERGELIJK) - schuifY) / zoom;
    const streek = windstreek(x, y, kader);
    const telling = echt[i] ? vergeten : teveel;
    telling[streek] = (telling[streek] ?? 0) + 1;
  }

  // Beide vlakken zijn nu even groot, dus samen: twee keer het land, min de dubbel getelde overlap.
  // Zo telt ook mee wat buiten het vergelijkvlak valt.
  return {
    score: overlap / (2 * landPixels - overlap),
    gemist: 1 - overlap / landPixels,
    vergetenIn: meeste(vergeten),
    teveelIn: meeste(teveel),
    plaatsing,
  };
}

// Verdeel de rechthoek om het land in 3 bij 3 vakken; daarbuiten telt het dichtstbijzijnde vak
function windstreek(x, y, { links, boven, breed, hoog }) {
  const vak = (deel) => Math.min(2, Math.max(0, Math.floor(deel * 3)));
  return WINDSTREKEN[vak((y - boven) / hoog)][vak((x - links) / breed)];
}

function meeste(telling) {
  const [eerste] = Object.entries(telling).sort((a, b) => b[1] - a[1]);
  return eerste?.[0] ?? null;
}

export function cirkel(aantal = 90) {
  return Array.from({ length: aantal }, (_, i) => {
    const hoek = (i / aantal) * 2 * Math.PI;
    return [Math.cos(hoek), Math.sin(hoek)];
  });
}
