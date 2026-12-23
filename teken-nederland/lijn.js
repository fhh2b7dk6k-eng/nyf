// Rekenen met lijnen. Een lijn is een lijst punten, een punt is [x, y].

// "M10 20L30 40Z M…" -> lijst van ringen. Leest alleen wat tools/maak-omtrek.py schrijft.
export function ringenUitPad(d) {
  return d.split("M").slice(1).map((ring) =>
    ring.replace("Z", "").split("L").map((punt) => punt.trim().split(" ").map(Number)));
}

// Zet punten op vaste afstand langs de lijn. Snel tekenen geeft weinig punten, langzaam tekenen veel;
// zonder deze stap zou verzacht() bij een snelle lijn hele hoeken wegsnijden.
export function verdeel(punten, tussenruimte) {
  const lijn = [punten[0]];
  for (let i = 1; i < punten.length; i++) {
    const [x1, y1] = punten[i - 1];
    const [x2, y2] = punten[i];
    const stukjes = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / tussenruimte);
    for (let s = 1; s <= stukjes; s++) {
      const t = s / stukjes; // de echte punten (t = 1) blijven er altijd in
      lijn.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
    }
  }
  return lijn;
}

// Trillingen eruit: elk punt schuift naar het gemiddelde van zichzelf (telt dubbel) en zijn buren.
// Begin en eind blijven liggen, anders krimpt de lijn.
export function verzacht(punten, rondes = 2) {
  let lijn = punten;
  for (let ronde = 0; ronde < rondes; ronde++) {
    lijn = lijn.map((p, i) => {
      if (i === 0 || i === lijn.length - 1) return p;
      const vorige = lijn[i - 1];
      const volgende = lijn[i + 1];
      return [
        (vorige[0] + 2 * p[0] + volgende[0]) / 4,
        (vorige[1] + 2 * p[1] + volgende[1]) / 4,
      ];
    });
  }
  return lijn;
}

function afstandTotLijn(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengte = Math.hypot(dx, dy);
  // Een rondje eindigt waar het begon: dan is er geen lijn en telt de afstand tot dat punt
  if (lengte === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  return Math.abs(dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / lengte;
}

// Douglas-Peucker, dezelfde als vereenvoudig() in tools/maak-omtrek.py
export function vereenvoudig(punten, tolerantie) {
  if (punten.length < 3) return punten;
  const begin = punten[0];
  const eind = punten.at(-1);

  let verste = 0;
  let knip = 0;
  for (let i = 1; i < punten.length - 1; i++) {
    const afstand = afstandTotLijn(punten[i], begin, eind);
    if (afstand > verste) {
      verste = afstand;
      knip = i;
    }
  }
  if (verste <= tolerantie) return [begin, eind];

  const links = vereenvoudig(punten.slice(0, knip + 1), tolerantie);
  const rechts = vereenvoudig(punten.slice(knip), tolerantie);
  return [...links.slice(0, -1), ...rechts];
}

// De kleinste rechthoek om alle ringen
export function omvang(ringen) {
  let links = Infinity, boven = Infinity, rechts = -Infinity, onder = -Infinity;
  for (const [x, y] of ringen.flat()) {
    links = Math.min(links, x);
    rechts = Math.max(rechts, x);
    boven = Math.min(boven, y);
    onder = Math.max(onder, y);
  }
  return { links, boven, breed: rechts - links, hoog: onder - boven };
}

// Ringen -> Path2D, om te vullen of te omlijnen op een canvas
export function maakPad(ringen) {
  const pad = new Path2D();
  for (const ring of ringen) {
    ring.forEach(([x, y], i) => (i === 0 ? pad.moveTo(x, y) : pad.lineTo(x, y)));
    pad.closePath();
  }
  return pad;
}
