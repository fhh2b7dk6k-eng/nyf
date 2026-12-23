// Draws a flag as an SVG string from three parts: colours (hex list), layout and emblem.
// Every flag is drawn at 3:2, even when the real one isn't (Switzerland is square).
//
// Rule: every colour must be visible. The layout paints as many colours as it can; the emblem
// gets the first colour the layout didn't use. If the layout used them all, the emblem gets the
// colour with the most contrast against what is behind it.

const W = 300;
const H = 200;
let uid = 0; // unique ids for <mask>, because many flags live on one page

const r1 = (n) => Math.round(n * 10) / 10;
const rect = (x, y, w, h, fill) =>
  `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${fill}"/>`;
const polygon = (points, fill) =>
  `<polygon points="${points.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ')}" fill="${fill}"/>`;
const indexes = (count) => [...Array(count).keys()];

export { W as FLAG_W, H as FLAG_H };

export function flagSVG(flag, label = '') {
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg viewBox="0 0 ${W} ${H}" ${a11y} xmlns="http://www.w3.org/2000/svg">${flagShapes(flag)}</svg>`;
}

// Only the shapes, without the <svg> around them (cloth.js cuts them into strips).
export function flagShapes({ colors, layout, emblem }) {
  const field = drawLayout(layout ?? 'plain', colors);
  let emblemSvg = '';

  if (emblem) {
    const unused = colors.filter((_, i) => !field.used.includes(i));
    const spot = field.spot;
    const fill = unused[0] ?? mostContrast(colors, spot.backing ?? spot.bg);
    emblemSvg = drawEmblem(emblem, spot, fill, unused[1]);
  }

  return field.svg + emblemSvg;
}

// The two colours that differ most: [background, emblem]. Used to show emblems as clearly as possible.
export function clearestPair(colors) {
  const pairs = colors.flatMap((a, i) => colors.slice(i + 1).map((b) => [a, b]));
  return pairs.reduce((best, pair) => (contrast(...pair) > contrast(...best) ? pair : best));
}

// Returns the shapes, which colour indexes were used, and where an emblem goes ("spot").
// spot.backing: a disc behind the emblem, for layouts where it would otherwise sit on a busy spot.
function drawLayout(layout, c) {
  const n = c.length;
  const at = (i) => c[i % n]; // two colours on three stripes → first, second, first
  const all = indexes(Math.min(3, n));

  switch (layout) {
    case 'horizontal-3':
      return {
        svg: rect(0, 0, W, H / 3, at(0)) + rect(0, H / 3, W, H / 3, at(1)) + rect(0, (2 * H) / 3, W, H / 3, at(2)),
        used: all,
        spot: { x: W / 2, y: H / 2, size: 56, bg: at(1) },
      };

    case 'vertical-3':
      return {
        svg: rect(0, 0, W / 3, H, at(0)) + rect(W / 3, 0, W / 3, H, at(1)) + rect((2 * W) / 3, 0, W / 3, H, at(2)),
        used: all,
        spot: { x: W / 2, y: H / 2, size: 76, bg: at(1) },
      };

    case 'horizontal-2':
      return {
        svg: rect(0, 0, W, H / 2, at(0)) + rect(0, H / 2, W, H / 2, at(1)),
        used: indexes(Math.min(2, n)),
        spot: { x: 75, y: H / 4, size: 64, bg: at(0) },
      };

    case 'vertical-2':
      // Like Algeria: with a third colour the emblem sits across the middle; with two colours
      // it moves to the right half, so it never disappears into its own colour.
      return {
        svg: rect(0, 0, W / 2, H, at(0)) + rect(W / 2, 0, W / 2, H, at(1)),
        used: indexes(Math.min(2, n)),
        spot: n >= 3 ? { x: W / 2, y: H / 2, size: 100, bg: at(1) } : { x: (3 * W) / 4, y: H / 2, size: 90, bg: at(1) },
      };

    case 'horizontal-5': {
      // Like Thailand: 1-1-2-1-1, the middle band is double.
      const u = H / 6;
      return {
        svg:
          rect(0, 0, W, u, at(0)) + rect(0, u, W, u, at(1)) + rect(0, 2 * u, W, 2 * u, at(2)) +
          rect(0, 4 * u, W, u, at(1)) + rect(0, 5 * u, W, u, at(0)),
        used: all,
        spot: { x: W / 2, y: H / 2, size: 58, bg: at(2) },
      };
    }

    case 'nordic-cross': {
      // Cross centre at 14/37 of the width, like the Danish flag.
      const cx = (W * 14) / 37;
      const cy = H / 2;
      const cross = (t, fill) => rect(cx - t / 2, 0, t, H, fill) + rect(0, cy - t / 2, W, t, fill);
      const outer = n >= 3 ? H / 4 : (H * 4) / 28;
      const svg = rect(0, 0, W, H, at(0)) + cross(outer, at(1)) + (n >= 3 ? cross(outer / 2, at(2)) : '');
      const cantonW = cx - outer / 2;
      const cantonH = cy - outer / 2;
      return {
        svg,
        used: all,
        spot: { x: cantonW / 2, y: cantonH / 2, size: Math.min(cantonW, cantonH) * 0.75, bg: at(0) },
      };
    }

    case 'hoist-triangle': {
      // Like the Czech Republic: two stripes and a triangle reaching the middle of the flag.
      const triangle = [[0, 0], [W / 2, H / 2], [0, H]];
      const [top, bottom, tri] = n >= 3 ? [at(1), at(0), at(2)] : [at(0), at(0), at(1)];
      return {
        svg: rect(0, 0, W, H / 2, top) + rect(0, H / 2, W, H / 2, bottom) + polygon(triangle, tri),
        used: all,
        spot: { x: W / 6, y: H / 2, size: 54, bg: tri },
      };
    }

    case 'saltire': {
      // Like Jamaica: a diagonal cross, green triangles top and bottom, black at the sides.
      const [topBottom, sides, cross] = n >= 3 ? [at(0), at(1), at(2)] : [at(0), at(0), at(1)];
      const t = 26; // width of the diagonal bands
      const band = (x1, y1, x2, y2) =>
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${cross}" stroke-width="${t}"/>`;
      return {
        svg:
          rect(0, 0, W, H, topBottom) +
          polygon([[0, 0], [W / 2, H / 2], [0, H]], sides) +
          polygon([[W, 0], [W / 2, H / 2], [W, H]], sides) +
          `<g stroke-linecap="square">${band(0, 0, W, H)}${band(W, 0, 0, H)}</g>`,
        used: all,
        spot: { x: W / 2, y: H / 2, size: 44, bg: cross, backing: topBottom },
      };
    }

    case 'stripes-canton': {
      // Like Greece: nine stripes, and a square in the corner with a cross.
      const [a, b, canton, cross] = n >= 3 ? [at(0), at(1), at(2), at(1)] : [at(1), at(0), at(1), at(0)];
      const s = H / 9;
      const stripes = indexes(9).map((i) => rect(0, i * s, W, s, i % 2 === 0 ? a : b)).join('');
      const size = 5 * s;
      const arm = s;
      return {
        svg:
          stripes + rect(0, 0, size, size, canton) +
          rect(0, (size - arm) / 2, size, arm, cross) + rect((size - arm) / 2, 0, arm, size, cross),
        used: all,
        spot: { x: size / 2, y: size / 2, size: 48, bg: cross, backing: canton },
      };
    }

    default: // plain
      return {
        svg: rect(0, 0, W, H, at(0)),
        used: [0],
        spot: { x: W / 2, y: H / 2, size: 100, bg: at(0) },
      };
  }
}

