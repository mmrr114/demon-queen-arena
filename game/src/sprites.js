// All art is code-drawn: bold outlines, hard-edged cel shading, no files.
import { FONT_BODY, FONT_SERIF } from './config.js';
// Each champion (and the player) gets a cached offscreen canvas for their large portrait
// (four expression states, plus the Demon Queen's true form) and their full-body battle
// sprite (standing and kneeling poses). The renderer scales them with smoothing off, so
// they stay crisp and chunky. Every outfit is glamorous but fully covering, drawn as
// stylised arena fashion. All characters are adults.
//
// SHADING MODEL (the "not flat" pass): every face, hair mass and costume is built from
// sculpted planes — a base tone, a hard-edged cel shadow, a deeper second shadow, and a
// warm gold rim light from the arena spotlights on the lit silhouette edge, plus soft
// gradients on skin. Hair is 8-14 shaped strand-group paths per style (never one blob),
// eyes carry a three-tone gradient iris with twin catchlights and clustered lashes, and
// gemstones are faceted polygons with sparkle glints. Portraits and fighters are cached
// once per key, so the extra detail costs nothing per frame.

const portraitCache = new Map();
const fighterCache = new Map();

/** Art parameters per champion id. `motif` is the embroidered chest motif. */
const ART = {
  mira: { hair: 'bob', prop: 'longsword', extra: 'headband', race: 'human', motif: 'rose' },
  selene: { hair: 'long', prop: 'rapier', extra: 'tiara', race: 'elf', motif: 'star' },
  kaede: { hair: 'ponytail', prop: 'kanabo', extra: 'ribbon', race: 'oni', motif: 'thorn' },
  vespera: { hair: 'long', prop: 'whip', extra: 'fin-ears', race: 'lamia', motif: 'rose' },
  ophelia: { hair: 'wavy', prop: 'daggers', extra: 'hat', race: 'dark-elf', motif: 'star' },
  suzune: { hair: 'long', prop: 'fans', extra: 'fox-ears', race: 'fox', motif: 'star' },
  valeria: { hair: 'helm', prop: 'greatsword', extra: 'plume', race: 'dragonborn', motif: 'thorn' },
  mistress: { hair: 'long', prop: 'sceptre', extra: 'crown-horns', race: 'demon', motif: 'rose' },
  colette: { hair: 'wavy', prop: 'ledger', extra: 'coins', race: 'human', motif: 'star' },
  maid: { hair: 'long', prop: 'tray', extra: 'maid', race: 'dark-elf', motif: 'star' },
  ren: { hair: 'ribbon-long', prop: 'sword', extra: 'ribbon-bow', race: 'human-boy', motif: 'bow' },
};

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Fill a rect on a pixel-art canvas. */
function R(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(x | 0, y | 0, Math.ceil(w), Math.ceil(h));
}

/** Darken a hex colour by a factor (0..1). */
function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * factor);
  const g = Math.round(((n >> 8) & 255) * factor);
  const b = Math.round((n & 255) * factor);
  return `rgb(${r},${g},${b})`;
}

/** Lighten a hex colour toward white by a factor (0..1). */
function lighten(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) + (255 - ((n >> 16) & 255)) * factor);
  const g = Math.round(((n >> 8) & 255) + (255 - ((n >> 8) & 255)) * factor);
  const b = Math.round((n & 255) + (255 - (n & 255)) * factor);
  return `rgb(${r},${g},${b})`;
}

/** Fill a polygon from [x, y] points. */
function poly(g, pts, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  g.fill();
}

/** Stroke a polyline. */
function strokePath(g, pts, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i][0], pts[i][1]);
  g.stroke();
}

/**
 * One tapered, gently curved hair strand: from (x0, y0) at width w0 to (x1, y1) at
 * width w1, bending `bend` px sideways at the middle. Strands are the unit hair is
 * built from — never a single blob silhouette.
 */
function strand(g, x0, y0, x1, y1, w0, w1, bend, fill) {
  const mx = (x0 + x1) / 2 + bend;
  const my = (y0 + y1) / 2;
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(x0 - w0 / 2, y0);
  g.quadraticCurveTo(mx - w1 / 2, my, x1 - w1 / 2, y1);
  g.lineTo(x1 + w1 / 2, y1);
  g.quadraticCurveTo(mx + w1 / 2, my, x0 + w0 / 2, y0);
  g.closePath();
  g.fill();
}

