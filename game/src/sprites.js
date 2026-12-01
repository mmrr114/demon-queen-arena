// All art is code-drawn pixel art: bold outlines, layered cel shading, no files. Each
// champion (and the player) gets cached offscreen canvases: large bust portraits at
// higher fidelity than the battle sprites, in several expression states (confident,
// strained, desperate, defeated), full-body battle sprites (standing or kneeling), and
// gallery posters. The Mistress also has a "queen" form — her Demon Queen true shape,
// with a darker palette, grander crown and horns. Every outfit is glamorous but fully
// covering, drawn as stylised arena fashion: high collars, epaulettes, frills, ribbons
// and gem brooches.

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

/** Palette overrides for the Demon Queen's true form. */
const QUEEN_COLORS = { dress: '#4a0e1c', hair: '#170a14', accent: '#e5534b', trim: '#0a0408' };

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
  const gg = Math.round(((n >> 8) & 255) * factor);
  const b = Math.round((n & 255) * factor);
  return `rgb(${r},${gg},${b})`;
}

/** Lighten a hex colour toward white by a factor (0..1). */
function tint(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) + (255 - ((n >> 16) & 255)) * factor);
  const gg = Math.round(((n >> 8) & 255) + (255 - ((n >> 8) & 255)) * factor);
  const b = Math.round((n & 255) + (255 - (n & 255)) * factor);
  return `rgb(${r},${gg},${b})`;
}

function colorsFor(champ, form) {
  if (form === 'queen' && champ.id === 'mistress') return { ...champ.colors, ...QUEEN_COLORS };
  return champ.colors;
}

/**
 * Hair with strand shapes and a glossy shine band, drawn over the face box.
 * top/left/right/bottom bound the hair mass; faceTop is where the fringe ends.
 */
function drawHair(g, style, colors, top, left, right, bottom, faceTop) {
  const hair = colors.hair;
  const dark = shade(hair, 0.55);
  const light = tint(hair, 0.35);
  const w = right - left;
  if (style === 'bob') {
    R(g, left - 4, top, w + 8, 26, hair);
    R(g, left - 4, top + 20, 6, 30, hair);
    R(g, right - 2, top + 20, 6, 30, hair);
    R(g, left - 4, top, w + 8, 5, dark);
    // Strands: two tapered locks over the fringe.
    R(g, left + 6, top + 14, 3, 12, dark);
    R(g, right - 10, top + 14, 3, 12, dark);
  } else if (style === 'long') {
    R(g, left - 5, top, w + 10, 22, hair);
    R(g, left - 5, top + 18, 7, bottom - top - 10, hair);
    R(g, right - 2, top + 18, 7, bottom - top - 10, hair);
    R(g, left - 5, top, w + 10, 5, dark);
    // Strand separations running down the side locks.
    R(g, left - 3, top + 30, 2, bottom - top - 44, dark);
    R(g, right + 1, top + 30, 2, bottom - top - 44, dark);
    R(g, left + 8, top + 12, 3, 14, dark);
    R(g, right - 12, top + 12, 3, 14, dark);
  } else if (style === 'ponytail') {
    R(g, left - 3, top, w + 6, 20, hair);
    R(g, right + 2, top + 4, 8, 44, hair);
    R(g, right + 2, top + 4, 8, 6, colors.accent);
    R(g, right + 4, top + 16, 2, 26, dark);
    R(g, left + 4, top + 10, 3, 12, dark);
  } else if (style === 'wavy') {
    R(g, left - 6, top, w + 12, 24, hair);
    R(g, left - 6, top + 20, 8, 34, hair);
    R(g, right - 2, top + 20, 8, 34, hair);
    R(g, left - 6, top, w + 12, 5, dark);
    // Wave scallops along the bottom edge of the fringe.
    for (let i = 0; i < 4; i += 1) R(g, left + 2 + i * 11, top + 20, 6, 5, hair);
    R(g, left + 6, top + 12, 3, 12, dark);
    R(g, right - 10, top + 12, 3, 12, dark);
  } else if (style === 'helm') {
    R(g, left - 4, top - 2, w + 8, 16, colors.dress);
    R(g, left - 4, top - 2, w + 8, 4, colors.accent);
    R(g, left + 6, top - 8, 4, 8, colors.accent);
    R(g, right - 10, top - 8, 4, 8, colors.accent);
    R(g, left - 4, top + 10, w + 8, 3, shade(colors.dress, 0.6));
  } else if (style === 'spiky') {
    R(g, left - 2, top, w + 4, 12, hair);
    R(g, left + 2, top - 6, 5, 8, hair);
    R(g, left + 12, top - 9, 5, 10, hair);
    R(g, right - 7, top - 6, 5, 8, hair);
    R(g, left - 2, top + 10, 5, 12, hair);
    R(g, right - 3, top + 10, 5, 12, hair);
    R(g, left + 8, top + 2, 3, 8, dark);
    R(g, right - 12, top + 2, 3, 8, dark);
  }
  // Glossy shine band across the crown, and the fringe line over the face.
  R(g, left + 4, top + 3, w - 8, 3, light);
  R(g, left + 8, top + 7, w - 18, 2, light);
  R(g, left, faceTop, w, 4, hair);
}