function drawEmblem(type, { x, y, size, backing }, fill, ring) {
  let r = size / 2;
  let out = '';

  // A disc behind the emblem (busy layouts), or a ring in a third colour (plain field).
  const disc = backing ?? ring;
  if (disc) {
    out += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${disc}"/>`;
    r *= 0.75;
  }

  switch (type) {
    case 'disc':
      return out + `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.85)}" fill="${fill}"/>`;

    case 'star':
      return out + star(x, y, r, fill);

    case 'stars': {
      // One big star with four small ones in an arc, like China.
      const bx = x - r * 0.35;
      const small = [-55, -20, 15, 50].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return star(bx + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85, r * 0.17, fill);
      });
      return out + star(bx, y, r * 0.55, fill) + small.join('');
    }

    case 'sun': {
      const rays = indexes(16).map((k) => {
        const a = (k * Math.PI * 2) / 16;
        const side = Math.PI / 24;
        return polygon(
          [
            [x + Math.cos(a - side) * r * 0.55, y + Math.sin(a - side) * r * 0.55],
            [x + Math.cos(a) * r, y + Math.sin(a) * r],
            [x + Math.cos(a + side) * r * 0.55, y + Math.sin(a + side) * r * 0.55],
          ],
          fill,
        );
      });
      return out + rays.join('') + `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.5)}" fill="${fill}"/>`;
    }

    case 'crescent': {
      const id = `crescent-${++uid}`;
      return (
        out +
        `<mask id="${id}"><rect x="${r1(x - r)}" y="${r1(y - r)}" width="${r1(2 * r)}" height="${r1(2 * r)}" fill="#fff"/>` +
        `<circle cx="${r1(x - r * 0.02)}" cy="${r1(y)}" r="${r1(r * 0.64)}" fill="#000"/></mask>` +
        `<circle cx="${r1(x - r * 0.2)}" cy="${r1(y)}" r="${r1(r * 0.8)}" fill="${fill}" mask="url(#${id})"/>` +
        star(x + r * 0.52, y, r * 0.28, fill)
      );
    }

    case 'cross': {
      const arm = (2 * r) / 3.33; // Swiss cross: arms are 1/6 longer than they are wide
      return out + rect(x - r, y - arm / 2, 2 * r, arm, fill) + rect(x - arm / 2, y - r, arm, 2 * r, fill);
    }

    case 'wheel': {
      const spokes = indexes(24)
        .map((k) => {
          const a = (k * Math.PI * 2) / 24;
          return `<line x1="${r1(x)}" y1="${r1(y)}" x2="${r1(x + Math.cos(a) * r * 0.85)}" y2="${r1(y + Math.sin(a) * r * 0.85)}"/>`;
        })
        .join('');
      return (
        out +
        `<g stroke="${fill}" fill="none"><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.85)}" stroke-width="${r1(r * 0.12)}"/>` +
        `<g stroke-width="${r1(r * 0.05)}">${spokes}</g></g>` +
        `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.15)}" fill="${fill}"/>`
      );
    }

    default:
      return out;
  }
}

function star(x, y, r, fill) {
  const points = indexes(10).map((k) => {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const radius = k % 2 === 0 ? r : r * 0.382;
    return [x + Math.cos(a) * radius, y + Math.sin(a) * radius];
  });
  return polygon(points, fill);
}

// Contrast ratio (WCAG formula): 1 = same, 21 = black on white.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

function mostContrast(colors, bg) {
  return colors
    .filter((c) => c !== bg)
    .reduce((best, c) => (contrast(c, bg) > contrast(best, bg) ? c : best));
}
