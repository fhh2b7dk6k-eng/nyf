// Speelbord: de extra's van de projectenpagina. Zonder dit script werkt de pagina hetzelfde.
// 1. Stukken oppakken en verschuiven met de muis, en weer opruimen.
//    Puur decoratie: na herladen ligt alles weer op zijn plek.
//    Alleen met een muis (op een touchscreen zou slepen het scrollen in de weg zitten).
// 2. Het puzzelnummer van vandaag op de kaart van Flag Builder.

const DREMPEL = 5; // pixels: wie minder beweegt, klikt; wie meer beweegt, sleept
const TERUGVEREN = 450; // ms, gelijk aan .stuk--terug in speelbord.css
const NA_ELKAAR = 80;   // ms tussen twee stukken bij opruimen, idem
let bovenste = 1;  // het laatst neergelegde stuk ligt bovenop

const stukken = document.querySelectorAll(".stuk:not(.stuk--leeg)");
const opruimKnop = document.querySelector("[data-opruimen]");

if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
  document.documentElement.classList.add("kan-slepen");

  for (const stuk of stukken) {
    maakSleepbaar(stuk);
  }
  opruimKnop.addEventListener("click", opruimen);
}

toonPuzzelnummer();

function maakSleepbaar(stuk) {
  let start = null;      // waar de muis begon, en waar het stuk toen lag
  let gesleept = false;  // is er deze keer echt gesleept (dan geen klik)?

  // De browser zou een link zelf ook willen slepen (als url); dat zetten we uit
  stuk.addEventListener("dragstart", (e) => e.preventDefault());

  stuk.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return; // alleen de linkerknop
    start = {
      x: e.clientX,
      y: e.clientY,
      dx: parseFloat(stuk.style.getPropertyValue("--dx")) || 0,
      dy: parseFloat(stuk.style.getPropertyValue("--dy")) || 0,
    };
    gesleept = false;
  });

  stuk.addEventListener("pointermove", (e) => {
    if (!start) return;
    const x = e.clientX - start.x;
    const y = e.clientY - start.y;

    if (!gesleept) {
      if (Math.hypot(x, y) < DREMPEL) return;
      // Vanaf hier is het slepen: het stuk volgt de muis, ook buiten het stuk
      gesleept = true;
      stuk.classList.remove("stuk--plof");
      stuk.classList.add("stuk--opgetild");
      document.body.classList.add("wordt-gesleept");
      try {
        stuk.setPointerCapture(e.pointerId);
      } catch {
        // Zonder capture werkt slepen nog, alleen niet als de muis het stuk verlaat
      }
    }

    stuk.style.setProperty("--dx", `${start.dx + x}px`);
    stuk.style.setProperty("--dy", `${start.dy + y}px`);
  });

  const neerleggen = () => {
    if (!start) return;
    start = null;
    if (!gesleept) return;

    stuk.classList.remove("stuk--opgetild");
    document.body.classList.remove("wordt-gesleept");
    stuk.style.zIndex = ++bovenste;
    opruimKnop.hidden = false;
    // Plof: class eraf en er weer op, zodat de animatie elke keer opnieuw speelt
    stuk.classList.remove("stuk--plof");
    void stuk.offsetWidth;
    stuk.classList.add("stuk--plof");
  };

  stuk.addEventListener("pointerup", neerleggen);
  stuk.addEventListener("pointercancel", neerleggen);
  // Raakt de browser de muis kwijt (bijvoorbeeld bij wisselen van venster), leg dan ook neer
  stuk.addEventListener("lostpointercapture", neerleggen);

  // Na slepen niet ook nog naar het project gaan
  stuk.addEventListener(
    "click",
    (e) => {
      if (gesleept) {
        e.preventDefault();
        gesleept = false;
      }
    },
    true,
  );
}

// Alle verschoven stukken veren één voor één terug naar hun eigen plek
function opruimen() {
  const zonderBeweging = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const verschoven = [...stukken].filter((stuk) => stuk.style.getPropertyValue("--dx"));

  verschoven.forEach((stuk, k) => {
    stuk.style.setProperty("--k", k);
    stuk.classList.add("stuk--terug");
    stuk.style.setProperty("--dx", "0px");
    stuk.style.setProperty("--dy", "0px");

    // Na het terugveren alles weghalen, zodat het stuk weer is zoals bij het laden
    const klaar = zonderBeweging ? 0 : TERUGVEREN + k * NA_ELKAAR;
    setTimeout(() => {
      stuk.classList.remove("stuk--terug", "stuk--plof");
      for (const eigenschap of ["--dx", "--dy", "--k", "z-index"]) {
        stuk.style.removeProperty(eigenschap);
      }
    }, klaar);
  });

  bovenste = 1;
  // De knop verdwijnt; zet de focus op de kop van de lijst, anders raakt hij zoek
  opruimKnop.hidden = true;
  document.getElementById("projecten-titel").focus();
}

// Hetzelfde nummer als in het spel: de rekensom komt uit Flag Builder zelf
async function toonPuzzelnummer() {
  const plek = document.querySelector("[data-puzzel]");
  if (!plek) return;
  try {
    const { dayNumber } = await import("./flag-builder/puzzle.js");
    plek.textContent = `Puzzel #${dayNumber()} van vandaag`;
    plek.hidden = false;
  } catch (fout) {
    console.warn("Puzzelnummer niet geladen:", fout); // de kaart werkt ook zonder
  }
}
