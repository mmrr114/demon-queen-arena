// All art is code-drawn pixel art: bold outlines, flat colours, no files. Each champion (and
// the player) gets a cached offscreen canvas for their large portrait and their full-body
// battle sprite; the renderer scales them with smoothing off, so they stay crisp and chunky.
// Every outfit is glamorous but fully covering, drawn as stylised arena fashion.

const portraitCache = new Map();
const fighterCache = new Map();

/** Art parameters per champion id (hair, prop, extras). */
const ART = {
  mira: { hair: 'bob', prop: 'spear', extra: 'headband' },
  selene: { hair: 'long', prop: 'crop', extra: 'tiara' },
  kaede: { hair: 'ponytail', prop: 'katana', extra: 'ribbon' },
  ophelia: { hair: 'wavy', prop: 'staff', extra: 'hat' },
  valeria: { hair: 'helm', prop: 'greatsword', extra: 'plume' },
  mistress: { hair: 'long', prop: 'whip', extra: 'crown-horns' },
  ren: { hair: 'spiky', prop: 'sword', extra: 'scarf' },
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

/** Hair, drawn on a portrait (120x160) or fighter (96x144) canvas. */
function drawHair(g, style, colors, top, left, right, bottom, faceTop) {
  const hair = colors.hair;
  const dark = shade(hair, 0.6);
  if (style === 'bob') {
    R(g, left - 4, top, right - left + 8, 26, hair);
    R(g, left - 4, top + 20, 6, 30, hair);
    R(g, right - 2, top + 20, 6, 30, hair);
    R(g, left - 4, top, right - left + 8, 5, dark);
  } else if (style === 'long') {
    R(g, left - 5, top, right - left + 10, 22, hair);
    R(g, left - 5, top + 18, 7, bottom - top - 10, hair);
    R(g, right - 2, top + 18, 7, bottom - top - 10, hair);
    R(g, left - 5, top, right - left + 10, 5, dark);
  } else if (style === 'ponytail') {
    R(g, left - 3, top, right - left + 6, 20, hair);
    R(g, right + 2, top + 4, 8, 44, hair);
    R(g, right + 2, top + 4, 8, 6, colors.accent);
  } else if (style === 'wavy') {
    R(g, left - 6, top, right - left + 12, 24, hair);
    R(g, left - 6, top + 20, 8, 34, hair);
    R(g, right - 2, top + 20, 8, 34, hair);
    R(g, left - 6, top, right - left + 12, 5, dark);
  } else if (style === 'helm') {
    R(g, left - 4, top - 2, right - left + 8, 16, colors.dress);
    R(g, left - 4, top - 2, right - left + 8, 4, colors.accent);
    R(g, left + 6, top - 8, 4, 8, colors.accent);
    R(g, right - 10, top - 8, 4, 8, colors.accent);
  } else if (style === 'spiky') {
    R(g, left - 2, top, right - left + 4, 12, hair);
    R(g, left + 2, top - 6, 5, 8, hair);
    R(g, left + 12, top - 9, 5, 10, hair);
    R(g, left + 22, top - 6, 5, 8, hair);
    R(g, left - 2, top + 10, 5, 12, hair);
    R(g, right - 3, top + 10, 5, 12, hair);
  }
  // Face opening: skin shows below the fringe.
  R(g, left, faceTop, right - left, 4, hair);
}

/** Eyes with a confident, dominant look: half-lidded, gold glint. */
function drawEyes(g, left, right, y, iris, scale) {
  const w = 7 * scale;
  const h = 4 * scale;
  for (const x of [left, right]) {
    R(g, x, y, w, h, '#1a1214');
    R(g, x + 1, y + 1, w - 2, 2 * scale, iris);
    R(g, x + 1, y + 1, 2 * scale, 2 * scale, '#ffffff');
    R(g, x - 1, y - 1, w + 2, 1.5 * scale, '#1a1214');
  }
}

/** A prop (weapon / accessory) drawn at the figure's right hand. */
function drawProp(g, prop, colors, x, y, len, scale) {
  const outline = colors.trim;
  if (prop === 'spear' || prop === 'staff') {
    R(g, x - 1, y - len, 3, len, outline);
    R(g, x, y - len, 1, len, colors.prop);
    if (prop === 'spear') {
      R(g, x - 3, y - len - 8 * scale, 7 * scale, 8 * scale, colors.prop);
      R(g, x - 2, y - len - 8 * scale, 5 * scale, 8 * scale, '#ffffff');
    } else {
      R(g, x - 4, y - len - 6 * scale, 9 * scale, 9 * scale, colors.accent);
      R(g, x - 2, y - len - 4 * scale, 5 * scale, 5 * scale, '#ffffff');
    }
  } else if (prop === 'crop') {
    R(g, x, y - len, 3, len * 0.7, colors.prop);
    R(g, x - 1, y - len, 5, 4, outline);
    R(g, x - 6, y - len * 0.3, 12, 3, colors.prop);
    R(g, x - 6, y - len * 0.3, 12, 1, outline);
  } else if (prop === 'katana' || prop === 'sword' || prop === 'greatsword') {
    const w = prop === 'greatsword' ? 6 * scale : 4 * scale;
    R(g, x - 1, y - len, w + 2, len * 0.8, outline);
    R(g, x, y - len, w, len * 0.8, '#e8ecf2');
    R(g, x - 2, y - len * 0.2, w + 4, 4, colors.accent);
    R(g, x, y - len * 0.2 + 4, w, 8 * scale, colors.prop);
  } else if (prop === 'whip') {
    // A coiled whip at the hip: three stacked loops and a trailing tail.
    for (let i = 0; i < 3; i += 1) {
      R(g, x - 8 * scale, y - 6 * scale - i * 5 * scale, 16 * scale, 3 * scale, colors.prop);
      R(g, x - 8 * scale, y - 6 * scale - i * 5 * scale, 16 * scale, 1, outline);
    }
    R(g, x + 6 * scale, y - 20 * scale, 3, 20 * scale, colors.prop);
  }
}

/** Extra headgear / accessories for a portrait. */
function drawExtra(g, extra, colors, cx, top, scale) {
  if (extra === 'tiara') {
    R(g, cx - 12 * scale, top - 2, 24 * scale, 4 * scale, colors.accent);
    R(g, cx - 2, top - 8 * scale, 4 * scale, 8 * scale, colors.accent);
  } else if (extra === 'headband') {
    R(g, cx - 16 * scale, top + 2, 32 * scale, 3 * scale, colors.accent);
  } else if (extra === 'ribbon') {
    R(g, cx + 12 * scale, top + 2, 8 * scale, 6 * scale, colors.accent);
    R(g, cx + 12 * scale, top + 8 * scale, 4 * scale, 8 * scale, colors.accent);
    R(g, cx + 16 * scale, top + 8 * scale, 4 * scale, 8 * scale, colors.accent);
  } else if (extra === 'hat') {
    R(g, cx - 26 * scale, top - 2, 52 * scale, 5 * scale, colors.trim);
    R(g, cx - 14 * scale, top - 16 * scale, 28 * scale, 14 * scale, colors.trim);
    R(g, cx - 14 * scale, top - 4 * scale, 28 * scale, 3 * scale, colors.accent);
  } else if (extra === 'plume') {
    R(g, cx - 2, top - 16 * scale, 4 * scale, 14 * scale, colors.accent);
    R(g, cx - 5 * scale, top - 20 * scale, 10 * scale, 6 * scale, colors.accent);
  } else if (extra === 'crown-horns') {
    // Small golden crown with two curved demon horns.
    R(g, cx - 14 * scale, top - 8 * scale, 28 * scale, 8 * scale, colors.accent);
    for (let i = -1; i <= 1; i += 1) R(g, cx + i * 10 * scale - 2, top - 14 * scale, 4 * scale, 8 * scale, colors.accent);
    R(g, cx - 26 * scale, top - 18 * scale, 6 * scale, 20 * scale, '#e8d8b0');
    R(g, cx + 20 * scale, top - 18 * scale, 6 * scale, 20 * scale, '#e8d8b0');
    R(g, cx - 28 * scale, top - 20 * scale, 6 * scale, 6 * scale, '#e8d8b0');
    R(g, cx + 22 * scale, top - 20 * scale, 6 * scale, 6 * scale, '#e8d8b0');
  } else if (extra === 'scarf') {
    R(g, cx - 14 * scale, top + 34 * scale, 28 * scale, 5 * scale, colors.accent);
  }
}

/** The large dialogue / gallery portrait (120x160). */
function buildPortrait(champ) {
  const c = makeCanvas(120, 160);
  const g = c.getContext('2d');
  const colors = champ.colors;
  const art = ART[champ.id];
  // Backdrop: deep arena purple with a gold-framed glow.
  R(g, 0, 0, 120, 160, '#160a1c');
  R(g, 6, 6, 108, 148, shade(colors.dress, 0.55));
  R(g, 6, 6, 108, 4, colors.accent);
  R(g, 6, 150, 108, 4, colors.accent);
  R(g, 6, 6, 4, 148, colors.accent);
  R(g, 110, 6, 4, 148, colors.accent);
  R(g, 14, 14, 92, 92, shade(colors.dress, 0.8));
  // Shoulders and high-collared dress.
  R(g, 22, 118, 76, 42, colors.dress);
  R(g, 22, 118, 76, 6, colors.trim);
  R(g, 44, 112, 32, 12, colors.trim);
  R(g, 48, 118, 24, 30, colors.accent);
  R(g, 56, 118, 8, 30, shade(colors.accent, 0.7));
  // Neck and face.
  R(g, 50, 96, 20, 18, colors.skin);
  R(g, 50, 96, 20, 4, shade(colors.skin, 0.75));
  R(g, 38, 34, 44, 66, colors.skin);
  R(g, 38, 34, 44, 66, 'rgba(0,0,0,0)');
  // Face outline: bold dark edge.
  R(g, 38, 34, 3, 66, colors.trim);
  R(g, 79, 34, 3, 66, colors.trim);
  R(g, 38, 96, 44, 4, colors.trim);
  drawHair(g, art.hair, colors, 26, 38, 82, 118, 40);
  drawExtra(g, art.extra, colors, 60, 26, 1);
  // Eyes, brows, a small confident smirk.
  drawEyes(g, 45, 63, 62, colors.accent, 1);
  R(g, 44, 56, 11, 2, colors.trim);
  R(g, 62, 56, 11, 2, colors.trim);
  R(g, 54, 86, 12, 2, '#a34a3a');
  R(g, 54, 86, 7, 2, '#7c2f26');
  // Blush of command, kept modest.
  R(g, 42, 78, 6, 3, 'rgba(220,90,90,0.5)');
  R(g, 72, 78, 6, 3, 'rgba(220,90,90,0.5)');
  // The prop, resting at the frame's edge.
  if (art.prop === 'whip') drawProp(g, 'whip', colors, 104, 150, 40, 1);
  else if (art.prop === 'crop') drawProp(g, 'crop', colors, 102, 148, 46, 1);
  else if (art.prop === 'staff') drawProp(g, 'staff', colors, 104, 150, 60, 1);
  return c;
}

/** The full-body battle sprite (96x144), facing left or right. */
function buildFighter(champ, isPlayer) {
  const c = makeCanvas(96, 144);
  const g = c.getContext('2d');
  const colors = champ.colors;
  const art = ART[champ.id];
  const cx = 48;
  // Boots and legs: a confident wide stance.
  R(g, cx - 22, 128, 14, 12, colors.trim);
  R(g, cx + 8, 128, 14, 12, colors.trim);
  R(g, cx - 22, 126, 14, 3, colors.accent);
  R(g, cx + 8, 126, 14, 3, colors.accent);
  R(g, cx - 18, 108, 8, 20, shade(colors.dress, 0.6));
  R(g, cx + 10, 108, 8, 20, shade(colors.dress, 0.6));
  // Flared dress / coat.
  R(g, cx - 24, 88, 48, 22, colors.dress);
  R(g, cx - 28, 106, 56, 8, colors.dress);
  R(g, cx - 28, 106, 56, 3, colors.trim);
  R(g, cx - 4, 88, 8, 26, colors.accent);
  // Torso and arms.
  R(g, cx - 16, 62, 32, 28, colors.dress);
  R(g, cx - 16, 62, 32, 4, colors.trim);
  R(g, cx - 16, 86, 32, 4, colors.accent);
  R(g, cx - 24, 64, 8, 22, colors.skin);
  R(g, cx + 16, 64, 8, 22, colors.skin);
  // Neck, face.
  R(g, cx - 6, 52, 12, 12, colors.skin);
  R(g, cx - 14, 18, 28, 36, colors.skin);
  R(g, cx - 14, 18, 3, 36, colors.trim);
  R(g, cx + 11, 18, 3, 36, colors.trim);
  R(g, cx - 14, 50, 28, 4, colors.trim);
  drawHair(g, art.hair, colors, 12, cx - 14, cx + 14, 62, 22);
  drawExtra(g, art.extra, colors, cx, 12, 0.7);
  drawEyes(g, cx - 10, cx + 3, 34, colors.accent, 0.7);
  R(g, cx - 11, 30, 7, 2, colors.trim);
  R(g, cx + 4, 30, 7, 2, colors.trim);
  R(g, cx - 4, 46, 8, 2, '#a34a3a');
  // Prop in the right hand.
  if (art.prop === 'whip') drawProp(g, 'whip', colors, cx + 22, 118, 30, 0.8);
  else if (art.prop === 'crop') drawProp(g, 'crop', colors, cx + 22, 96, 34, 0.8);
  else if (art.prop === 'katana' || art.prop === 'sword' || art.prop === 'greatsword') drawProp(g, art.prop, colors, cx + 22, 96, 44, 0.8);
  else drawProp(g, art.prop, colors, cx + 22, 96, 44, 0.8);
  // Player-only: a blue sash.
  if (isPlayer) R(g, cx - 16, 78, 32, 4, '#4fc3f7');
  return c;
}

/** The player's colours, as a champion-shaped record. */
export const PLAYER_CHAMP = {
  id: 'ren',
  name: 'Ren',
  title: 'the Lone Challenger',
  colors: { skin: '#f2c9a4', hair: '#2e4a7a', dress: '#274b73', accent: '#f2c94c', trim: '#101820', prop: '#dfe6ea' },
};

/** Cached large portrait canvas for a champion. */
export function getPortrait(champ) {
  let canvas = portraitCache.get(champ.id);
  if (!canvas) {
    canvas = buildPortrait(champ);
    portraitCache.set(champ.id, canvas);
  }
  return canvas;
}

/** Cached full-body battle sprite canvas for a champion (or the player). */
export function getFighter(champ) {
  const key = champ.id;
  let canvas = fighterCache.get(key);
  if (!canvas) {
    canvas = buildFighter(champ, champ.id === 'ren');
    fighterCache.set(key, canvas);
  }
  return canvas;
}

/** A gallery poster: portrait plus name banner, drawn once per champion. */
export function getPoster(champ) {
  const key = `poster-${champ.id}`;
  let canvas = portraitCache.get(key);
  if (canvas) return canvas;
  canvas = makeCanvas(180, 240);
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  R(g, 0, 0, 180, 240, '#160a1c');
  g.drawImage(getPortrait(champ), 15, 12, 150, 200);
  R(g, 15, 212, 150, 26, '#241428');
  R(g, 15, 212, 150, 2, champ.colors.accent);
  g.fillStyle = '#f4ead8';
  g.font = 'bold 15px "Trebuchet MS", sans-serif';
  g.textAlign = 'center';
  g.fillText(champ.name, 90, 230);
  portraitCache.set(key, canvas);
  return canvas;
}