/** A vertical linear gradient; `stops` is [[offset, colour], ...]. */
function vgrad(g, x, y0, y1, stops) {
  const gr = g.createLinearGradient(x, y0, x, y1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}

/** A four-point sparkle glint. */
function sparkle(g, x, y, s) {
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(x, y - s);
  g.lineTo(x + s * 0.28, y - s * 0.28);
  g.lineTo(x + s, y);
  g.lineTo(x + s * 0.28, y + s * 0.28);
  g.lineTo(x, y + s);
  g.lineTo(x - s * 0.28, y + s * 0.28);
  g.lineTo(x - s, y);
  g.lineTo(x - s * 0.28, y - s * 0.28);
  g.closePath();
  g.fill();
}

/** A faceted gemstone: hexagon with light/dark facets, facet seams and a glint. */
function gem(g, cx, cy, r, color) {
  const dark = shade(color, 0.55);
  const light = lighten(color, 0.45);
  poly(g, [[cx, cy - r], [cx + r * 0.85, cy - r * 0.4], [cx + r * 0.85, cy + r * 0.5], [cx, cy + r], [cx - r * 0.85, cy + r * 0.5], [cx - r * 0.85, cy - r * 0.4]], color);
  poly(g, [[cx, cy - r], [cx + r * 0.85, cy - r * 0.4], [cx, cy]], light);
  poly(g, [[cx - r * 0.85, cy - r * 0.4], [cx, cy - r], [cx, cy]], light);
  poly(g, [[cx, cy], [cx + r * 0.85, cy + r * 0.5], [cx, cy + r]], dark);
  poly(g, [[cx, cy], [cx, cy + r], [cx - r * 0.85, cy + r * 0.5]], dark);
  g.strokeStyle = shade(color, 0.4);
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(cx, cy - r); g.lineTo(cx, cy + r);
  g.moveTo(cx - r * 0.85, cy - r * 0.4); g.lineTo(cx + r * 0.85, cy + r * 0.5);
  g.moveTo(cx + r * 0.85, cy - r * 0.4); g.lineTo(cx - r * 0.85, cy + r * 0.5);
  g.stroke();
  sparkle(g, cx - r * 0.35, cy - r * 0.45, Math.max(2, r * 0.45));
}

/** Draw a list of strand specs [x0,y0,x1,y1,w0,w1,bend,role] for one hair colour set. */
function drawStrands(g, list, colors) {
  const dark = shade(colors.hair, 0.5);
  const deep = shade(colors.hair, 0.35);
  const shine = lighten(colors.hair, 0.45);
  const rim = lighten(colors.hair, 0.6);
  for (const s of list) {
    const fill = s[7] === 'dark' ? dark : s[7] === 'deep' ? deep : s[7] === 'shine' ? shine : s[7] === 'rim' ? rim : colors.hair;
    strand(g, s[0], s[1], s[2], s[3], s[4], s[5], s[6], fill);
  }
}

/**
 * Strand-built glossy hair for a portrait (160x200 canvas). `top` is the hairline top,
 * `left`/`right` the face edges, `bottom` how far the hair falls. Each style lays down a
 * base mass, then 8-14 shaped strand groups (dark under-strands, base strands, two shine
 * bands, a warm rim-light edge and flyaways), and finishes with the hair's shadow cast
 * onto the forehead.
 */
function drawHairPortrait(g, style, colors, top, left, right, bottom) {
  const hair = colors.hair;
  const cx = (left + right) / 2;
  if (style === 'bob') {
    poly(g, [[left - 6, top + 2], [right + 6, top + 2], [right + 6, top + 28], [right + 2, top + 32], [left - 2, top + 32], [left - 6, top + 28]], hair);
    drawStrands(g, [
      [left - 4, top + 4, left - 6, top + 34, 6, 4, 2, 'dark'],
      [right + 4, top + 4, right + 6, top + 34, 6, 4, -2, 'dark'],
      [left + 6, top + 2, left + 4, top + 24, 9, 4, 1, 'base'],
      [left + 16, top + 1, left + 15, top + 22, 9, 4, 0, 'base'],
      [cx - 1, top + 1, cx - 1, top + 23, 9, 4, 0, 'base'],
      [right - 16, top + 1, right - 15, top + 22, 9, 4, 0, 'base'],
      [right - 6, top + 2, right - 4, top + 24, 9, 4, -1, 'base'],
      [left - 2, top + 6, left - 4, top + 38, 8, 5, 2, 'base'],
      [left + 4, top + 8, left + 2, top + 40, 7, 4, 1, 'base'],
      [right + 2, top + 6, right + 4, top + 38, 8, 5, -2, 'base'],
      [right - 4, top + 8, right - 2, top + 40, 7, 4, -1, 'base'],
      [left + 10, top + 4, left + 8, top + 20, 3, 2, 1, 'shine'],
      [right - 10, top + 4, right - 8, top + 20, 3, 2, -1, 'shine'],
      [right + 6, top + 4, right + 6, top + 32, 2, 2, -1, 'rim'],
      [cx - 10, top, cx - 14, top - 7, 2, 1, 2, 'base'],
      [cx + 12, top, cx + 16, top - 6, 2, 1, -2, 'base'],
    ], colors);
  } else if (style === 'long' || style === 'ribbon-long') {
    // Top band + two side falls; the face stays open between them.
    poly(g, [[left - 8, top + 2], [right + 8, top + 2], [right + 8, top + 24], [left - 8, top + 24]], hair);
    poly(g, [[left - 8, top + 24], [left + 2, top + 24], [left + 2, bottom - 6], [left - 8, bottom - 6]], hair);
    poly(g, [[right - 2, top + 24], [right + 8, top + 24], [right + 8, bottom - 6], [right - 2, bottom - 6]], hair);
    drawStrands(g, [
      [left - 2, top + 4, left - 4, bottom - 4, 10, 8, 2, 'deep'],
      [right + 2, top + 4, right + 4, bottom - 4, 10, 8, -2, 'deep'],
      [left + 4, top + 2, left + 2, top + 24, 9, 4, 1, 'base'],
      [left + 14, top + 1, left + 13, top + 22, 9, 4, 0, 'base'],
      [cx - 1, top + 1, cx - 1, top + 23, 10, 4, 0, 'base'],
      [right - 14, top + 1, right - 13, top + 22, 9, 4, 0, 'base'],
      [right - 4, top + 2, right - 2, top + 24, 9, 4, -1, 'base'],
      [left - 4, top + 6, left - 6, bottom - 10, 8, 5, 3, 'base'],
      [left + 2, top + 8, left, bottom - 8, 7, 4, 2, 'base'],
      [left + 6, top + 10, left + 6, bottom - 30, 2, 2, 1, 'base'],
      [right + 4, top + 6, right + 6, bottom - 10, 8, 5, -3, 'base'],
      [right - 2, top + 8, right, bottom - 8, 7, 4, -2, 'base'],
      [right - 6, top + 10, right - 6, bottom - 30, 2, 2, -1, 'base'],
      [left + 10, top + 4, left + 8, top + 22, 3, 2, 1, 'shine'],
      [right - 10, top + 4, right - 8, top + 22, 3, 2, -1, 'shine'],
      [right + 8, top + 6, right + 8, bottom - 20, 2, 2, -1, 'rim'],
      [cx - 8, top, cx - 12, top - 7, 2, 1, 2, 'base'],
      [cx + 10, top, cx + 14, top - 6, 2, 1, -2, 'base'],
    ], colors);
    if (style === 'ribbon-long') {
      // Long ribboned hair: extra strands falling past the shoulders.
      drawStrands(g, [
        [left - 8, top + 26, left - 12, bottom + 14, 5, 3, 2, 'base'],
        [right + 8, top + 26, right + 12, bottom + 14, 5, 3, -2, 'base'],
        [left - 10, top + 30, left - 12, bottom + 8, 2, 1, 1, 'shine'],
      ], colors);
    }
  } else if (style === 'ponytail') {
    poly(g, [[left - 5, top + 2], [right + 5, top + 2], [right + 5, top + 22], [right - 2, top + 26], [left + 2, top + 26], [left - 5, top + 22]], hair);
    drawStrands(g, [
      [left - 3, top + 4, left - 5, top + 22, 6, 4, 1, 'dark'],
      [left + 6, top + 2, left + 4, top + 22, 9, 4, 1, 'base'],
      [left + 16, top + 1, left + 15, top + 20, 9, 4, 0, 'base'],
      [cx - 1, top + 1, cx - 1, top + 21, 9, 4, 0, 'base'],
      [right - 16, top + 1, right - 15, top + 20, 9, 4, 0, 'base'],
      [right - 6, top + 2, right - 4, top + 22, 9, 4, -1, 'base'],
      [right + 2, top + 4, right + 16, top + 26, 10, 6, -3, 'base'],
      [right + 4, top + 6, right + 20, top + 46, 8, 5, -4, 'base'],
      [right, top + 8, right + 14, top + 66, 7, 4, -3, 'base'],
      [right + 6, top + 2, right + 24, top + 32, 6, 4, -4, 'base'],
      [left + 12, top + 4, left + 10, top + 18, 3, 2, 0, 'shine'],
      [right + 8, top + 10, right + 18, top + 36, 3, 2, -2, 'shine'],
      [right + 24, top + 26, right + 26, top + 50, 2, 2, -1, 'rim'],
      [cx - 10, top, cx - 14, top - 7, 2, 1, 2, 'base'],
    ], colors);
  } else if (style === 'wavy') {
    poly(g, [[left - 9, top + 2], [right + 9, top + 2], [right + 9, top + 28], [right + 3, top + 34], [left - 3, top + 34], [left - 9, top + 28]], hair);
    drawStrands(g, [
      [left - 7, top + 4, left - 9, top + 32, 6, 4, 3, 'dark'],
      [right + 7, top + 4, right + 9, top + 32, 6, 4, -3, 'dark'],
      [left + 4, top + 2, left + 2, top + 24, 9, 4, 1, 'base'],
      [left + 14, top + 1, left + 13, top + 22, 9, 4, 0, 'base'],
      [cx - 1, top + 1, cx - 1, top + 23, 9, 4, 0, 'base'],
      [right - 14, top + 1, right - 13, top + 22, 9, 4, 0, 'base'],
      [right - 4, top + 2, right - 2, top + 24, 9, 4, -1, 'base'],
      [left - 4, top + 6, left - 8, top + 40, 8, 5, 4, 'base'],
      [left + 2, top + 8, left - 2, top + 44, 7, 4, 3, 'base'],
      [right + 4, top + 6, right + 8, top + 40, 8, 5, -4, 'base'],
      [right - 2, top + 8, right + 2, top + 44, 7, 4, -3, 'base'],
      [left + 10, top + 4, left + 8, top + 20, 3, 2, 1, 'shine'],
      [right - 10, top + 4, right - 8, top + 20, 3, 2, -1, 'shine'],
      [right + 9, top + 6, right + 9, top + 36, 2, 2, -1, 'rim'],
      [cx - 8, top, cx - 12, top - 7, 2, 1, 2, 'base'],
      [cx + 10, top, cx + 14, top - 6, 2, 1, -2, 'base'],
    ], colors);
  } else if (style === 'helm') {
    // A horned helm with a gold ridge, silver hair escaping beneath it.
    const helmGrad = vgrad(g, cx, top - 2, top + 16, [[0, lighten(colors.dress, 0.35)], [0.5, colors.dress], [1, shade(colors.dress, 0.6)]]);
    R(g, left - 5, top - 2, right - left + 10, 18, helmGrad);
    R(g, left - 5, top - 2, right - left + 10, 3, colors.accent);
    R(g, left - 5, top + 13, right - left + 10, 3, shade(colors.dress, 0.55));
    R(g, cx - 2, top - 2, 4, 18, lighten(colors.dress, 0.3));
    R(g, left + 8, top - 10, 5, 10, colors.accent);
    R(g, right - 13, top - 10, 5, 10, colors.accent);
    drawStrands(g, [
      [left - 2, top + 16, left - 4, top + 50, 6, 4, 1, 'base'],
      [left + 4, top + 16, left + 2, top + 46, 5, 4, 0, 'base'],
      [right + 2, top + 16, right + 4, top + 50, 6, 4, -1, 'base'],
      [right - 4, top + 16, right - 2, top + 46, 5, 4, 0, 'base'],
      [left - 2, top + 18, left - 4, top + 44, 2, 1, 1, 'shine'],
      [right + 2, top + 18, right + 4, top + 44, 2, 1, -1, 'shine'],
      [right + 4, top + 18, right + 6, top + 46, 1, 1, -1, 'rim'],
    ], colors);
  }
  // Face opening: skin shows below the fringe, with the hair's shadow on the forehead.
  R(g, left, top + 22, right - left, 5, hair);
  poly(g, [[left + 2, top + 27], [right - 2, top + 27], [right - 6, top + 35], [left + 6, top + 35]], 'rgba(60,20,30,0.20)');
}

/**
 * Big detailed anime eyes: three-tone gradient iris, shaped pupil, twin catchlights plus
 * a lower reflection arc, clustered upper lashes with flicked ends, a hint of lower
 * lashes, and a per-champion eyeliner/accent colour.
 */
function drawEyesPortrait(g, left, right, y, iris, expr, accent) {
  const w = 15;
  const h = expr === 'desperate' ? 11 : expr === 'defeated' ? 3 : 9;
  const irisGrad = vgrad(g, 0, y, y + h, [[0, lighten(iris, 0.35)], [0.55, iris], [1, shade(iris, 0.5)]]);
  const liner = shade(accent, 0.65);
  const eyes = [[left, -1], [right, 1]];
  for (const [x, outer] of eyes) {
    if (expr === 'defeated') {
      // Closed eyes: a downcast lash line with flicked ends.
      R(g, x - 1, y + 3, w + 2, 2, '#1a1214');
      strokePath(g, [[x - 1, y + 5], [x - 4, y + 8]], '#1a1214', 2);
      strokePath(g, [[x + w + 1, y + 5], [x + w + 4, y + 8]], '#1a1214', 2);
      R(g, x + 2, y + 5, 3, 2, '#1a1214');
      R(g, x + w - 5, y + 5, 3, 2, '#1a1214');
      continue;
    }
    // Heavy upper lash with clustered, flicked ends at the outer corner.
    R(g, x - 2, y - 2, w + 4, 3, '#1a1214');
    R(g, x - 2, y - 2, 3, 8, '#1a1214');
    R(g, x + w - 1, y - 2, 3, 8, '#1a1214');
    const ox = outer < 0 ? x - 2 : x + w + 2;
    strokePath(g, [[ox, y - 1], [ox + outer * 4, y - 5]], '#1a1214', 2);
    strokePath(g, [[ox + outer * 1, y + 1], [ox + outer * 5, y - 2]], '#1a1214', 2);
    strokePath(g, [[ox + outer * 2, y + 3], [ox + outer * 5, y + 1]], '#1a1214', 1);
    // Eyeliner wing in the champion's accent colour.
    strokePath(g, [[x - 2, y - 2], [x + w + 2, y - 2]], liner, 1);
    strokePath(g, [[ox, y - 2], [ox + outer * 4, y - 5]], liner, 1);
    // Eye white, three-tone gradient iris, shaped pupil.
    R(g, x, y, w, h, '#fdf6ee');
    g.fillStyle = irisGrad;
    g.fillRect(x + 3, y, w - 6, h);
    R(g, x + 3, y, 2, h, shade(iris, 0.7));
    R(g, x + w - 5, y, 2, h, shade(iris, 0.7));
    R(g, x + 6, y + 1, 3, h - 1, '#1a1214');
    // Twin catchlights plus a lower reflection arc.
    R(g, x + 3, y + 1, 3, 3, '#ffffff');
    R(g, x + w - 4, y + h - 3, 2, 2, '#ffffff');
    R(g, x + 4, y + h - 1, w - 8, 1, lighten(iris, 0.6));
    // A hint of lower lashes.
    R(g, x + 3, y + h + 1, 2, 2, '#1a1214');
    R(g, x + w - 5, y + h + 1, 2, 2, '#1a1214');
    if (expr === 'confident') {
      // Half-lidded, dominant look.
      R(g, x - 1, y - 2, w + 2, 4, '#1a1214');
    }
  }
}

/** Ears with inner detail and a rim-light edge, where the hairstyle leaves them visible. */
function drawEarsPortrait(g, colors, left, right) {
  const skin = colors.skin;
  R(g, left - 4, 84, 5, 12, skin);
  R(g, right - 1, 84, 5, 12, skin);
  R(g, left - 4, 84, 5, 2, shade(skin, 0.7));
  R(g, right - 1, 84, 5, 2, shade(skin, 0.7));
  R(g, left - 2, 88, 2, 5, shade(skin, 0.75));
  R(g, right + 1, 88, 2, 5, shade(skin, 0.75));
  R(g, left - 4, 84, 1, 12, lighten(skin, 0.4));
  R(g, right + 3, 84, 1, 12, lighten(skin, 0.4));
}

/**
 * Brows, mouth and blush for an expression state — plus the sculpted face: cheek-plane
 * cel shadows (two levels), a jaw/chin line, nose bridge and tip shadow, and lips with
 * a soft colour gradient and highlight.
 */
function drawFacePortrait(g, colors, cx, expr) {
  const trim = colors.trim;
  const skin = colors.skin;
  // Cheek planes: hard-edged cel shadow, then a deeper second shadow inside it.
  poly(g, [[52, 86], [64, 86], [58, 106], [52, 102]], shade(skin, 0.85));
  poly(g, [[108, 86], [96, 86], [102, 106], [108, 102]], shade(skin, 0.85));
  poly(g, [[52, 92], [58, 92], [55, 102], [52, 100]], shade(skin, 0.7));
  poly(g, [[108, 92], [102, 92], [105, 102], [108, 100]], shade(skin, 0.7));
  // Jaw and chin line.
  strokePath(g, [[56, 110], [66, 121], [80, 125], [94, 121], [104, 110]], shade(skin, 0.55), 2);
  // Nose: bridge shadow, tip shadow, nostrils.
  poly(g, [[78, 80], [82, 80], [81, 94], [79, 94]], 'rgba(120,60,40,0.18)');
  poly(g, [[77, 94], [83, 94], [80, 98]], shade(skin, 0.75));
  R(g, 77, 97, 2, 1, '#7c2f26');
  R(g, 81, 97, 2, 1, '#7c2f26');
  // Chin highlight under the lip.
  R(g, cx - 3, 116, 6, 2, lighten(skin, 0.25));
  if (expr === 'confident') {
    R(g, cx - 20, 66, 13, 3, trim);
    R(g, cx + 7, 66, 13, 3, trim);
    // A small confident smirk: dark upper lip, lighter lower lip, highlight.
    poly(g, [[cx - 6, 107], [cx + 7, 107], [cx + 5, 109], [cx - 4, 109]], '#8e3b2e');
    R(g, cx - 4, 110, 9, 2, '#c25a4a');
    R(g, cx - 1, 110, 3, 1, '#f2a594');
    R(g, cx + 5, 106, 6, 2, '#a34a3a');
    R(g, cx - 20, 96, 7, 4, 'rgba(220,90,90,0.45)');
    R(g, cx + 13, 96, 7, 4, 'rgba(220,90,90,0.45)');
  } else if (expr === 'strained') {
    // Angled brows, gritted teeth with a lip outline, a sweat drop.
    R(g, cx - 20, 64, 13, 3, trim);
    R(g, cx + 7, 68, 13, 3, trim);
    R(g, cx - 8, 104, 16, 2, '#8e3b2e');
    R(g, cx - 8, 106, 16, 5, '#fdf6ee');
    R(g, cx - 8, 106, 16, 2, trim);
    R(g, cx - 8, 109, 16, 2, trim);
    R(g, cx + 18, 58, 5, 8, '#bfe3f2');
    R(g, cx - 22, 96, 8, 4, 'rgba(220,90,90,0.55)');
    R(g, cx + 14, 96, 8, 4, 'rgba(220,90,90,0.55)');
  } else if (expr === 'desperate') {
    // Raised brows, open mouth with tongue, sweat.
    R(g, cx - 20, 62, 13, 3, trim);
    R(g, cx + 7, 62, 13, 3, trim);
    poly(g, [[cx - 5, 104], [cx + 5, 104], [cx + 4, 112], [cx - 4, 112]], '#7c2f26');
    R(g, cx - 3, 108, 6, 4, '#c25a4a');
    R(g, cx - 3, 106, 6, 1, '#f2a594');
    R(g, cx + 20, 56, 5, 8, '#bfe3f2');
    R(g, cx - 25, 60, 5, 8, '#bfe3f2');
    R(g, cx - 22, 96, 9, 5, 'rgba(220,90,90,0.65)');
    R(g, cx + 13, 96, 9, 5, 'rgba(220,90,90,0.65)');
  } else if (expr === 'defeated') {
    // Downcast brows, small downturned mouth with lip shading.
    R(g, cx - 20, 68, 13, 3, trim);
    R(g, cx + 7, 68, 13, 3, trim);
    poly(g, [[cx - 5, 109], [cx + 5, 109], [cx + 3, 111], [cx - 3, 111]], '#8e3b2e');
    R(g, cx - 4, 112, 8, 1, '#c25a4a');
    R(g, cx - 22, 98, 8, 4, 'rgba(220,90,90,0.7)');
    R(g, cx + 14, 98, 8, 4, 'rgba(220,90,90,0.7)');
  }
}

/** Race features on a portrait (160x200): elf ears, oni horns, fin ears, fox ears, horns/scales. */
function drawRacePortrait(g, race, colors, cx, top, left, right, queen) {
  if (race === 'elf' || race === 'dark-elf') {
    // Long pointed ears sweeping out from the hair, with inner shading and rim light.
    poly(g, [[left, top + 30], [left - 16, top + 30], [left - 18, top + 34], [left, top + 36]], colors.skin);
    poly(g, [[right, top + 30], [right + 16, top + 30], [right + 18, top + 34], [right, top + 36]], colors.skin);
    R(g, left - 16, top + 30, 16, 2, shade(colors.skin, 0.75));
    R(g, right, top + 30, 16, 2, shade(colors.skin, 0.75));
    R(g, left - 16, top + 30, 16, 1, lighten(colors.skin, 0.4));
    R(g, right, top + 30, 16, 1, lighten(colors.skin, 0.4));
    R(g, left - 12, top + 33, 8, 1, shade(colors.skin, 0.7));
    R(g, right + 4, top + 33, 8, 1, shade(colors.skin, 0.7));
    if (race === 'dark-elf') {
      R(g, left - 16, top + 34, 16, 2, colors.accent);
      R(g, right, top + 34, 16, 2, colors.accent);
    }
  } else if (race === 'oni') {
    // Two short red horns above the hairline, with a bright ridge and a dark base band.
    R(g, cx - 26, top - 8, 8, 14, '#d8d8e0');
    R(g, cx + 18, top - 8, 8, 14, '#d8d8e0');
    R(g, cx - 26, top - 10, 8, 3, '#ffffff');
    R(g, cx + 18, top - 10, 8, 3, '#ffffff');
    R(g, cx - 24, top - 8, 2, 14, '#ffffff');
    R(g, cx + 20, top - 8, 2, 14, '#ffffff');
    R(g, cx - 26, top + 4, 8, 2, colors.accent);
    R(g, cx + 18, top + 4, 8, 2, colors.accent);
  } else if (race === 'lamia') {
    // Fin ears: small green fins at the sides of the head, gold-edged.
    poly(g, [[left, top + 26], [left - 8, top + 30], [left - 8, top + 42], [left, top + 40]], colors.hair);
    poly(g, [[right, top + 26], [right + 8, top + 30], [right + 8, top + 42], [right, top + 40]], colors.hair);
    R(g, left - 8, top + 26, 3, 16, colors.accent);
    R(g, right + 5, top + 26, 3, 16, colors.accent);
    R(g, left - 6, top + 30, 2, 10, lighten(colors.hair, 0.4));
    R(g, right + 4, top + 30, 2, 10, lighten(colors.hair, 0.4));
  } else if (race === 'fox') {
    // Tall fox ears with pink inner ear, shaded inner fold and rim light.
    poly(g, [[cx - 26, top + 2], [cx - 26, top - 22], [cx - 14, top - 24], [cx - 14, top + 2]], colors.hair);
    poly(g, [[cx + 14, top + 2], [cx + 14, top - 24], [cx + 26, top - 22], [cx + 26, top + 2]], colors.hair);
    R(g, cx - 23, top - 18, 6, 14, '#f2b8c8');
    R(g, cx + 17, top - 18, 6, 14, '#f2b8c8');
    R(g, cx - 22, top - 16, 2, 10, shade('#f2b8c8', 0.7));
    R(g, cx + 20, top - 16, 2, 10, shade('#f2b8c8', 0.7));
    R(g, cx - 26, top - 22, 12, 3, lighten(colors.hair, 0.4));
    R(g, cx + 14, top - 22, 12, 3, lighten(colors.hair, 0.4));
    R(g, cx - 26, top - 22, 2, 24, lighten(colors.hair, 0.35));
    R(g, cx + 24, top - 22, 2, 24, lighten(colors.hair, 0.35));
  } else if (race === 'dragonborn') {
    // Curved horns with a bright ridge, and faceted scale patches on the cheek.
    poly(g, [[cx - 30, top + 6], [cx - 32, top - 14], [cx - 24, top - 12], [cx - 22, top + 6]], '#e8d8b0');
    poly(g, [[cx + 30, top + 6], [cx + 32, top - 14], [cx + 24, top - 12], [cx + 22, top + 6]], '#e8d8b0');
    R(g, cx - 30, top - 12, 2, 16, '#ffffff');
    R(g, cx + 28, top - 12, 2, 16, '#ffffff');
    R(g, cx - 18, 92, 4, 4, colors.accent);
    R(g, cx + 14, 92, 4, 4, colors.accent);
    R(g, cx - 18, 98, 4, 3, shade(colors.accent, 0.7));
    R(g, cx + 14, 98, 4, 3, shade(colors.accent, 0.7));
    R(g, cx - 17, 92, 1, 4, '#ffffff');
    R(g, cx + 15, 92, 1, 4, '#ffffff');
  } else if (race === 'demon') {
    // Grand crown with curved demon horns (grander in queen form) and faceted crown gems.
    const h = queen ? 26 : 16;
    R(g, cx - 22, top - 12, 44, 12, colors.accent);
    R(g, cx - 22, top - 12, 44, 2, lighten(colors.accent, 0.45));
    R(g, cx - 22, top - 2, 44, 2, shade(colors.accent, 0.5));
    for (let i = -1; i <= 1; i += 1) R(g, cx + i * 16 - 3, top - 20, 6, 10, colors.accent);
    poly(g, [[cx - 40, top + 12], [cx - 42, top - h], [cx - 33, top - h - 2], [cx - 31, top + 12]], '#e8d8b0');
    poly(g, [[cx + 40, top + 12], [cx + 42, top - h], [cx + 33, top - h - 2], [cx + 31, top + 12]], '#e8d8b0');
    R(g, cx - 42, top - h - 2, 9, 5, '#e8d8b0');
    R(g, cx + 33, top - h - 2, 9, 5, '#e8d8b0');
    R(g, cx - 42, top - h - 2, 2, h + 14, '#ffffff');
    R(g, cx + 40, top - h - 2, 2, h + 14, '#ffffff');
    gem(g, cx - 3, top - 6, 4, '#e5534b');
    gem(g, cx - 19, top - 8, 3, '#f2c94c');
    gem(g, cx + 13, top - 8, 3, '#f2c94c');
  }
}

/** An embroidered chest motif: rose, thorn, star or bow. */
function drawMotif(g, motif, cx, cy, color) {
  const dark = shade(color, 0.55);
  if (motif === 'rose') {
    g.fillStyle = color;
    g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = dark;
    g.beginPath(); g.arc(cx, cy, 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = lighten(color, 0.4);
    g.beginPath(); g.arc(cx, cy, 2, 0, Math.PI * 2); g.fill();
    R(g, cx - 1, cy - 1, 2, 2, '#ffffff');
  } else if (motif === 'thorn') {
    poly(g, [[cx - 2, cy - 8], [cx + 2, cy - 8], [cx - 1, cy + 8], [cx - 5, cy + 8]], color);
    poly(g, [[cx + 2, cy - 2], [cx + 9, cy - 6], [cx + 8, cy], [cx + 2, cy + 2]], shade(color, 0.7));
    poly(g, [[cx - 2, cy + 2], [cx - 9, cy - 2], [cx - 8, cy + 4], [cx - 2, cy + 6]], shade(color, 0.7));
    sparkle(g, cx, cy - 8, 2);
  } else if (motif === 'star') {
    poly(g, [[cx, cy - 8], [cx + 2, cy - 2], [cx + 8, cy], [cx + 2, cy + 2], [cx, cy + 8], [cx - 2, cy + 2], [cx - 8, cy], [cx - 2, cy - 2]], color);
    poly(g, [[cx, cy - 8], [cx + 2, cy - 2], [cx, cy], [cx - 2, cy - 2]], lighten(color, 0.45));
    sparkle(g, cx + 5, cy - 5, 2);
  } else if (motif === 'bow') {
    poly(g, [[cx, cy], [cx - 9, cy - 5], [cx - 9, cy + 5]], color);
    poly(g, [[cx, cy], [cx + 9, cy - 5], [cx + 9, cy + 5]], color);
    R(g, cx - 2, cy - 2, 4, 4, dark);
    R(g, cx - 1, cy - 1, 2, 2, '#ffffff');
  }
}

/**
 * Ornate costume details: fold shading, embroidered motif, faceted gem brooch, three-layer
 * gold trim, scalloped lace/frill layers with their own shading, and fabric sheen bands.
 */
function drawCostumePortrait(g, champ, colors, expr, queen) {
  const dress = colors.dress;
  const dark = shade(dress, 0.6);
  const deep = shade(dress, 0.45);
  const art = ART[champ.id];
  // Shoulders and high-collared dress, with a soft vertical gradient.
  const dressGrad = vgrad(g, 80, 152, 200, [[0, lighten(dress, 0.15)], [0.5, dress], [1, dark]]);
  g.fillStyle = dressGrad;
  g.fillRect(28, 152, 104, 48);
  R(g, 28, 152, 104, 7, colors.trim);
  // Fold shading: hard-edged diagonal folds, two levels deep.
  poly(g, [[40, 160], [58, 160], [48, 200], [36, 200]], dark);
  poly(g, [[104, 160], [122, 160], [128, 200], [112, 200]], dark);
  poly(g, [[44, 168], [52, 168], [48, 200], [42, 200]], deep);
  poly(g, [[110, 168], [118, 168], [120, 200], [114, 200]], deep);
  poly(g, [[74, 160], [86, 160], [84, 200], [76, 200]], shade(dress, 0.8));
  // Warm gold rim light on the lit shoulder edge.
  R(g, 130, 152, 2, 48, 'rgba(242,201,76,0.45)');
  R(g, 28, 152, 2, 48, 'rgba(0,0,0,0.25)');
  if (champ.id === 'valeria') {
    // Scale pauldrons: overlapping rows of metal scales on the shoulders.
    for (const px of [22, 112]) {
      for (let row = 0; row < 2; row += 1) {
        for (let i = 0; i < 4; i += 1) {
          const sx = px + i * 6 + (row % 2) * 3;
          const sy = 146 + row * 5;
          g.fillStyle = row === 0 ? lighten(colors.accent, 0.25) : colors.accent;
          g.beginPath(); g.arc(sx + 3, sy + 3, 4, Math.PI, 0); g.fill();
          g.fillStyle = shade(colors.accent, 0.6);
          g.fillRect(sx, sy + 3, 6, 1);
        }
      }
    }
  } else if (champ.id !== 'maid') {
    // Epaulettes with gold fringe.
    R(g, 22, 148, 26, 10, colors.accent);
    R(g, 112, 148, 26, 10, colors.accent);
    R(g, 22, 148, 26, 2, lighten(colors.accent, 0.45));
    R(g, 112, 148, 26, 2, lighten(colors.accent, 0.45));
    for (let i = 0; i < 5; i += 1) {
      R(g, 24 + i * 5, 158, 2, 7, colors.accent);
      R(g, 114 + i * 5, 158, 2, 7, colors.accent);
    }
  }
  // Scalloped lace row across the chest, each scallop shaded.
  for (let i = 0; i < 7; i += 1) {
    const sx = 52 + i * 8;
    g.fillStyle = lighten(dress, 0.25);
    g.beginPath(); g.arc(sx + 4, 166, 4, 0, Math.PI); g.fill();
    g.fillStyle = dark;
    g.fillRect(sx, 166, 8, 1);
  }
  // Frill rows down the chest, each with a shadow line.
  for (let i = 0; i < 3; i += 1) {
    R(g, 52, 172 + i * 8, 56, 3, shade(dress, 0.85));
    R(g, 52, 175 + i * 8, 56, 1, deep);
  }
  if (champ.id === 'maid') {
    // The head maid's formal uniform: a white apron over the black dress, a lace
    // collar, and her pocket watch on a gold chain across the chest.
    R(g, 56, 158, 48, 42, '#f4ead8');
    R(g, 56, 158, 48, 2, '#ffffff');
    R(g, 56, 198, 48, 2, shade('#f4ead8', 0.7));
    for (let i = 0; i < 6; i += 1) {
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(60 + i * 8, 160, 2, 0, Math.PI); g.fill();
    }
    R(g, 58, 168, 44, 1, shade('#f4ead8', 0.8));
    R(g, 58, 182, 44, 1, shade('#f4ead8', 0.8));
    strokePath(g, [[64, 162], [72, 176], [80, 180], [88, 176], [94, 186]], colors.accent, 1);
    g.fillStyle = colors.accent;
    g.beginPath(); g.arc(94, 190, 5, 0, Math.PI * 2); g.fill();
    R(g, 93, 189, 2, 2, '#ffffff');
    R(g, 94, 184, 1, 3, colors.accent);
  }
  // High collar: three-layer gold trim — dark edge, gold, bright highlight core.
  R(g, 58, 140, 44, 16, colors.trim);
  R(g, 58, 140, 44, 2, shade(colors.trim, 0.6));
  R(g, 62, 140, 36, 4, colors.accent);
  R(g, 62, 140, 36, 1, lighten(colors.accent, 0.5));
  R(g, 58, 154, 44, 2, shade(colors.trim, 0.6));
  // Embroidered motif on the chest.
  drawMotif(g, art.motif, 80, 186, colors.accent);
  // Ribbon bow and faceted gem brooch.
  R(g, 66, 158, 12, 8, colors.accent);
  R(g, 82, 158, 12, 8, colors.accent);
  R(g, 66, 158, 12, 2, lighten(colors.accent, 0.4));
  R(g, 82, 158, 12, 2, lighten(colors.accent, 0.4));
  R(g, 78, 160, 4, 5, colors.accent);
  gem(g, 80, 180, 5, colors.accent);
  // Sheen bands on the dress.
  R(g, 40, 152, 4, 48, 'rgba(255,255,255,0.12)');
  R(g, 116, 152, 4, 48, 'rgba(255,255,255,0.12)');
  R(g, 60, 160, 2, 36, 'rgba(255,255,255,0.08)');
  if (queen) {
    R(g, 28, 152, 104, 4, '#e5534b');
    R(g, 58, 140, 44, 4, '#e5534b');
  }
}

/** Headgear and signature accessories for a portrait. */
function drawExtraPortrait(g, champ, colors, cx, top) {
  const extra = ART[champ.id].extra;
  if (extra === 'tiara') {
    R(g, cx - 18, top - 2, 36, 5, colors.accent);
    R(g, cx - 18, top - 2, 36, 1, lighten(colors.accent, 0.5));
    R(g, cx - 3, top - 12, 6, 12, colors.accent);
    R(g, cx - 16, top - 8, 5, 8, colors.accent);
    R(g, cx + 11, top - 8, 5, 8, colors.accent);
    gem(g, cx, top - 12, 3, '#c9a227');
    if (champ.id === 'selene') {
      // Selene's signature: a hairpin dart, gold with a moonstone tip.
      poly(g, [[cx + 14, top + 8], [cx + 28, top + 2], [cx + 26, top + 8], [cx + 14, top + 12]], colors.accent);
      gem(g, cx + 28, top + 3, 3, '#bfe3f2');
    }
  } else if (extra === 'headband') {
    // Mira's headband: dark edge, gold, bright core, centre gem.
    R(g, cx - 24, top + 3, 48, 4, shade(colors.accent, 0.55));
    R(g, cx - 24, top + 3, 48, 3, colors.accent);
    R(g, cx - 24, top + 3, 48, 1, lighten(colors.accent, 0.5));
    gem(g, cx, top + 4, 3, colors.accent);
    R(g, cx - 24, top + 3, 4, 8, colors.accent);
    R(g, cx + 20, top + 3, 4, 8, colors.accent);
  } else if (extra === 'ribbon') {
    // Kaede's signature: a chunky oni hair-tie with a gold bead and cord tails.
    R(g, cx + 16, top + 1, 12, 8, colors.accent);
    R(g, cx + 16, top + 1, 12, 2, lighten(colors.accent, 0.45));
    R(g, cx + 16, top + 7, 12, 2, shade(colors.accent, 0.5));
    gem(g, cx + 22, top + 5, 3, colors.accent);
    R(g, cx + 18, top + 9, 4, 10, colors.accent);
    R(g, cx + 24, top + 9, 4, 10, shade(colors.accent, 0.7));
  } else if (extra === 'fin-ears') {
    // Vespera's signature: a gold circlet with a centre gem.
    R(g, cx - 22, top + 24, 44, 3, colors.accent);
    R(g, cx - 22, top + 24, 44, 1, lighten(colors.accent, 0.5));
    gem(g, cx, top + 25, 3, colors.accent);
  } else if (extra === 'hat') {
    R(g, cx - 38, top - 2, 76, 6, colors.trim);
    R(g, cx - 38, top - 2, 76, 2, lighten(colors.trim, 0.3));
    R(g, cx - 20, top - 22, 40, 20, colors.trim);
    R(g, cx - 20, top - 22, 40, 3, lighten(colors.trim, 0.35));
    R(g, cx - 20, top - 6, 40, 4, colors.accent);
    R(g, cx - 20, top - 6, 40, 1, lighten(colors.accent, 0.5));
    gem(g, cx, top - 12, 3, colors.accent);
    if (champ.id === 'ophelia') {
      // Ophelia's signature: vial earrings, dangling below the hair with glowing liquid.
      for (const ex of [cx - 30, cx + 26]) {
        R(g, ex, 96, 1, 6, colors.accent);
        R(g, ex - 2, 102, 5, 8, colors.accent);
        R(g, ex - 2, 102, 5, 2, lighten(colors.accent, 0.5));
        R(g, ex - 1, 105, 3, 4, lighten(colors.accent, 0.3));
        R(g, ex - 1, 103, 1, 1, '#ffffff');
      }
    }
  } else if (extra === 'fox-ears') {
    if (champ.id === 'suzune') {
      // Suzune's signature: little gold fox bells on the ear tips.
      for (const bx of [cx - 20, cx + 20]) {
        g.fillStyle = colors.accent;
        g.beginPath(); g.arc(bx, top - 18, 4, 0, Math.PI * 2); g.fill();
        R(g, bx - 1, top - 21, 2, 2, '#ffffff');
        R(g, bx - 1, top - 15, 2, 2, shade(colors.accent, 0.55));
      }
    }
  } else if (extra === 'plume') {
    R(g, cx - 3, top - 22, 6, 20, colors.accent);
    R(g, cx - 8, top - 28, 16, 8, colors.accent);
    R(g, cx - 8, top - 28, 16, 2, lighten(colors.accent, 0.45));
    R(g, cx - 3, top - 22, 2, 20, lighten(colors.accent, 0.4));
  } else if (extra === 'ribbon-bow') {
    // Ren's big ribbon bow: folded loops with shading, tails and a gem knot.
    poly(g, [[cx - 3, top + 12], [cx - 28, top + 4], [cx - 28, top + 20]], colors.accent);
    poly(g, [[cx + 3, top + 12], [cx + 28, top + 4], [cx + 28, top + 20]], colors.accent);
    poly(g, [[cx - 3, top + 12], [cx - 28, top + 4], [cx - 26, top + 8], [cx - 3, top + 14]], lighten(colors.accent, 0.4));
    poly(g, [[cx + 3, top + 12], [cx + 28, top + 4], [cx + 26, top + 8], [cx + 3, top + 14]], lighten(colors.accent, 0.4));
    gem(g, cx, top + 12, 4, colors.accent);
    R(g, cx - 22, top + 18, 5, 12, colors.accent);
    R(g, cx + 17, top + 18, 5, 12, shade(colors.accent, 0.7));
    R(g, cx - 22, top + 18, 5, 2, lighten(colors.accent, 0.45));
  } else if (extra === 'crown-horns') {
    // The Mistress's hairpins: two gold pins with red gems above the crown.
    for (const px of [cx - 30, cx + 24]) {
      R(g, px, top - 6, 6, 3, colors.accent);
      gem(g, px + 3, top - 7, 2, '#e5534b');
    }
  } else if (extra === 'coins') {
    // Colette's signature: a circlet of gold coins across the hairline, with a
    // single coin hairpin and a gem-set clasp at the temple.
    for (let i = 0; i < 5; i += 1) {
      const coinX = cx - 20 + i * 10;
      g.fillStyle = colors.accent;
      g.beginPath(); g.arc(coinX, top + 6, 4, 0, Math.PI * 2); g.fill();
      R(g, coinX - 1, top + 3, 2, 2, '#ffffff');
      R(g, coinX - 1, top + 8, 2, 2, shade(colors.accent, 0.55));
    }
    R(g, cx + 24, top - 2, 3, 14, colors.accent);
    g.fillStyle = colors.accent;
    g.beginPath(); g.arc(cx + 25, top - 4, 5, 0, Math.PI * 2); g.fill();
    gem(g, cx + 25, top - 4, 2, '#e5534b');
  } else if (extra === 'maid') {
    // Seraphine's signature: a white lace maid headdress across the hairline, with
    // two silver hair sticks — her hidden darts — crossed above it, gem-tipped.
    R(g, cx - 26, top + 2, 52, 6, '#f4ead8');
    R(g, cx - 26, top + 2, 52, 1, '#ffffff');
    R(g, cx - 26, top + 7, 52, 1, shade('#f4ead8', 0.7));
    for (let i = 0; i < 6; i += 1) {
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(cx - 22 + i * 9, top + 9, 2, 0, Math.PI); g.fill();
    }
    // Two hair sticks, crossed: silver rods with gem tips.
    strokePath(g, [[cx - 30, top - 12], [cx + 26, top + 2]], '#d8d8e0', 2);
    strokePath(g, [[cx + 30, top - 12], [cx - 26, top + 2]], '#c8c8d8', 2);
    gem(g, cx - 30, top - 12, 3, colors.accent);
    gem(g, cx + 30, top - 12, 3, colors.accent);
    R(g, cx - 30, top - 12, 2, 2, '#ffffff');
    R(g, cx + 30, top - 12, 2, 2, '#ffffff');
  }
}

/** The large dialogue / gallery portrait (160x200). `expr` is one of the four states. */
function buildPortrait(champ, expr, queen) {
  const c = makeCanvas(160, 200);
  const g = c.getContext('2d');
  const colors = queen && champ.queenColors ? champ.queenColors : champ.colors;
  const art = ART[champ.id];
  const cx = 80;
  // Backdrop: deep arena purple with a gilded frame and a glow.
  R(g, 0, 0, 160, 200, queen ? '#1c0608' : '#160a1c');
  const glow = g.createRadialGradient(80, 80, 10, 80, 80, 110);
  glow.addColorStop(0, queen ? 'rgba(229,83,75,0.35)' : 'rgba(201,162,39,0.25)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 160, 200);
  R(g, 8, 8, 144, 184, shade(colors.dress, 0.55));
  R(g, 8, 8, 144, 5, colors.accent);
  R(g, 8, 187, 144, 5, colors.accent);
  R(g, 8, 8, 5, 184, colors.accent);
  R(g, 147, 8, 5, 184, colors.accent);
  R(g, 14, 14, 132, 132, shade(colors.dress, 0.8));
  // Race features that sit behind the hair.
  drawRacePortrait(g, art.race, colors, cx, 34, 52, 108, queen);
  // Neck with a soft gradient, a shadow under the chin, and collarbone shading.
  const neckGrad = vgrad(g, 80, 122, 144, [[0, shade(colors.skin, 0.7)], [0.4, colors.skin], [1, shade(colors.skin, 0.85)]]);
  g.fillStyle = neckGrad;
  g.fillRect(68, 122, 24, 22);
  R(g, 68, 122, 24, 5, shade(colors.skin, 0.75));
  strokePath(g, [[70, 138], [76, 134], [80, 135]], shade(colors.skin, 0.65), 1);
  strokePath(g, [[90, 138], [84, 134], [80, 135]], shade(colors.skin, 0.65), 1);
  // Face: soft skin gradient, bold dark edge, cheek-plane shading.
  const faceGrad = vgrad(g, 80, 42, 126, [[0, lighten(colors.skin, 0.12)], [0.6, colors.skin], [1, shade(colors.skin, 0.9)]]);
  g.fillStyle = faceGrad;
  g.fillRect(52, 42, 56, 84);
  R(g, 52, 42, 4, 84, colors.trim);
  R(g, 104, 42, 4, 84, colors.trim);
  R(g, 52, 122, 56, 5, colors.trim);
  // Cel shading on the face: a soft shadow on one side.
  R(g, 52, 42, 8, 84, 'rgba(0,0,0,0.08)');
  drawEarsPortrait(g, colors, 52, 108);
  drawHairPortrait(g, art.hair, colors, 34, 52, 108, 150);
  drawExtraPortrait(g, champ, colors, cx, 34);
  drawEyesPortrait(g, 60, 86, 76, colors.accent, expr, colors.accent);
  drawFacePortrait(g, colors, cx, expr);
  drawCostumePortrait(g, champ, colors, expr, queen);
  // The prop, resting at the frame's edge.
  if (art.prop === 'whip') drawProp(g, 'whip', colors, 140, 192, 52, 1);
  else if (art.prop === 'rapier') drawProp(g, 'rapier', colors, 138, 192, 64, 1);
  else if (art.prop === 'sceptre') drawProp(g, 'sceptre', colors, 140, 192, 64, 1);
  else if (art.prop === 'fans') drawProp(g, 'fans', colors, 138, 192, 40, 1);
  else if (art.prop === 'daggers') drawProp(g, 'daggers', colors, 140, 192, 44, 1);
  else if (art.prop === 'ledger') drawProp(g, 'ledger', colors, 140, 192, 40, 1);
  else if (art.prop === 'tray') drawProp(g, 'tray', colors, 140, 192, 40, 1);
  return c;
}

/** A prop (weapon / accessory) drawn at the figure's right hand. Blades use a metal gradient and gem pommels. */
function drawProp(g, prop, colors, x, y, len, scale) {
  const outline = colors.trim;
  if (prop === 'longsword' || prop === 'sword' || prop === 'greatsword' || prop === 'rapier') {
    const w = prop === 'greatsword' ? 7 * scale : prop === 'rapier' ? 2.5 * scale : 4 * scale;
    const metal = g.createLinearGradient(x - 1, 0, x + w + 1, 0);
    metal.addColorStop(0, '#8a94a3');
    metal.addColorStop(0.35, '#f4f7fa');
    metal.addColorStop(0.65, '#c9d2dc');
    metal.addColorStop(1, '#8a94a3');
    R(g, x - 1, y - len, w + 2, len * 0.8, outline);
    g.fillStyle = metal;
    g.fillRect(x, y - len, w, len * 0.8);
    R(g, x, y - len, 1, len * 0.8, '#ffffff');
    R(g, x - 2, y - len * 0.2, w + 4, 4, colors.accent);
    R(g, x - 2, y - len * 0.2, w + 4, 1, lighten(colors.accent, 0.5));
    R(g, x, y - len * 0.2 + 4, w, 8 * scale, colors.prop);
    gem(g, x + w / 2, y - len * 0.2 + 8 * scale + 3, Math.max(2, 2.5 * scale), colors.accent);
    if (prop === 'rapier') R(g, x - 4, y - len * 0.2, w + 8, 3, colors.accent);
  } else if (prop === 'kanabo') {
    R(g, x - 2, y - len, 6 * scale, len * 0.8, outline);
    R(g, x - 1, y - len, 4 * scale, len * 0.8, colors.prop);
    R(g, x - 1, y - len, 1, len * 0.8, lighten(colors.prop, 0.35));
    R(g, x - 4, y - len, 10 * scale, 6, outline);
    R(g, x - 5, y - len + 8, 12 * scale, 4, colors.prop);
    // Iron studs down the club.
    for (let i = 0; i < 3; i += 1) {
      R(g, x - 1, y - len + 16 + i * 14, 4 * scale, 3, shade(colors.prop, 0.6));
      R(g, x, y - len + 16 + i * 14, 2, 1, '#ffffff');
    }
    R(g, x - 2, y - len * 0.2, 8 * scale, 4, colors.accent);
    gem(g, x + 1, y - len + 2, 3 * scale, colors.accent);
  } else if (prop === 'whip') {
    for (let i = 0; i < 3; i += 1) {
      R(g, x - 8 * scale, y - 6 * scale - i * 5 * scale, 16 * scale, 3 * scale, colors.prop);
      R(g, x - 8 * scale, y - 6 * scale - i * 5 * scale, 16 * scale, 1, outline);
      R(g, x - 8 * scale, y - 6 * scale - i * 5 * scale, 4 * scale, 1, lighten(colors.prop, 0.4));
    }
    R(g, x + 6 * scale, y - 20 * scale, 3, 20 * scale, colors.prop);
    gem(g, x + 7 * scale, y - 20 * scale, 3 * scale, colors.accent);
  } else if (prop === 'daggers') {
    for (const dx of [-4, 4]) {
      const metal = g.createLinearGradient(x + dx - 1, 0, x + dx + 3, 0);
      metal.addColorStop(0, '#8a94a3');
      metal.addColorStop(0.5, '#f4f7fa');
      metal.addColorStop(1, '#8a94a3');
      R(g, x + dx - 1, y - len, 4, len * 0.7, outline);
      g.fillStyle = metal;
      g.fillRect(x + dx, y - len, 2, len * 0.7);
      R(g, x + dx - 2, y - len * 0.3, 6, 3, colors.accent);
      gem(g, x + dx + 1, y - len * 0.3 + 5, 2, colors.accent);
    }
  } else if (prop === 'fans') {
    // Two open war fans with rib lines and a gem rivet.
    for (const dx of [-8, 2]) {
      R(g, x + dx, y - len, 14, len * 0.5, colors.accent);
      R(g, x + dx, y - len, 14, 3, colors.prop);
      R(g, x + dx, y - len, 14, 1, lighten(colors.accent, 0.45));
      R(g, x + dx + 3, y - len + 4, 2, len * 0.4, colors.prop);
      R(g, x + dx + 9, y - len + 4, 2, len * 0.4, colors.prop);
      gem(g, x + dx + 7, y - len + 3, 2, colors.prop);
    }
  } else if (prop === 'sceptre') {
    R(g, x - 1, y - len, 3, len, outline);
    R(g, x, y - len, 1, len, colors.prop);
    R(g, x, y - len, 1, len, lighten(colors.prop, 0.4));
    gem(g, x + 1, y - len - 5, 6, colors.accent);
    R(g, x - 6, y - len - 10, 13, 2, colors.accent);
  } else if (prop === 'ledger') {
    // Colette's golden ledger: a bound book with a gold spine, page edges and a gem clasp.
    R(g, x - 8 * scale, y - len, 16 * scale, len * 0.7, outline);
    R(g, x - 7 * scale, y - len + 1, 14 * scale, len * 0.7 - 2, colors.trim);
    R(g, x - 7 * scale, y - len + 1, 3 * scale, len * 0.7 - 2, colors.accent);
    R(g, x - 7 * scale, y - len + 1, 3 * scale, 2, lighten(colors.accent, 0.5));
    R(g, x + 4 * scale, y - len + 1, 3 * scale, len * 0.7 - 2, '#f4ead8');
    R(g, x + 4 * scale, y - len + 4, 3 * scale, 1, shade('#f4ead8', 0.7));
    R(g, x + 4 * scale, y - len + 8, 3 * scale, 1, shade('#f4ead8', 0.7));
    gem(g, x, y - len + Math.round(len * 0.35), 3 * scale, colors.accent);
  } else if (prop === 'tray') {
    // Seraphine's silver tray: a polished ellipse with a raised rim, a bright
    // highlight band and a sparkle — thrown like a discus, served like a lady.
    const w = 22 * scale;
    const h = 7 * scale;
    g.fillStyle = outline;
    g.beginPath(); g.ellipse(x, y - len * 0.5, w + 2, h + 2, 0, 0, Math.PI * 2); g.fill();
    const metal = g.createLinearGradient(x - w, 0, x + w, 0);
    metal.addColorStop(0, '#8a94a3');
    metal.addColorStop(0.35, '#f4f7fa');
    metal.addColorStop(0.65, '#c9d2dc');
    metal.addColorStop(1, '#8a94a3');
    g.fillStyle = metal;
    g.beginPath(); g.ellipse(x, y - len * 0.5, w, h, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.ellipse(x - w * 0.3, y - len * 0.5 - 1, w * 0.45, h * 0.4, 0, 0, Math.PI * 2); g.fill();
    sparkle(g, x + w * 0.5, y - len * 0.5 - 2, 3 * scale);
    // A small teacup riding the tray.
    R(g, x - 4 * scale, y - len * 0.5 - 8 * scale, 8 * scale, 6 * scale, '#f4ead8');
    R(g, x - 4 * scale, y - len * 0.5 - 8 * scale, 8 * scale, 1, '#ffffff');
    R(g, x + 4 * scale, y - len * 0.5 - 7 * scale, 3 * scale, 4 * scale, '#f4ead8');
  }
}

/** Hair for a battle sprite (120x180 canvas): strand-built, scaled down from the portrait. */
function drawHairFighter(g, style, colors, cx, top, scale) {
  const hair = colors.hair;
  const dark = shade(hair, 0.55);
  const shine = lighten(hair, 0.4);
  const rim = lighten(hair, 0.55);
  if (style === 'bob') {
    // Forehead band only — the face stays open skin below it (brows at top+16).
    poly(g, [[cx - 18, top], [cx + 18, top], [cx + 18, top + 14], [cx - 18, top + 14]], hair);
    strand(g, cx - 12, top, cx - 13, top + 13, 6, 3, 1, hair);
    strand(g, cx, top, cx, top + 12, 6, 3, 0, hair);
    strand(g, cx + 12, top, cx + 13, top + 13, 6, 3, -1, hair);
    strand(g, cx - 17, top + 4, cx - 18, top + 24, 4, 3, 1, dark);
    strand(g, cx + 17, top + 4, cx + 18, top + 24, 4, 3, -1, dark);
    strand(g, cx - 8, top + 3, cx - 9, top + 13, 2, 1, 0, shine);
    strand(g, cx + 16, top + 4, cx + 17, top + 22, 1, 1, -1, rim);
  } else if (style === 'long' || style === 'ribbon-long') {
    // Forehead band plus narrow side falls framing the face — never a plate
    // across it. The band ends at top+14, above the brow row (top+16), and
    // the falls run down the face's outer edges, past the jaw, like the
    // portrait treatment. Skin, eyes, brows and lips stay fully visible.
    poly(g, [[cx - 19, top], [cx + 19, top], [cx + 19, top + 14], [cx - 19, top + 14]], hair);
    poly(g, [[cx - 19, top], [cx - 13, top], [cx - 14, top + 52], [cx - 19, top + 52]], hair);
    poly(g, [[cx + 13, top], [cx + 19, top], [cx + 19, top + 52], [cx + 14, top + 52]], hair);
    strand(g, cx - 12, top, cx - 13, top + 14, 6, 3, 1, hair);
    strand(g, cx, top, cx, top + 13, 6, 3, 0, hair);
    strand(g, cx + 12, top, cx + 13, top + 14, 6, 3, -1, hair);
    strand(g, cx - 18, top + 4, cx - 19, top + 52, 5, 3, 2, hair);
    strand(g, cx + 18, top + 4, cx + 19, top + 52, 5, 3, -2, hair);
    strand(g, cx - 14, top + 4, cx - 15, top + 46, 4, 3, 1, dark);
    strand(g, cx + 14, top + 4, cx + 15, top + 46, 4, 3, -1, dark);
    strand(g, cx - 8, top + 3, cx - 9, top + 13, 2, 1, 0, shine);
    strand(g, cx + 18, top + 4, cx + 19, top + 48, 1, 1, -1, rim);
    if (style === 'ribbon-long') {
      R(g, cx - 24, top + 8, 8, 6, colors.accent);
      R(g, cx + 16, top + 8, 8, 6, colors.accent);
      gem(g, cx - 20, top + 11, 2, colors.accent);
      gem(g, cx + 20, top + 11, 2, colors.accent);
    }
  } else if (style === 'ponytail') {
    poly(g, [[cx - 17, top], [cx + 17, top], [cx + 17, top + 15], [cx - 17, top + 15]], hair);
    strand(g, cx - 10, top, cx - 11, top + 14, 6, 3, 1, hair);
    strand(g, cx, top, cx, top + 13, 6, 3, 0, hair);
    strand(g, cx + 10, top, cx + 11, top + 14, 6, 3, -1, hair);
    strand(g, cx + 14, top + 2, cx + 20, top + 22, 7, 4, -3, hair);
    strand(g, cx + 16, top + 4, cx + 22, top + 40, 5, 3, -4, hair);
    strand(g, cx + 14, top + 2, cx + 20, top + 20, 2, 1, -2, shine);
    strand(g, cx + 22, top + 20, cx + 24, top + 38, 1, 1, -1, rim);
    R(g, cx + 14, top + 2, 7, 5, colors.accent);
    gem(g, cx + 17, top + 4, 2, colors.accent);
  } else if (style === 'wavy') {
    // Forehead band plus side falls — the old solid mass covered the forehead
    // and the whole eye band like an upper-face veil. The band ends at top+12,
    // above the brow row (top+16); the falls frame the face's outer edges.
    poly(g, [[cx - 20, top], [cx + 20, top], [cx + 20, top + 12], [cx - 20, top + 12]], hair);
    poly(g, [[cx - 20, top], [cx - 14, top], [cx - 15, top + 28], [cx - 20, top + 28]], hair);
    poly(g, [[cx + 14, top], [cx + 20, top], [cx + 20, top + 28], [cx + 15, top + 28]], hair);
    strand(g, cx - 12, top, cx - 13, top + 12, 6, 3, 1, hair);
    strand(g, cx, top, cx, top + 11, 6, 3, 0, hair);
    strand(g, cx + 12, top, cx + 13, top + 12, 6, 3, -1, hair);
    strand(g, cx - 19, top + 4, cx - 20, top + 30, 5, 3, 3, hair);
    strand(g, cx + 19, top + 4, cx + 20, top + 30, 5, 3, -3, hair);
    strand(g, cx - 8, top + 3, cx - 9, top + 12, 2, 1, 0, shine);
    strand(g, cx + 19, top + 4, cx + 20, top + 28, 1, 1, -1, rim);
  } else if (style === 'helm') {
    const helmGrad = vgrad(g, cx, top - 1, top + 11, [[0, lighten(colors.dress, 0.35)], [1, shade(colors.dress, 0.6)]]);
    g.fillStyle = helmGrad;
    g.fillRect(cx - 18, top - 1, 36, 12);
    R(g, cx - 18, top - 1, 36, 3, colors.accent);
    R(g, cx - 2, top - 1, 3, 12, lighten(colors.dress, 0.3));
    strand(g, cx - 15, top + 11, cx - 16, top + 30, 4, 3, 1, hair);
    strand(g, cx + 15, top + 11, cx + 16, top + 30, 4, 3, -1, hair);
    strand(g, cx - 15, top + 12, cx - 16, top + 28, 1, 1, 0, shine);
  }
  R(g, cx - 18, top, 36, 4, dark);
}

/** Race features on a battle sprite. */
function drawRaceFighter(g, race, colors, cx, top) {
  if (race === 'elf' || race === 'dark-elf') {
    R(g, cx - 28, top + 12, 11, 4, colors.skin);
    R(g, cx + 17, top + 12, 11, 4, colors.skin);
    R(g, cx - 28, top + 12, 11, 1, lighten(colors.skin, 0.4));
    R(g, cx + 17, top + 12, 11, 1, lighten(colors.skin, 0.4));
  } else if (race === 'oni') {
    R(g, cx - 16, top - 6, 5, 9, '#d8d8e0');
    R(g, cx + 11, top - 6, 5, 9, '#d8d8e0');
    R(g, cx - 15, top - 6, 1, 9, '#ffffff');
    R(g, cx + 12, top - 6, 1, 9, '#ffffff');
  } else if (race === 'lamia') {
    poly(g, [[cx - 18, top + 10], [cx - 24, top + 14], [cx - 24, top + 22], [cx - 18, top + 20]], colors.hair);
    poly(g, [[cx + 18, top + 10], [cx + 24, top + 14], [cx + 24, top + 22], [cx + 18, top + 20]], colors.hair);
    R(g, cx - 24, top + 12, 2, 10, colors.accent);
    R(g, cx + 22, top + 12, 2, 10, colors.accent);
  } else if (race === 'fox') {
    poly(g, [[cx - 16, top + 2], [cx - 16, top - 14], [cx - 8, top - 15], [cx - 8, top + 2]], colors.hair);
    poly(g, [[cx + 8, top + 2], [cx + 8, top - 15], [cx + 16, top - 14], [cx + 16, top + 2]], colors.hair);
    R(g, cx - 14, top - 11, 4, 9, '#f2b8c8');
    R(g, cx + 10, top - 11, 4, 9, '#f2b8c8');
    R(g, cx - 16, top - 14, 2, 15, lighten(colors.hair, 0.35));
    R(g, cx + 14, top - 14, 2, 15, lighten(colors.hair, 0.35));
    // Fox bells on the ear tips.
    g.fillStyle = colors.accent;
    g.beginPath(); g.arc(cx - 12, top - 12, 3, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(cx + 12, top - 12, 3, 0, Math.PI * 2); g.fill();
    // A fox tail behind the figure, with shading bands and a pale tip.
    R(g, cx + 24, top + 56, 10, 26, colors.hair);
    R(g, cx + 24, top + 64, 10, 3, shade(colors.hair, 0.6));
    R(g, cx + 24, top + 72, 10, 3, shade(colors.hair, 0.6));
    R(g, cx + 24, top + 56, 10, 5, '#fdf6ee');
    R(g, cx + 32, top + 56, 2, 26, lighten(colors.hair, 0.4));
  } else if (race === 'dragonborn') {
    R(g, cx - 20, top - 8, 5, 11, '#e8d8b0');
    R(g, cx + 15, top - 8, 5, 11, '#e8d8b0');
    R(g, cx - 19, top - 8, 1, 11, '#ffffff');
    R(g, cx + 16, top - 8, 1, 11, '#ffffff');
    R(g, cx - 12, top + 30, 3, 3, colors.accent);
    R(g, cx + 9, top + 30, 3, 3, colors.accent);
    R(g, cx - 12, top + 30, 1, 3, '#ffffff');
    R(g, cx + 9, top + 30, 1, 3, '#ffffff');
    // A dragon tail behind the figure.
    R(g, cx + 22, top + 62, 12, 20, shade(colors.dress, 0.8));
    R(g, cx + 22, top + 68, 12, 2, shade(colors.dress, 0.5));
    R(g, cx + 30, top + 62, 6, 6, colors.accent);
  } else if (race === 'demon') {
    R(g, cx - 15, top - 5, 30, 6, colors.accent);
    R(g, cx - 15, top - 5, 30, 2, lighten(colors.accent, 0.45));
    gem(g, cx, top - 2, 3, '#e5534b');
    R(g, cx - 24, top - 12, 6, 13, '#e8d8b0');
    R(g, cx + 18, top - 12, 6, 13, '#e8d8b0');
    R(g, cx - 24, top - 12, 2, 13, '#ffffff');
    R(g, cx + 22, top - 12, 2, 13, '#ffffff');
  }
}

/** The full-body battle sprite (120x180), standing or kneeling. */
function buildFighter(champ, isPlayer, kneeling, queen) {
  const c = makeCanvas(120, 180);
  const g = c.getContext('2d');
  const colors = queen && champ.queenColors ? champ.queenColors : champ.colors;
  const art = ART[champ.id];
  const cx = 60;
  if (kneeling) {
    // Kneeling pose: one knee down, head bowed, weapon lowered.
    R(g, cx - 26, 152, 18, 12, colors.trim);
    R(g, cx + 8, 152, 18, 12, colors.trim);
    R(g, cx - 20, 118, 12, 36, shade(colors.dress, 0.6));
    R(g, cx + 10, 128, 12, 26, shade(colors.dress, 0.6));
    const dressGrad = vgrad(g, cx, 108, 134, [[0, lighten(colors.dress, 0.12)], [1, shade(colors.dress, 0.6)]]);
    g.fillStyle = dressGrad;
    g.fillRect(cx - 30, 108, 60, 26);
    R(g, cx - 30, 108, 60, 3, colors.trim);
    R(g, cx - 4, 108, 8, 30, colors.accent);
    poly(g, [[cx - 26, 112], [cx - 16, 112], [cx - 20, 132], [cx - 28, 132]], shade(colors.dress, 0.45));
    poly(g, [[cx + 26, 112], [cx + 16, 112], [cx + 20, 132], [cx + 28, 132]], shade(colors.dress, 0.45));
    R(g, cx - 20, 76, 40, 34, colors.dress);
    R(g, cx - 20, 76, 40, 4, colors.trim);
    R(g, cx - 28, 78, 8, 26, colors.skin);
    R(g, cx + 20, 78, 8, 26, colors.skin);
    R(g, cx - 7, 64, 14, 14, colors.skin);
    R(g, cx - 7, 64, 14, 3, shade(colors.skin, 0.75));
    const faceGrad = vgrad(g, cx, 26, 66, [[0, lighten(colors.skin, 0.12)], [1, shade(colors.skin, 0.9)]]);
    g.fillStyle = faceGrad;
    g.fillRect(cx - 17, 26, 34, 40);
    R(g, cx - 17, 26, 3, 40, colors.trim);
    R(g, cx + 14, 26, 3, 40, colors.trim);
    poly(g, [[cx - 17, 44], [cx - 9, 44], [cx - 12, 56], [cx - 17, 54]], shade(colors.skin, 0.85));
    strokePath(g, [[cx - 12, 58], [cx - 4, 63], [cx + 4, 63], [cx + 12, 58]], shade(colors.skin, 0.55), 1);
    drawHairFighter(g, art.hair, colors, cx, 20, 1);
    drawRaceFighter(g, art.race, colors, cx, 20);
    R(g, cx - 13, 40, 8, 2, '#1a1214');
    R(g, cx + 5, 40, 8, 2, '#1a1214');
    R(g, cx - 4, 56, 8, 2, '#7c2f26');
    if (art.prop === 'whip') drawProp(g, 'whip', colors, cx + 28, 140, 30, 0.8);
    else drawProp(g, art.prop, colors, cx + 28, 140, 36, 0.7);
    if (isPlayer) R(g, cx - 20, 96, 40, 4, '#4fc3f7');
    return c;
  }
  // Boots and legs: a confident wide stance.
  R(g, cx - 26, 162, 16, 14, colors.trim);
  R(g, cx + 10, 162, 16, 14, colors.trim);
  R(g, cx - 26, 160, 16, 3, colors.accent);
  R(g, cx + 10, 160, 16, 3, colors.accent);
  R(g, cx - 21, 136, 9, 26, shade(colors.dress, 0.6));
  R(g, cx + 12, 136, 9, 26, shade(colors.dress, 0.6));
  if (art.race === 'lamia') {
    // A coiled serpent tail instead of legs, with scale bands and an accent stripe.
    R(g, cx - 26, 136, 52, 16, colors.hair);
    R(g, cx - 30, 150, 60, 12, colors.hair);
    R(g, cx - 30, 150, 60, 3, colors.accent);
    R(g, cx - 26, 136, 52, 3, shade(colors.hair, 0.6));
    R(g, cx - 20, 142, 40, 2, shade(colors.hair, 0.55));
    R(g, cx - 22, 154, 44, 2, shade(colors.hair, 0.55));
    R(g, cx + 26, 158, 10, 8, colors.accent);
    gem(g, cx + 31, 162, 3, colors.accent);
  }
  // Flared dress / coat with fold shading and sheen stripes.
  const dressGrad = vgrad(g, cx, 76, 140, [[0, lighten(colors.dress, 0.15)], [0.6, colors.dress], [1, shade(colors.dress, 0.6)]]);
  g.fillStyle = dressGrad;
  g.fillRect(cx - 28, 108, 56, 26);
  g.fillRect(cx - 33, 130, 66, 9);
  R(g, cx - 33, 130, 66, 3, colors.trim);
  R(g, cx - 33, 130, 66, 1, lighten(colors.trim, 0.25));
  R(g, cx - 5, 108, 10, 32, colors.accent);
  R(g, cx - 5, 108, 2, 32, lighten(colors.accent, 0.4));
  poly(g, [[cx - 24, 110], [cx - 14, 110], [cx - 18, 134], [cx - 26, 134]], shade(colors.dress, 0.45));
  poly(g, [[cx + 24, 110], [cx + 14, 110], [cx + 18, 134], [cx + 26, 134]], shade(colors.dress, 0.45));
  R(g, cx - 24, 108, 4, 32, 'rgba(255,255,255,0.12)');
  R(g, cx + 20, 108, 4, 32, 'rgba(255,255,255,0.12)');
  R(g, cx + 28, 108, 2, 32, 'rgba(242,201,76,0.4)');
  // Torso, epaulettes and arms.
  R(g, cx - 19, 76, 38, 34, colors.dress);
  R(g, cx - 19, 76, 38, 4, colors.trim);
  R(g, cx - 19, 76, 38, 1, lighten(colors.trim, 0.25));
  R(g, cx - 19, 104, 38, 4, colors.accent);
  R(g, cx - 19, 104, 38, 1, lighten(colors.accent, 0.5));
  poly(g, [[cx - 19, 80], [cx - 11, 80], [cx - 14, 104], [cx - 19, 104]], shade(colors.dress, 0.55));
  poly(g, [[cx + 19, 80], [cx + 11, 80], [cx + 14, 104], [cx + 19, 104]], shade(colors.dress, 0.55));
  if (champ.id === 'valeria') {
    // Scale pauldrons on the shoulders.
    for (const px of [cx - 26, cx + 16]) {
      for (let i = 0; i < 3; i += 1) {
        g.fillStyle = lighten(colors.accent, 0.25);
        g.beginPath(); g.arc(px + 3 + i * 3, 78, 3, Math.PI, 0); g.fill();
      }
      R(g, px, 78, 10, 1, shade(colors.accent, 0.6));
    }
  } else {
    R(g, cx - 26, 74, 10, 8, colors.accent);
    R(g, cx + 16, 74, 10, 8, colors.accent);
    R(g, cx - 26, 74, 10, 2, lighten(colors.accent, 0.45));
    R(g, cx + 16, 74, 10, 2, lighten(colors.accent, 0.45));
  }
  R(g, cx - 28, 78, 9, 26, colors.skin);
  R(g, cx + 19, 78, 9, 26, colors.skin);
  R(g, cx - 28, 78, 9, 3, shade(colors.skin, 0.8));
  R(g, cx + 19, 78, 9, 3, shade(colors.skin, 0.8));
  // Faceted gem brooch.
  gem(g, cx, 92, 5, colors.accent);
  // Neck, face: skin gradient, cheek planes, jaw line, nose hint, lips.
  R(g, cx - 7, 64, 14, 14, colors.skin);
  R(g, cx - 7, 64, 14, 3, shade(colors.skin, 0.75));
  const faceGrad = vgrad(g, cx, 22, 66, [[0, lighten(colors.skin, 0.12)], [1, shade(colors.skin, 0.9)]]);
  g.fillStyle = faceGrad;
  g.fillRect(cx - 17, 22, 34, 44);
  R(g, cx - 17, 22, 3, 44, colors.trim);
  R(g, cx + 14, 22, 3, 44, colors.trim);
  R(g, cx - 17, 62, 34, 4, colors.trim);
  R(g, cx - 17, 22, 6, 44, 'rgba(0,0,0,0.08)');
  poly(g, [[cx - 17, 40], [cx - 9, 40], [cx - 12, 52], [cx - 17, 50]], shade(colors.skin, 0.85));
  poly(g, [[cx + 17, 40], [cx + 9, 40], [cx + 12, 52], [cx + 17, 50]], shade(colors.skin, 0.85));
  strokePath(g, [[cx - 13, 56], [cx - 5, 61], [cx + 5, 61], [cx + 13, 56]], shade(colors.skin, 0.55), 1);
  R(g, cx - 1, 46, 2, 5, 'rgba(120,60,40,0.20)');
  drawHairFighter(g, art.hair, colors, cx, 16, 1);
  drawRaceFighter(g, art.race, colors, cx, 16);
  // Eyes: three-tone gradient iris, twin highlights, heavy lashes with a flick.
  for (const [ex, outer] of [[cx - 12, -1], [cx + 4, 1]]) {
    R(g, ex - 1, 36, 10, 2, '#1a1214');
    strokePath(g, [[ex + (outer < 0 ? -1 : 9), 36], [ex + (outer < 0 ? -4 : 12), 33]], '#1a1214', 1);
    R(g, ex, 38, 8, 6, '#fdf6ee');
    const irisGrad = vgrad(g, ex, 38, 44, [[0, lighten(colors.accent, 0.35)], [0.55, colors.accent], [1, shade(colors.accent, 0.5)]]);
    g.fillStyle = irisGrad;
    g.fillRect(ex + 1, 38, 6, 6);
    R(g, ex + 1, 38, 1, 6, shade(colors.accent, 0.7));
    R(g, ex + 6, 38, 1, 6, shade(colors.accent, 0.7));
    R(g, ex + 3, 39, 2, 5, '#1a1214');
    R(g, ex + 1, 39, 2, 2, '#ffffff');
    R(g, ex + 2, 43, 4, 1, lighten(colors.accent, 0.6));
  }
  R(g, cx - 13, 32, 8, 2, colors.trim);
  R(g, cx + 5, 32, 8, 2, colors.trim);
  poly(g, [[cx - 4, 55], [cx + 4, 55], [cx + 3, 57], [cx - 3, 57]], '#8e3b2e');
  R(g, cx - 3, 57, 6, 1, '#c25a4a');
  // Prop in the right hand.
  if (art.prop === 'whip') drawProp(g, 'whip', colors, cx + 28, 118, 30, 0.8);
  else drawProp(g, art.prop, colors, cx + 28, 108, 44, 0.8);
  // Player-only: a blue sash and a ribbon in his hair.
  if (isPlayer) {
    R(g, cx - 19, 96, 38, 4, '#4fc3f7');
    R(g, cx - 19, 96, 38, 1, lighten('#4fc3f7', 0.4));
    R(g, cx - 24, 20, 7, 5, '#f2c94c');
    R(g, cx + 17, 20, 7, 5, '#f2c94c');
  }
  return c;
}

/** The player's colours, as a champion-shaped record. */
export const PLAYER_CHAMP = {
  id: 'ren',
  name: 'Ren',
  title: 'the Lone Challenger',
  colors: { skin: '#f2c9a4', hair: '#2e4a7a', dress: '#274b73', accent: '#f2c94c', trim: '#101820', prop: '#dfe6ea' },
};

/** Cached large portrait canvas for a champion, in an expression state. */
export function getPortrait(champ, expr = 'confident', queen = false) {
  const key = `${champ.id}:${expr}:${queen ? 'queen' : 'mask'}`;
  let canvas = portraitCache.get(key);
  if (!canvas) {
    canvas = buildPortrait(champ, expr, queen);
    portraitCache.set(key, canvas);
  }
  return canvas;
}

/** Cached full-body battle sprite canvas for a champion (or the player). */
export function getFighter(champ, kneeling = false, queen = false) {
  const key = `${champ.id}:${kneeling ? 'kneel' : 'stand'}:${queen ? 'queen' : 'mask'}`;
  let canvas = fighterCache.get(key);
  if (!canvas) {
    canvas = buildFighter(champ, champ.id === 'ren', kneeling, queen);
    fighterCache.set(key, canvas);
  }
  return canvas;
}

/** A gallery poster: portrait plus name, race, weapon, trait and a lore line. */
export function getPoster(champ) {
  const key = `poster-${champ.id}`;
  let canvas = portraitCache.get(key);
  if (canvas) return canvas;
  canvas = makeCanvas(220, 300);
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  R(g, 0, 0, 220, 300, '#160a1c');
  g.drawImage(getPortrait(champ), 30, 10, 160, 200);
  R(g, 30, 210, 160, 5, champ.colors.accent);
  // The name in her signature colour, serif — the declaration style.
  g.fillStyle = champ.signature || '#f4ead8';
  g.font = `bold 17px ${FONT_SERIF}`;
  g.textAlign = 'center';
  g.fillText(champ.name, 110, 230);
  g.fillStyle = '#b39db8';
  g.font = `13px ${FONT_BODY}`;
  g.fillText(`${champ.race} · ${champ.weapon} — ${champ.trait}`, 110, 250);
  // Lore, wrapped to at most three short lines inside the poster.
  g.fillStyle = '#f4ead8';
  g.font = `11px ${FONT_BODY}`;
  const words = champ.lore.split(' ');
  let line = '';
  let y = 264;
  let lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (g.measureText(test).width > 200 && line) {
      g.fillText(line, 110, y);
      line = word;
      y += 13;
      lines += 1;
      if (lines >= 3) break;
    } else line = test;
  }
  if (line && lines < 3) g.fillText(line, 110, y);
  portraitCache.set(key, canvas);
  return canvas;
}