/**
 * A face in one of four expression states. Eyes are big and detailed: sclera, two-tone
 * iris, pupil, twin highlights and a heavy lash line; brows and mouth carry the mood.
 * Coordinates are for the portrait face box (eyes at y, spanning left..right).
 */
function drawFace(g, expr, colors, left, right, eyeY, scale) {
  const cx = (left + right) / 2;
  const iris = colors.accent;
  const eyeW = 8 * scale;
  const eyeH = expr === 'desperate' ? 6 * scale : 5 * scale;
  for (const x of [left, right - eyeW]) {
    if (expr === 'defeated') {
      // Downcast: lids nearly shut, no glint, gaze to the floor.
      R(g, x - 1, eyeY + 2 * scale, eyeW + 2, 2 * scale, '#1a1214');
      R(g, x, eyeY + 4 * scale, eyeW, 1 * scale, shade(iris, 0.6));
      R(g, x - 1, eyeY + 1 * scale, eyeW + 2, 1.5 * scale, colors.trim);
    } else {
      // Sclera and iris.
      R(g, x, eyeY, eyeW, eyeH, '#fdf6ec');
      R(g, x + 1, eyeY, eyeW - 2, eyeH, iris);
      R(g, x + 1, eyeY, eyeW - 2, 2 * scale, tint(iris === '#e5534b' ? '#e5534b' : iris, 0.45));
      R(g, x + 3 * scale, eyeY + 1 * scale, 2.5 * scale, eyeH - 2 * scale, '#14090d');
      // Twin highlights.
      R(g, x + 1.5 * scale, eyeY + 1 * scale, 2 * scale, 2 * scale, '#ffffff');
      R(g, x + 5 * scale, eyeY + 3.5 * scale, 1.5 * scale, 1.5 * scale, '#ffffff');
      // Heavy upper lash; strained and confident eyes sit lower-lidded.
      const lid = expr === 'confident' ? 2 * scale : expr === 'strained' ? 1.5 * scale : 0.5 * scale;
      R(g, x - 1, eyeY - 1, eyeW + 2, lid + 1, '#1a1214');
      R(g, x, eyeY + eyeH, eyeW, 1, 'rgba(26,18,20,0.55)');
    }
  }
  // Brows.
  const browY = eyeY - 7 * scale;
  if (expr === 'confident') {
    // Angled down toward the nose: command.
    R(g, left - 1, browY, 11 * scale, 2, colors.trim);
    R(g, left + 8 * scale, browY + 2, 4 * scale, 2, colors.trim);
    R(g, right - 11 * scale, browY, 11 * scale, 2, colors.trim);
    R(g, right - 12 * scale, browY + 2, 4 * scale, 2, colors.trim);
  } else if (expr === 'strained') {
    R(g, left - 1, browY + 1, 11 * scale, 2, colors.trim);
    R(g, left + 8 * scale, browY + 3, 4 * scale, 2, colors.trim);
    R(g, right - 11 * scale, browY + 1, 11 * scale, 2, colors.trim);
    R(g, right - 12 * scale, browY + 3, 4 * scale, 2, colors.trim);
    // A tension line between the brows.
    R(g, cx - 1, browY + 2, 2, 4 * scale, shade(colors.skin, 0.8));
  } else if (expr === 'desperate') {
    // Raised and arched: alarm.
    R(g, left - 1, browY - 2, 11 * scale, 2, colors.trim);
    R(g, left + 1, browY - 4, 8 * scale, 2, colors.trim);
    R(g, right - 11 * scale, browY - 2, 11 * scale, 2, colors.trim);
    R(g, right - 9 * scale, browY - 4, 8 * scale, 2, colors.trim);
  } else {
    // Defeated: lowered, sloping down at the outer ends.
    R(g, left - 1, browY + 2, 11 * scale, 2, colors.trim);
    R(g, left - 1, browY, 4 * scale, 2, colors.trim);
    R(g, right - 11 * scale, browY + 2, 11 * scale, 2, colors.trim);
    R(g, right - 4 * scale, browY, 4 * scale, 2, colors.trim);
  }
  // Nose hint and mouth.
  const mouthY = eyeY + 24 * scale;
  R(g, cx + 3 * scale, eyeY + 15 * scale, 2, 4 * scale, shade(colors.skin, 0.8));
  if (expr === 'confident') {
    R(g, cx - 6 * scale, mouthY, 12 * scale, 2, '#a34a3a');
    R(g, cx - 6 * scale, mouthY, 7 * scale, 2, '#7c2f26');
    R(g, cx + 4 * scale, mouthY - 2, 3 * scale, 2, '#a34a3a');
  } else if (expr === 'strained') {
    // Gritted teeth: a pale bar with dark ticks.
    R(g, cx - 6 * scale, mouthY, 12 * scale, 3, '#f4ead8');
    R(g, cx - 6 * scale, mouthY, 12 * scale, 1, '#7c2f26');
    R(g, cx - 2 * scale, mouthY, 1, 3, '#7c2f26');
    R(g, cx + 2 * scale, mouthY, 1, 3, '#7c2f26');
  } else if (expr === 'desperate') {
    // Small open oval.
    R(g, cx - 3 * scale, mouthY - 1, 6 * scale, 5 * scale, '#7c2f26');
    R(g, cx - 3 * scale, mouthY + 2 * scale, 6 * scale, 2, '#a34a3a');
  } else {
    // Defeated: a small downturned line.
    R(g, cx - 5 * scale, mouthY + 2, 10 * scale, 2, '#7c2f26');
    R(g, cx - 5 * scale, mouthY, 2, 2, '#7c2f26');
    R(g, cx + 3 * scale, mouthY, 2, 2, '#7c2f26');
  }
  // Blush: bright command at ease, feverish when desperate, faint when defeated.
  const blush = expr === 'desperate' ? 'rgba(225,80,80,0.65)' : expr === 'defeated' ? 'rgba(220,90,90,0.3)' : 'rgba(220,90,90,0.5)';
  R(g, left - 3 * scale, eyeY + 12 * scale, 6 * scale, 3, blush);
  R(g, right - 3 * scale, eyeY + 12 * scale, 6 * scale, 3, blush);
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
    R(g, x, y - len, w, len * 0.3, '#ffffff');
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

/** Extra headgear / accessories. `form` grandens the Mistress's crown and horns. */
function drawExtra(g, extra, colors, cx, top, scale, form) {
  if (extra === 'tiara') {
    R(g, cx - 12 * scale, top - 2, 24 * scale, 4 * scale, colors.accent);
    R(g, cx - 2, top - 8 * scale, 4 * scale, 8 * scale, colors.accent);
    R(g, cx - 2, top - 8 * scale, 4 * scale, 3 * scale, '#ffffff');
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
    const big = form === 'queen' ? 1.5 : 1;
    // Golden crown with spikes, flanked by curved demon horns.
    R(g, cx - 14 * scale * big, top - 8 * scale * big, 28 * scale * big, 8 * scale * big, colors.accent);
    for (let i = -1; i <= 1; i += 1) R(g, cx + i * 10 * scale - 2, top - 14 * scale * big, 4 * scale, 8 * scale * big, colors.accent);
    R(g, cx - 2, top - 6 * scale * big, 4, 4, '#ffffff');
    const horn = form === 'queen' ? '#f0e2c0' : '#e8d8b0';
    R(g, cx - 26 * scale * big, top - 18 * scale * big, 6 * scale, 20 * scale * big, horn);
    R(g, cx + 20 * scale * big, top - 18 * scale * big, 6 * scale, 20 * scale * big, horn);
    R(g, cx - 28 * scale * big, top - 22 * scale * big, 6 * scale, 6 * scale, horn);
    R(g, cx + 22 * scale * big, top - 22 * scale * big, 6 * scale, 6 * scale, horn);
  } else if (extra === 'scarf') {
    R(g, cx - 14 * scale, top + 34 * scale, 28 * scale, 5 * scale, colors.accent);
  }
}

/** Ornate costume on the portrait's shoulders: collar, frills, epaulettes, brooch. */
function drawCostume(g, colors, expr) {
  // Shoulders and dress with layered shading and a sheen stripe.
  R(g, 22, 118, 76, 42, colors.dress);
  R(g, 66, 118, 32, 42, shade(colors.dress, 0.7));
  R(g, 30, 122, 6, 34, tint(colors.dress, 0.25));
  R(g, 22, 118, 76, 6, colors.trim);
  // Epaulettes with fringe ticks.
  R(g, 18, 116, 18, 7, colors.accent);
  R(g, 84, 116, 18, 7, colors.accent);
  for (let i = 0; i < 4; i += 1) {
    R(g, 19 + i * 4, 123, 2, 4, colors.accent);
    R(g, 85 + i * 4, 123, 2, 4, shade(colors.accent, 0.7));
  }
  // High collar and its frill row (scallops).
  R(g, 44, 110, 32, 12, colors.trim);
  for (let i = 0; i < 6; i += 1) {
    R(g, 45 + i * 5, 120, 4, 3, i % 2 ? colors.accent : tint(colors.accent, 0.4));
  }
  // Ribbon bow under the collar.
  R(g, 54, 124, 5, 5, colors.accent);
  R(g, 61, 124, 5, 5, colors.accent);
  R(g, 58, 125, 4, 3, shade(colors.accent, 0.7));
  // Gem brooch with a sparkle.
  R(g, 56, 134, 8, 10, colors.accent);
  R(g, 58, 136, 4, 4, tint(colors.accent, 0.5));
  R(g, 59, 135, 2, 2, '#ffffff');
  if (expr === 'defeated') {
    // A shoulder slumps: one epaulette sits lower and duller.
    R(g, 84, 120, 18, 7, shade(colors.accent, 0.55));
  }
}

/** The large bust portrait (120x160), in an expression state and form. */
function buildPortrait(champ, expr, form) {
  const c = makeCanvas(120, 160);
  const g = c.getContext('2d');
  const colors = colorsFor(champ, form);
  const art = ART[champ.id];
  // Backdrop: vertical cel bands of her colours inside a gilded frame.
  R(g, 0, 0, 120, 160, '#160a1c');
  R(g, 6, 6, 108, 148, shade(colors.dress, 0.45));
  R(g, 6, 6, 36, 148, shade(colors.dress, 0.6));
  R(g, 78, 6, 36, 148, shade(colors.dress, 0.35));
  R(g, 14, 14, 92, 92, shade(colors.dress, 0.75));
  // Gilded frame with corner ornaments.
  R(g, 6, 6, 108, 4, colors.accent);
  R(g, 6, 150, 108, 4, colors.accent);
  R(g, 6, 6, 4, 148, colors.accent);
  R(g, 110, 6, 4, 148, colors.accent);
  for (const [fx, fy] of [[6, 6], [106, 6], [6, 146], [106, 146]]) {
    R(g, fx, fy, 8, 8, colors.accent);
    R(g, fx + 2, fy + 2, 4, 4, tint(colors.accent, 0.45));
  }
  drawCostume(g, colors, expr);
  // Neck and face, with a soft shadow down one side.
  R(g, 50, 96, 20, 18, colors.skin);
  R(g, 62, 96, 8, 18, shade(colors.skin, 0.82));
  R(g, 50, 96, 20, 4, shade(colors.skin, 0.75));
  R(g, 38, 34, 44, 66, colors.skin);
  R(g, 66, 34, 16, 66, shade(colors.skin, 0.88));
  R(g, 38, 34, 3, 66, colors.trim);
  R(g, 79, 34, 3, 66, colors.trim);
  R(g, 38, 96, 44, 4, colors.trim);
  drawHair(g, art.hair, colors, 26, 38, 82, 118, 40);
  drawExtra(g, art.extra, colors, 60, 26, 1, form);
  drawFace(g, expr, colors, 45, 75, 60, 1);
  // The prop, resting at the frame's edge.
  if (art.prop === 'whip') drawProp(g, 'whip', colors, 104, 150, 40, 1);
  else if (art.prop === 'crop') drawProp(g, 'crop', colors, 102, 148, 46, 1);
  else if (art.prop === 'staff') drawProp(g, 'staff', colors, 104, 150, 60, 1);
  return c;
}

/** The full-body battle sprite (96x144), standing tall or kneeling in defeat. */
function buildFighter(champ, pose, form) {
  const c = makeCanvas(96, 144);
  const g = c.getContext('2d');
  const colors = colorsFor(champ, form);
  const art = ART[champ.id];
  const cx = 48;
  const kneel = pose === 'kneel';
  // Lower body: a wide confident stance, or the folded mound of a kneeling figure.
  if (kneel) {
    R(g, cx - 30, 118, 60, 22, colors.dress);
    R(g, cx - 30, 118, 60, 4, colors.trim);
    R(g, cx - 34, 136, 68, 6, shade(colors.dress, 0.7));
    R(g, cx - 34, 136, 68, 2, colors.accent);
    R(g, cx - 4, 118, 8, 22, colors.accent);
    R(g, cx + 14, 122, 12, 5, colors.trim);
    R(g, cx - 26, 122, 12, 5, colors.trim);
  } else {
    R(g, cx - 22, 128, 14, 12, colors.trim);
    R(g, cx + 8, 128, 14, 12, colors.trim);
    R(g, cx - 22, 126, 14, 3, colors.accent);
    R(g, cx + 8, 126, 14, 3, colors.accent);
    R(g, cx - 18, 108, 8, 20, shade(colors.dress, 0.6));
    R(g, cx + 10, 108, 8, 20, shade(colors.dress, 0.6));
  }
  // Flared dress / coat with layered shading and sheen.
  const skirtY = kneel ? 96 : 88;
  R(g, cx - 24, skirtY, 48, 22, colors.dress);
  R(g, cx + 6, skirtY, 18, 22, shade(colors.dress, 0.7));
  R(g, cx - 28, skirtY + 18, 56, 8, colors.dress);
  R(g, cx - 28, skirtY + 18, 56, 3, colors.trim);
  R(g, cx - 4, skirtY, 8, 26, colors.accent);
  // Torso, epaulettes, brooch and arms.
  const torsoY = kneel ? 70 : 62;
  R(g, cx - 16, torsoY, 32, 28, colors.dress);
  R(g, cx + 4, torsoY, 12, 28, shade(colors.dress, 0.7));
  R(g, cx - 16, torsoY, 32, 4, colors.trim);
  R(g, cx - 16, torsoY + 24, 32, 4, colors.accent);
  R(g, cx - 20, torsoY - 2, 10, 5, colors.accent);
  R(g, cx + 10, torsoY - 2, 10, 5, colors.accent);
  R(g, cx - 2, torsoY + 10, 4, 5, colors.accent);
  R(g, cx - 24, torsoY + 2, 8, 22, colors.skin);
  R(g, cx + 16, torsoY + 2, 8, 22, colors.skin);
  R(g, cx - 24, torsoY + 2, 8, 6, colors.dress);
  R(g, cx + 16, torsoY + 2, 8, 6, colors.dress);
  // Neck, face (bowed when kneeling), hair and headgear.
  const headY = kneel ? 26 : 18;
  R(g, cx - 6, headY + 34, 12, 12, colors.skin);
  R(g, cx - 14, headY, 28, 36, colors.skin);
  R(g, cx + 5, headY, 9, 36, shade(colors.skin, 0.88));
  R(g, cx - 14, headY, 3, 36, colors.trim);
  R(g, cx + 11, headY, 3, 36, colors.trim);
  R(g, cx - 14, headY + 32, 28, 4, colors.trim);
  drawHair(g, art.hair, colors, headY - 6, cx - 14, cx + 14, headY + 44, headY + 4);
  drawExtra(g, art.extra, colors, cx, headY - 6, 0.7, form);
  if (kneel) {
    // Bowed head: lash line low, gaze down, mouth a small flat line.
    R(g, cx - 10, headY + 20, 7, 2, '#1a1214');
    R(g, cx + 3, headY + 20, 7, 2, '#1a1214');
    R(g, cx - 11, headY + 15, 7, 2, colors.trim);
    R(g, cx + 4, headY + 15, 7, 2, colors.trim);
    R(g, cx - 3, headY + 29, 7, 2, '#7c2f26');
  } else {
    drawFace(g, 'confident', colors, cx - 10, cx + 10, headY + 15, 0.62);
  }
  // Prop in the right hand — lowered when kneeling.
  const propY = kneel ? 122 : 96;
  if (art.prop === 'whip') drawProp(g, 'whip', colors, cx + 22, propY + 22, 30, 0.8);
  else if (art.prop === 'crop') drawProp(g, 'crop', colors, cx + 22, propY, 34, 0.8);
  else drawProp(g, art.prop, colors, cx + 22, propY, 44, 0.8);
  // Player-only: a blue sash.
  if (champ.id === 'ren') R(g, cx - 16, torsoY + 16, 32, 4, '#4fc3f7');
  return c;
}

/** The player's colours, as a champion-shaped record. */
export const PLAYER_CHAMP = {
  id: 'ren',
  name: 'Ren',
  title: 'the Lone Challenger',
  colors: { skin: '#f2c9a4', hair: '#2e4a7a', dress: '#274b73', accent: '#f2c94c', trim: '#101820', prop: '#dfe6ea' },
};

/**
 * Cached large portrait canvas for a champion, in an expression state
 * ('confident' | 'strained' | 'desperate' | 'defeated') and form ('normal' | 'queen').
 */
export function getPortrait(champ, expr = 'confident', form = 'normal') {
  const key = `${champ.id}:${expr}:${form}`;
  let canvas = portraitCache.get(key);
  if (!canvas) {
    canvas = buildPortrait(champ, expr, form);
    portraitCache.set(key, canvas);
  }
  return canvas;
}

/** Cached full-body battle sprite: pose 'stand' or 'kneel', form 'normal' or 'queen'. */
export function getFighter(champ, pose = 'stand', form = 'normal') {
  const key = `${champ.id}:${pose}:${form}`;
  let canvas = fighterCache.get(key);
  if (!canvas) {
    canvas = buildFighter(champ, pose, form);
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
