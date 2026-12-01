// All art is code-drawn pixel art: bold outlines, flat cel-shaded colours, no files.
// Each champion (and the player) gets a cached offscreen canvas for their large portrait
// (four expression states, plus the Demon Queen's true form) and their full-body battle
// sprite (standing and kneeling poses). The renderer scales them with smoothing off, so
// they stay crisp and chunky. Every outfit is glamorous but fully covering, drawn as
// stylised arena fashion. All characters are adults.

const portraitCache = new Map();
const fighterCache = new Map();

/** Art parameters per champion id. */
const ART = {
  mira: { hair: 'bob', prop: 'longsword', extra: 'headband', race: 'human' },
  selene: { hair: 'long', prop: 'rapier', extra: 'tiara', race: 'elf' },
  kaede: { hair: 'ponytail', prop: 'kanabo', extra: 'ribbon', race: 'oni' },
  vespera: { hair: 'long', prop: 'whip', extra: 'fin-ears', race: 'lamia' },
  ophelia: { hair: 'wavy', prop: 'daggers', extra: 'hat', race: 'dark-elf' },
  suzune: { hair: 'long', prop: 'fans', extra: 'fox-ears', race: 'fox' },
  valeria: { hair: 'helm', prop: 'greatsword', extra: 'plume', race: 'dragonborn' },
  mistress: { hair: 'long', prop: 'sceptre', extra: 'crown-horns', race: 'demon' },
  ren: { hair: 'ribbon-long', prop: 'sword', extra: 'ribbon-bow', race: 'human-boy' },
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

/**
 * Strand-shaped glossy hair for a portrait (160x200 canvas). `top` is the hairline top,
 * `left`/`right` the face edges, `bottom` how far the hair falls. Shine bands are drawn
 * as lighter strands over the base colour.
 */
function drawHairPortrait(g, style, colors, top, left, right, bottom) {
  const hair = colors.hair;
  const dark = shade(hair, 0.55);
  const shine = lighten(hair, 0.45);
  const cx = (left + right) / 2;
  if (style === 'bob') {
    R(g, left - 6, top, right - left + 12, 30, hair);
    R(g, left - 6, top + 24, 8, 40, hair);
    R(g, right - 2, top + 24, 8, 40, hair);
    R(g, left - 6, top, right - left + 12, 6, dark);
    R(g, left + 4, top + 8, 4, 26, shine);
    R(g, cx - 2, top + 6, 4, 20, shine);
  } else if (style === 'long' || style === 'ribbon-long') {
    R(g, left - 8, top, right - left + 16, 26, hair);
    R(g, left - 8, top + 20, 9, bottom - top - 12, hair);
    R(g, right - 1, top + 20, 9, bottom - top - 12, hair);
    R(g, left - 8, top, right - left + 16, 6, dark);
    // Shine bands: two glossy strands.
    R(g, left + 2, top + 8, 4, 60, shine);
    R(g, cx + 6, top + 10, 3, 44, shine);
    R(g, right - 8, top + 12, 3, 50, shine);
    if (style === 'ribbon-long') {
      // Long ribboned hair: ribbon bows at the sides and hair falling past the shoulders.
      R(g, left - 10, bottom - 8, 6, 34, hair);
      R(g, right + 4, bottom - 8, 6, 34, hair);
    }
  } else if (style === 'ponytail') {
    R(g, left - 5, top, right - left + 10, 24, hair);
    R(g, right + 2, top + 2, 10, 64, hair);
    R(g, right + 2, top + 2, 10, 8, colors.accent);
    R(g, left - 5, top, right - left + 10, 5, dark);
    R(g, cx - 3, top + 6, 4, 18, shine);
    R(g, right + 4, top + 14, 3, 40, shine);
  } else if (style === 'wavy') {
    R(g, left - 9, top, right - left + 18, 28, hair);
    R(g, left - 9, top + 22, 10, 48, hair);
    R(g, right - 1, top + 22, 10, 48, hair);
    R(g, left - 9, top, right - left + 18, 6, dark);
    R(g, left + 2, top + 8, 4, 34, shine);
    R(g, cx + 4, top + 10, 3, 26, shine);
  } else if (style === 'helm') {
    R(g, left - 5, top - 2, right - left + 10, 18, colors.dress);
    R(g, left - 5, top - 2, right - left + 10, 5, colors.accent);
    R(g, left + 8, top - 10, 5, 10, colors.accent);
    R(g, right - 13, top - 10, 5, 10, colors.accent);
    // Silver hair escapes beneath the helm.
    R(g, left - 4, top + 16, 6, 34, colors.hair);
    R(g, right - 2, top + 16, 6, 34, colors.hair);
  }
  // Face opening: skin shows below the fringe.
  R(g, left, top + 22, right - left, 5, hair);
}

/** Big detailed anime eyes: two-tone iris, twin highlights, heavy lashes. */
function drawEyesPortrait(g, left, right, y, iris, expr) {
  const w = 15;
  const h = expr === 'desperate' ? 11 : expr === 'defeated' ? 3 : 9;
  const darkIris = shade(iris, 0.55);
  for (const x of [left, right]) {
    if (expr === 'defeated') {
      // Closed eyes: a downcast lash line.
      R(g, x - 1, y + 3, w + 2, 2, '#1a1214');
      R(g, x + 2, y + 5, 3, 2, '#1a1214');
      R(g, x + w - 5, y + 5, 3, 2, '#1a1214');
      continue;
    }
    // Heavy upper lash.
    R(g, x - 2, y - 2, w + 4, 3, '#1a1214');
    R(g, x - 2, y - 2, 3, 8, '#1a1214');
    R(g, x + w - 1, y - 2, 3, 8, '#1a1214');
    // Eye white and iris.
    R(g, x, y, w, h, '#fdf6ee');
    R(g, x + 3, y, w - 6, h, iris);
    R(g, x + 5, y + 1, w - 10, h - 1, darkIris);
    // Pupil.
    R(g, x + 6, y + 1, 3, h - 1, '#1a1214');
    // Twin highlights.
    R(g, x + 3, y + 1, 3, 3, '#ffffff');
    R(g, x + w - 4, y + h - 3, 2, 2, '#ffffff');
    if (expr === 'confident') {
      // Half-lidded, dominant look.
      R(g, x - 1, y - 2, w + 2, 4, '#1a1214');
    }
  }
}

/** Brows, mouth and blush for an expression state. */
function drawFacePortrait(g, colors, cx, expr) {
  const trim = colors.trim;
  if (expr === 'confident') {
    R(g, cx - 20, 66, 13, 3, trim);
    R(g, cx + 7, 66, 13, 3, trim);
    // A small confident smirk.
    R(g, cx - 6, 108, 13, 2, '#a34a3a');
    R(g, cx + 5, 106, 6, 2, '#a34a3a');
    R(g, cx - 20, 96, 7, 4, 'rgba(220,90,90,0.45)');
    R(g, cx + 13, 96, 7, 4, 'rgba(220,90,90,0.45)');
  } else if (expr === 'strained') {
    // Angled brows, gritted teeth, a sweat drop.
    R(g, cx - 20, 64, 13, 3, trim);
    R(g, cx + 7, 68, 13, 3, trim);
    R(g, cx - 8, 106, 16, 5, '#fdf6ee');
    R(g, cx - 8, 106, 16, 2, trim);
    R(g, cx - 8, 109, 16, 2, trim);
    R(g, cx + 18, 58, 5, 8, '#bfe3f2');
    R(g, cx - 22, 96, 8, 4, 'rgba(220,90,90,0.55)');
    R(g, cx + 14, 96, 8, 4, 'rgba(220,90,90,0.55)');
  } else if (expr === 'desperate') {
    // Raised brows, open mouth, sweat.
    R(g, cx - 20, 62, 13, 3, trim);
    R(g, cx + 7, 62, 13, 3, trim);
    R(g, cx - 5, 104, 10, 8, '#7c2f26');
    R(g, cx - 3, 106, 6, 4, '#a34a3a');
    R(g, cx + 20, 56, 5, 8, '#bfe3f2');
    R(g, cx - 25, 60, 5, 8, '#bfe3f2');
    R(g, cx - 22, 96, 9, 5, 'rgba(220,90,90,0.65)');
    R(g, cx + 13, 96, 9, 5, 'rgba(220,90,90,0.65)');
  } else if (expr === 'defeated') {
    // Downcast brows, small downturned mouth.
    R(g, cx - 20, 68, 13, 3, trim);
    R(g, cx + 7, 68, 13, 3, trim);
    R(g, cx - 5, 110, 10, 2, '#7c2f26');
    R(g, cx - 22, 98, 8, 4, 'rgba(220,90,90,0.7)');
    R(g, cx + 14, 98, 8, 4, 'rgba(220,90,90,0.7)');
  }
}

/** Race features on a portrait (160x200): elf ears, oni horns, fin ears, fox ears, horns/scales. */
function drawRacePortrait(g, race, colors, cx, top, left, right, queen) {
  if (race === 'elf' || race === 'dark-elf') {
    // Long pointed ears sweeping out from the hair.
    R(g, left - 16, top + 30, 16, 6, colors.skin);
    R(g, right, top + 30, 16, 6, colors.skin);
    R(g, left - 16, top + 30, 16, 2, shade(colors.skin, 0.75));
    R(g, right, top + 30, 16, 2, shade(colors.skin, 0.75));
    if (race === 'dark-elf') {
      R(g, left - 16, top + 34, 16, 2, colors.accent);
      R(g, right, top + 34, 16, 2, colors.accent);
    }
  } else if (race === 'oni') {
    // Two short red horns above the hairline.
    R(g, cx - 26, top - 8, 8, 14, '#d8d8e0');
    R(g, cx + 18, top - 8, 8, 14, '#d8d8e0');
    R(g, cx - 26, top - 10, 8, 3, '#ffffff');
    R(g, cx + 18, top - 10, 8, 3, '#ffffff');
    R(g, cx - 26, top + 4, 8, 2, colors.accent);
    R(g, cx + 18, top + 4, 8, 2, colors.accent);
  } else if (race === 'lamia') {
    // Fin ears: small green fins at the sides of the head.
    R(g, left - 8, top + 26, 8, 16, colors.hair);
    R(g, right, top + 26, 8, 16, colors.hair);
    R(g, left - 8, top + 26, 3, 16, colors.accent);
    R(g, right + 5, top + 26, 3, 16, colors.accent);
  } else if (race === 'fox') {
    // Tall fox ears with pink inner ear.
    R(g, cx - 26, top - 22, 12, 24, colors.hair);
    R(g, cx + 14, top - 22, 12, 24, colors.hair);
    R(g, cx - 23, top - 18, 6, 14, '#f2b8c8');
    R(g, cx + 17, top - 18, 6, 14, '#f2b8c8');
    R(g, cx - 26, top - 22, 12, 3, lighten(colors.hair, 0.4));
    R(g, cx + 14, top - 22, 12, 3, lighten(colors.hair, 0.4));
  } else if (race === 'dragonborn') {
    // Curved horns and scale patches on the cheek.
    R(g, cx - 30, top - 12, 8, 18, '#e8d8b0');
    R(g, cx + 22, top - 12, 8, 18, '#e8d8b0');
    R(g, cx - 32, top - 14, 8, 4, '#e8d8b0');
    R(g, cx + 24, top - 14, 8, 4, '#e8d8b0');
    R(g, cx - 18, 92, 4, 4, colors.accent);
    R(g, cx + 14, 92, 4, 4, colors.accent);
    R(g, cx - 18, 98, 4, 3, shade(colors.accent, 0.7));
    R(g, cx + 14, 98, 4, 3, shade(colors.accent, 0.7));
  } else if (race === 'demon') {
    // Grand crown with curved demon horns (grander in queen form).
    const h = queen ? 26 : 16;
    R(g, cx - 22, top - 12, 44, 12, colors.accent);
    for (let i = -1; i <= 1; i += 1) R(g, cx + i * 16 - 3, top - 20, 6, 10, colors.accent);
    R(g, cx - 40, top - h, 9, h + 12, '#e8d8b0');
    R(g, cx + 31, top - h, 9, h + 12, '#e8d8b0');
    R(g, cx - 42, top - h - 2, 9, 5, '#e8d8b0');
    R(g, cx + 33, top - h - 2, 9, 5, '#e8d8b0');
    R(g, cx - 3, top - 8, 6, 6, '#e5534b');
  }
}

/** Ornate costume details: epaulettes with fringe, frill rows, ribbon bow, gem brooch. */
function drawCostumePortrait(g, colors, expr, queen) {
  const dress = colors.dress;
  const dark = shade(dress, 0.6);
  // Shoulders and high-collared dress.
  R(g, 28, 152, 104, 48, dress);
  R(g, 28, 152, 104, 7, colors.trim);
  // Epaulettes with gold fringe.
  R(g, 22, 148, 26, 10, colors.accent);
  R(g, 112, 148, 26, 10, colors.accent);
  for (let i = 0; i < 5; i += 1) {
    R(g, 24 + i * 5, 158, 2, 7, colors.accent);
    R(g, 114 + i * 5, 158, 2, 7, colors.accent);
  }
  // Frill rows down the chest.
  for (let i = 0; i < 3; i += 1) R(g, 52, 168 + i * 8, 56, 3, shade(dress, 0.85));
  // High collar.
  R(g, 58, 140, 44, 16, colors.trim);
  R(g, 62, 140, 36, 4, colors.accent);
  // Ribbon bow and gem brooch.
  R(g, 66, 158, 12, 8, colors.accent);
  R(g, 82, 158, 12, 8, colors.accent);
  R(g, 78, 160, 4, 5, colors.accent);
  R(g, 74, 172, 12, 10, colors.accent);
  R(g, 77, 174, 6, 6, '#ffffff');
  // Sheen stripes on the dress.
  R(g, 40, 152, 4, 48, 'rgba(255,255,255,0.12)');
  R(g, 116, 152, 4, 48, 'rgba(255,255,255,0.12)');
  if (queen) {
    R(g, 28, 152, 104, 4, '#e5534b');
    R(g, 58, 140, 44, 4, '#e5534b');
  }
}

/** Extra headgear / accessories for a portrait. */
function drawExtraPortrait(g, extra, colors, cx, top) {
  if (extra === 'tiara') {
    R(g, cx - 18, top - 2, 36, 5, colors.accent);
    R(g, cx - 3, top - 12, 6, 12, colors.accent);
    R(g, cx - 16, top - 8, 5, 8, colors.accent);
    R(g, cx + 11, top - 8, 5, 8, colors.accent);
  } else if (extra === 'headband') {
    R(g, cx - 24, top + 3, 48, 4, colors.accent);
    R(g, cx - 24, top + 3, 4, 8, colors.accent);
    R(g, cx + 20, top + 3, 4, 8, colors.accent);
  } else if (extra === 'ribbon') {
    R(g, cx + 18, top + 3, 12, 8, colors.accent);
    R(g, cx + 18, top + 11, 5, 10, colors.accent);
    R(g, cx + 25, top + 11, 5, 10, colors.accent);
  } else if (extra === 'hat') {
    R(g, cx - 38, top - 2, 76, 6, colors.trim);
    R(g, cx - 20, top - 22, 40, 20, colors.trim);
    R(g, cx - 20, top - 6, 40, 4, colors.accent);
  } else if (extra === 'plume') {
    R(g, cx - 3, top - 22, 6, 20, colors.accent);
    R(g, cx - 8, top - 28, 16, 8, colors.accent);
  } else if (extra === 'ribbon-bow') {
    // Ren's big ribbon bow in his long hair.
    R(g, cx - 26, top + 8, 14, 10, colors.accent);
    R(g, cx + 12, top + 8, 14, 10, colors.accent);
    R(g, cx - 3, top + 10, 6, 7, colors.accent);
    R(g, cx - 22, top + 18, 5, 12, colors.accent);
    R(g, cx + 17, top + 18, 5, 12, colors.accent);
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
  // Neck and face.
  R(g, 68, 122, 24, 22, colors.skin);
  R(g, 68, 122, 24, 5, shade(colors.skin, 0.75));
  R(g, 52, 42, 56, 84, colors.skin);
  // Face outline: bold dark edge.
  R(g, 52, 42, 4, 84, colors.trim);
  R(g, 104, 42, 4, 84, colors.trim);
  R(g, 52, 122, 56, 5, colors.trim);
  // Cel shading on the face: a soft shadow on one side.
  R(g, 52, 42, 8, 84, 'rgba(0,0,0,0.08)');
  drawHairPortrait(g, art.hair, colors, 34, 52, 108, 150);
  drawExtraPortrait(g, art.extra, colors, cx, 34);
  drawEyesPortrait(g, 60, 86, 76, colors.accent, expr);
  drawFacePortrait(g, colors, cx, expr);
  drawCostumePortrait(g, colors, expr, queen);
  // The prop, resting at the frame's edge.
  if (art.prop === 'whip') drawProp(g, 'whip', colors, 140, 192, 52, 1);
  else if (art.prop === 'rapier') drawProp(g, 'rapier', colors, 138, 192, 64, 1);
  else if (art.prop === 'sceptre') drawProp(g, 'sceptre', colors, 140, 192, 64, 1);
  else if (art.prop === 'fans') drawProp(g, 'fans', colors, 138, 192, 40, 1);
  else if (art.prop === 'daggers') drawProp(g, 'daggers', colors, 140, 192, 44, 1);
  return c;
}

/** A prop (weapon / accessory) drawn at the figure's right hand. */
function drawProp(g, prop, colors, x, y, len, scale) {
  const outline = colors.trim;
  if (prop === 'longsword' || prop === 'sword' || prop === 'greatsword' || prop === 'rapier') {
    const w = prop === 'greatsword' ? 7 * scale : prop === 'rapier' ? 2.5 * scale : 4 * scale;
    R(g, x - 1, y - len, w + 2, len * 0.8, outline);
    R(g, x, y - len, w, len * 0.8, '#e8ecf2');
    R(g, x - 2, y - len * 0.2, w + 4, 4, colors.accent);
    R(g, x, y - len * 0.2 + 4, w, 8 * scale, colors.prop);
    if (prop === 'rapier') R(g, x - 4, y - len * 0.2, w + 8, 3, colors.accent);
  } else if (prop === 'kanabo') {
    R(g, x - 2, y - len, 6 * scale, len * 0.8, outline);
    R(g, x - 1, y - len, 4 * scale, len * 0.8, colors.prop);
    R(g, x - 4, y - len, 10 * scale, 6, outline);
    R(g, x - 5, y - len + 8, 12 * scale, 4, colors.prop);
    R(g, x - 2, y - len * 0.2, 8 * scale, 4, colors.accent);
  } else if (prop === 'whip') {
    for (let i = 0; i < 3; i += 1) {
      R(g, x - 8 * scale, y - 6 * scale - i * 5 * scale, 16 * scale, 3 * scale, colors.prop);
      R(g, x - 8 * scale, y - 6 * scale - i * 5 * scale, 16 * scale, 1, outline);
    }
    R(g, x + 6 * scale, y - 20 * scale, 3, 20 * scale, colors.prop);
  } else if (prop === 'daggers') {
    for (const dx of [-4, 4]) {
      R(g, x + dx - 1, y - len, 4, len * 0.7, outline);
      R(g, x + dx, y - len, 2, len * 0.7, '#e8ecf2');
      R(g, x + dx - 2, y - len * 0.3, 6, 3, colors.accent);
    }
  } else if (prop === 'fans') {
    // Two open war fans.
    for (const dx of [-8, 2]) {
      R(g, x + dx, y - len, 14, len * 0.5, colors.accent);
      R(g, x + dx, y - len, 14, 3, colors.prop);
      R(g, x + dx + 3, y - len + 4, 2, len * 0.4, colors.prop);
      R(g, x + dx + 9, y - len + 4, 2, len * 0.4, colors.prop);
    }
  } else if (prop === 'sceptre') {
    R(g, x - 1, y - len, 3, len, outline);
    R(g, x, y - len, 1, len, colors.prop);
    R(g, x - 6, y - len - 10, 13, 13, colors.accent);
    R(g, x - 3, y - len - 7, 7, 7, '#ffffff');
  }
}

/** Hair for a battle sprite (120x180 canvas). */
function drawHairFighter(g, style, colors, cx, top, scale) {
  const hair = colors.hair;
  const dark = shade(hair, 0.6);
  const shine = lighten(hair, 0.4);
  if (style === 'bob') {
    R(g, cx - 18, top, 36, 18, hair);
    R(g, cx - 18, top + 16, 5, 22, hair);
    R(g, cx + 13, top + 16, 5, 22, hair);
    R(g, cx - 10, top + 4, 3, 14, shine);
  } else if (style === 'long' || style === 'ribbon-long') {
    R(g, cx - 19, top, 38, 16, hair);
    R(g, cx - 19, top + 14, 6, 52, hair);
    R(g, cx + 13, top + 14, 6, 52, hair);
    R(g, cx - 10, top + 4, 3, 30, shine);
    R(g, cx + 6, top + 6, 3, 22, shine);
    if (style === 'ribbon-long') {
      R(g, cx - 24, top + 8, 8, 6, colors.accent);
      R(g, cx + 16, top + 8, 8, 6, colors.accent);
    }
  } else if (style === 'ponytail') {
    R(g, cx - 17, top, 34, 15, hair);
    R(g, cx + 14, top + 2, 7, 42, hair);
    R(g, cx + 14, top + 2, 7, 5, colors.accent);
    R(g, cx - 8, top + 4, 3, 12, shine);
  } else if (style === 'wavy') {
    R(g, cx - 20, top, 40, 17, hair);
    R(g, cx - 20, top + 15, 7, 30, hair);
    R(g, cx + 13, top + 15, 7, 30, hair);
    R(g, cx - 10, top + 4, 3, 20, shine);
  } else if (style === 'helm') {
    R(g, cx - 18, top - 1, 36, 12, colors.dress);
    R(g, cx - 18, top - 1, 36, 3, colors.accent);
    R(g, cx - 14, top + 11, 4, 22, colors.hair);
    R(g, cx + 10, top + 11, 4, 22, colors.hair);
  }
  R(g, cx - 18, top, 36, 4, dark);
}

/** Race features on a battle sprite. */
function drawRaceFighter(g, race, colors, cx, top) {
  if (race === 'elf' || race === 'dark-elf') {
    R(g, cx - 28, top + 12, 11, 4, colors.skin);
    R(g, cx + 17, top + 12, 11, 4, colors.skin);
  } else if (race === 'oni') {
    R(g, cx - 16, top - 6, 5, 9, '#d8d8e0');
    R(g, cx + 11, top - 6, 5, 9, '#d8d8e0');
  } else if (race === 'lamia') {
    R(g, cx - 22, top + 10, 6, 10, colors.hair);
    R(g, cx + 16, top + 10, 6, 10, colors.hair);
  } else if (race === 'fox') {
    R(g, cx - 16, top - 14, 8, 15, colors.hair);
    R(g, cx + 8, top - 14, 8, 15, colors.hair);
    R(g, cx - 14, top - 11, 4, 9, '#f2b8c8');
    R(g, cx + 10, top - 11, 4, 9, '#f2b8c8');
    // A fox tail behind the figure.
    R(g, cx + 24, top + 56, 10, 26, colors.hair);
    R(g, cx + 24, top + 56, 10, 5, '#fdf6ee');
  } else if (race === 'dragonborn') {
    R(g, cx - 20, top - 8, 5, 11, '#e8d8b0');
    R(g, cx + 15, top - 8, 5, 11, '#e8d8b0');
    R(g, cx - 12, top + 30, 3, 3, colors.accent);
    R(g, cx + 9, top + 30, 3, 3, colors.accent);
    // A dragon tail behind the figure.
    R(g, cx + 22, top + 62, 12, 20, shade(colors.dress, 0.8));
    R(g, cx + 30, top + 62, 6, 6, colors.accent);
  } else if (race === 'demon') {
    R(g, cx - 15, top - 5, 30, 6, colors.accent);
    R(g, cx - 24, top - 12, 6, 13, '#e8d8b0');
    R(g, cx + 18, top - 12, 6, 13, '#e8d8b0');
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
    R(g, cx - 30, 108, 60, 26, colors.dress);
    R(g, cx - 30, 108, 60, 3, colors.trim);
    R(g, cx - 4, 108, 8, 30, colors.accent);
    R(g, cx - 20, 76, 40, 34, colors.dress);
    R(g, cx - 20, 76, 40, 4, colors.trim);
    R(g, cx - 28, 78, 8, 26, colors.skin);
    R(g, cx + 20, 78, 8, 26, colors.skin);
    R(g, cx - 7, 64, 14, 14, colors.skin);
    R(g, cx - 17, 26, 34, 40, colors.skin);
    R(g, cx - 17, 26, 3, 40, colors.trim);
    R(g, cx + 14, 26, 3, 40, colors.trim);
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
    // A coiled serpent tail instead of legs.
    R(g, cx - 26, 136, 52, 16, colors.hair);
    R(g, cx - 30, 150, 60, 12, colors.hair);
    R(g, cx - 30, 150, 60, 3, colors.accent);
    R(g, cx - 26, 136, 52, 3, shade(colors.hair, 0.6));
    R(g, cx + 26, 158, 10, 8, colors.accent);
  }
  // Flared dress / coat with sheen stripes.
  R(g, cx - 28, 108, 56, 26, colors.dress);
  R(g, cx - 33, 130, 66, 9, colors.dress);
  R(g, cx - 33, 130, 66, 3, colors.trim);
  R(g, cx - 5, 108, 10, 32, colors.accent);
  R(g, cx - 24, 108, 4, 32, 'rgba(255,255,255,0.12)');
  R(g, cx + 20, 108, 4, 32, 'rgba(255,255,255,0.12)');
  // Torso, epaulettes and arms.
  R(g, cx - 19, 76, 38, 34, colors.dress);
  R(g, cx - 19, 76, 38, 4, colors.trim);
  R(g, cx - 19, 104, 38, 4, colors.accent);
  R(g, cx - 26, 74, 10, 8, colors.accent);
  R(g, cx + 16, 74, 10, 8, colors.accent);
  R(g, cx - 28, 78, 9, 26, colors.skin);
  R(g, cx + 19, 78, 9, 26, colors.skin);
  // Gem brooch.
  R(g, cx - 5, 88, 10, 8, colors.accent);
  R(g, cx - 3, 90, 6, 4, '#ffffff');
  // Neck, face.
  R(g, cx - 7, 64, 14, 14, colors.skin);
  R(g, cx - 17, 22, 34, 44, colors.skin);
  R(g, cx - 17, 22, 3, 44, colors.trim);
  R(g, cx + 14, 22, 3, 44, colors.trim);
  R(g, cx - 17, 62, 34, 4, colors.trim);
  R(g, cx - 17, 22, 6, 44, 'rgba(0,0,0,0.08)');
  drawHairFighter(g, art.hair, colors, cx, 16, 1);
  drawRaceFighter(g, art.race, colors, cx, 16);
  // Eyes: two-tone iris, twin highlights, heavy lashes.
  for (const ex of [cx - 12, cx + 4]) {
    R(g, ex - 1, 36, 10, 2, '#1a1214');
    R(g, ex, 38, 8, 6, '#fdf6ee');
    R(g, ex + 1, 38, 6, 6, colors.accent);
    R(g, ex + 2, 39, 4, 5, shade(colors.accent, 0.55));
    R(g, ex + 3, 39, 2, 5, '#1a1214');
    R(g, ex + 1, 39, 2, 2, '#ffffff');
  }
  R(g, cx - 13, 32, 8, 2, colors.trim);
  R(g, cx + 5, 32, 8, 2, colors.trim);
  R(g, cx - 4, 56, 8, 2, '#a34a3a');
  // Prop in the right hand.
  if (art.prop === 'whip') drawProp(g, 'whip', colors, cx + 28, 118, 30, 0.8);
  else drawProp(g, art.prop, colors, cx + 28, 108, 44, 0.8);
  // Player-only: a blue sash and a ribbon in his hair.
  if (isPlayer) {
    R(g, cx - 19, 96, 38, 4, '#4fc3f7');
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
  g.fillStyle = '#f4ead8';
  g.font = 'bold 17px "Trebuchet MS", sans-serif';
  g.textAlign = 'center';
  g.fillText(champ.name, 110, 230);
  g.fillStyle = '#b39db8';
  g.font = '13px "Trebuchet MS", sans-serif';
  g.fillText(`${champ.race} · ${champ.weapon} — ${champ.trait}`, 110, 250);
  // Lore, wrapped to at most three short lines inside the poster.
  g.fillStyle = '#f4ead8';
  g.font = '11px "Trebuchet MS", sans-serif';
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
