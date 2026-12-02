// Drawing only: the world's state and the current screen in, pixels out. The 960x540
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Pixel-art sprites are drawn with smoothing off; text that holds a number is rebuilt
// only when the number changes, so a frame allocates nothing.
//
// LAYOUT (v4): every screen is drawn from the strict grid in config LAYOUT — a top HUD
// bar with aligned meter groups, a reserved decree slot, a centre stage zone with a fixed
// ground line, and a fixed-height bottom deck (a 3-line log over an even command grid).
// QTE bars and cut-ins render as centred modals inside the stage zone, dimming only it.
//
// TYPOGRAPHY (v4): elegant serif headings with letter-spacing and a soft antique-gold
// gradient; warm ivory body text, never pure white; soft dark outlines instead of neon
// glow; muted damage numbers and a dimmed crimson vignette. Candlelit salon palette.
import { AFFINITY_REWARDS, CHAMPIONS, COLETTE, COMMANDS, ENDINGS, FIELD, FINISHERS, FONT_BODY, FONT_SERIF, HEADMAID, HOWTO, INTRO_LINES, LAYOUT, LORE_CODEX, PALETTE, PLAYER, SHOP_ITEMS, SKILLS, SP_COST, UPGRADES } from './config.js';
import { availableCommands, availableItems, maidAudienceAvailable } from './world.js';
import { PLAYER_CHAMP, getFighter, getPortrait, getPoster } from './sprites.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_HOWTO = 'howto';
export const SCREEN_GALLERY = 'gallery';
export const SCREEN_INTRO = 'intro';
export const SCREEN_DIALOGUE = 'dialogue';
export const SCREEN_VS = 'vs';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_SUBMISSION = 'submission';
export const SCREEN_RESULTS = 'results';
export const SCREEN_OVER = 'over';
export const SCREEN_SALON = 'salon';
export const SCREEN_SETTLEMENT = 'settlement';
export const SCREEN_GROWTH = 'growth';
export const SCREEN_SHOP = 'shop';
export const SCREEN_SPAR = 'spar';
export const SCREEN_ENDING = 'ending';

const GOLD = PALETTE.gold;
const IVORY = PALETTE.text;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

/** Expression state for a champion at the battle's current HP. */
export function expressionFor(battle) {
  if (!battle) return 'confident';
  const frac = battle.enemyHp / battle.champ.hp;
  if (battle.result === 'lose') return 'defeated';
  if (frac <= 0.25) return 'desperate';
  if (frac <= 0.5) return 'strained';
  return 'confident';
}

/** Wrap text to lines that fit `maxWidth` at the current font. */
function wrapLines(context, value, maxWidth) {
  const words = value.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (context.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const fonts = new Map();
  // Impact particles, renderer-local and visual only: spawned when a damage
  // float appears, driven by frame time, never by game logic. A tiny LCG keeps
  // their directions deterministic for a given float.
  let particles = [];
  let lastFloatObj = null;
  let lastTime = 0;
  let burstSeed = 1234567;
  function burstRnd() {
    burstSeed = (burstSeed * 1664525 + 1013904223) >>> 0;
    return burstSeed / 4294967296;
  }
  function spawnBurst(f) {
    for (let i = 0; i < 10; i += 1) {
      const a = burstRnd() * Math.PI * 2;
      const speed = 40 + burstRnd() * 90;
      particles.push({
        x: f.x, y: f.y - 20,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 30,
        t: 0, life: 0.32 + burstRnd() * 0.14, color: f.color, size: 2 + burstRnd() * 3,
      });
    }
    if (particles.length > 120) particles.splice(0, particles.length - 120);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function font(size, bold, serif) {
    const key = `${serif ? 's' : 'b'}${bold ? 'b' : ''}${size}`;
    if (!fonts.has(key)) {
      fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${serif ? FONT_SERIF : FONT_BODY}`);
    }
    return fonts.get(key);
  }

  /** Body text in warm ivory with a soft dark outline — never pure white, never neon. */
  function text(value, x, y, size, color, align, bold, serif) {
    context.font = font(size, bold, serif);
    context.fillStyle = color || IVORY;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.shadowColor = 'rgba(0,0,0,0.55)';
    context.shadowBlur = 3;
    context.shadowOffsetY = 1;
    context.fillText(value, x, y);
    context.shadowColor = 'transparent';
    context.shadowBlur = 0;
    context.shadowOffsetY = 0;
  }

  /** A big serif heading in a soft antique-gold gradient, with letter-spacing. */
  function goldText(value, x, y, size, align, spacing) {
    context.font = font(size, true, true);
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    const grad = context.createLinearGradient(0, y - size, 0, y + 4);
    grad.addColorStop(0, PALETTE.goldHi);
    grad.addColorStop(1, PALETTE.goldLo);
    context.fillStyle = grad;
    context.shadowColor = 'rgba(0,0,0,0.6)';
    context.shadowBlur = 4;
    context.shadowOffsetY = 2;
    if (spacing) {
      const chars = [...value];
      let cx = x;
      const widths = chars.map((ch) => context.measureText(ch).width);
      const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
      if (align === 'center') cx = x - total / 2;
      const prevAlign = context.textAlign;
      context.textAlign = 'left';
      for (let i = 0; i < chars.length; i += 1) {
        context.fillText(chars[i], cx, y);
        cx += widths[i] + spacing;
      }
      context.textAlign = prevAlign;
    } else {
      context.fillText(value, x, y);
    }
    context.shadowColor = 'transparent';
    context.shadowBlur = 0;
    context.shadowOffsetY = 0;
  }

  function rect(x, y, w, h, color) {
    context.fillStyle = color;
    context.fillRect(x, y, w, h);
  }

  function panel(x, y, w, h) {
    rect(x, y, w, h, PALETTE.panel);
    context.strokeStyle = GOLD;
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }

  /** A gilded frame around a portrait, with corner studs. */
  function giltFrame(x, y, w, h, color) {
    context.strokeStyle = color || GOLD;
    context.lineWidth = 3;
    context.strokeRect(x + 1, y + 1, w - 2, h - 2);
    context.fillStyle = color || GOLD;
    for (const [fx, fy] of [[x, y], [x + w - 6, y], [x, y + h - 6], [x + w - 6, y + h - 6]]) {
      context.fillRect(fx, fy, 6, 6);
    }
  }

  /** Convert canvas-relative CSS pixels to logical playfield coordinates. */
  function toLogical(x, y) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (x * ratio - view.x) / view.scale,
      y: (y * ratio - view.y) / view.scale,
    };
  }

  /** The command grid: five even buttons in the fixed bottom deck, never moving. */
  function commandRects() {
    const count = COMMANDS.length;
    const width = (FIELD.width - LAYOUT.margin * 2 - 8 * (count - 1)) / count;
    return COMMANDS.map((c, i) => ({
      id: c.id,
      x: LAYOUT.margin + i * (width + 8),
      y: LAYOUT.cmds.y,
      w: width,
      h: LAYOUT.cmds.h,
    }));
  }

  /** Rects for the item menu entries, two columns inside the stage-zone modal. */
  function itemRects(count = 6) {
    const width = 270;
    const height = 44;
    const gapX = 16;
    const gapY = 8;
    const x0 = FIELD.width / 2 - width - gapX / 2;
    const y0 = 132;
    const out = [];
    for (let i = 0; i < count; i += 1) {
      out.push({
        index: i,
        x: x0 + (i % 2) * (width + gapX),
        y: y0 + Math.floor(i / 2) * (height + gapY),
        w: width,
        h: height,
      });
    }
    return out;
  }

  /** Rising embers for the title and victory screens. */
  function drawEmbers(time, count) {
    for (let i = 0; i < count; i += 1) {
      const seed = i * 137.5;
      const x = (seed * 7.3) % FIELD.width;
      const y = FIELD.height - ((time * 24 + seed) % (FIELD.height + 40)) + 20;
      const size = 2 + (i % 3);
      context.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(time + i));
      context.fillStyle = i % 4 === 0 ? '#d8b56a' : '#b04038';
      context.fillRect(x, y, size, size);
    }
    context.globalAlpha = 1;
  }

  function drawArenaBackdrop(time, darkened, battle) {
    // Deep purple hall, pillars, chandeliers, spotlights, a crowd of silhouettes, a lit floor.
    rect(0, 0, FIELD.width, FIELD.height, darkened ? '#12060f' : PALETTE.arena);
    const glow = context.createRadialGradient(480, 180, 40, 480, 180, 420);
    glow.addColorStop(0, darkened ? 'rgba(176,64,56,0.12)' : 'rgba(201,162,39,0.16)');
    glow.addColorStop(1, 'rgba(201,162,39,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    if (!battle) {
      // Balcony silhouettes with chandeliers. In battle the HUD meter band
      // occupies this height, so the battle screen hangs its own smaller
      // chandeliers at the stage edges instead (below).
      for (let i = 0; i < 3; i += 1) {
        const x = 120 + i * 360;
        rect(x, 30, 120, 16, '#1c0f22');
        rect(x + 44, 46, 4, 22, '#3d2346');
        context.fillStyle = GOLD;
        context.beginPath();
        context.arc(x + 46, 78, 12, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#d8b56a';
        for (let k = 0; k < 5; k += 1) context.fillRect(x + 34 + k * 6, 76, 3, 5);
      }
    } else {
      // Small chandeliers hanging at the stage's outer edges, clear of the
      // finisher strip, the mode tags and both duelists.
      for (const x of [120, 840]) {
        rect(x - 1, 104, 2, 34, '#3d2346');
        context.fillStyle = GOLD;
        context.beginPath();
        context.arc(x, 150, 10, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#d8b56a';
        for (let k = 0; k < 3; k += 1) context.fillRect(x - 8 + k * 6, 148, 3, 5);
      }
    }
    // Pillars: gradient-shaded with a lit edge and a shadowed edge, so the
    // hall reads as a room with depth instead of flat dark slabs.
    for (let i = 0; i < 6; i += 1) {
      const x = 60 + i * 170;
      const pillarGrad = context.createLinearGradient(x, 0, x + 34, 0);
      pillarGrad.addColorStop(0, '#1a0d1e');
      pillarGrad.addColorStop(0.5, '#33203c');
      pillarGrad.addColorStop(1, '#180b1c');
      context.fillStyle = pillarGrad;
      context.fillRect(x, 40, 34, 300);
      rect(x, 40, 2, 300, 'rgba(216,181,106,0.25)');
      rect(x + 32, 40, 2, 300, 'rgba(0,0,0,0.4)');
      rect(x - 6, 36, 46, 10, '#2f1a36');
      rect(x - 6, 36, 46, 2, 'rgba(216,181,106,0.3)');
    }
    // Spotlights sweeping the ring.
    context.save();
    context.globalAlpha = 0.08;
    for (let i = 0; i < 2; i += 1) {
      const sx = 200 + i * 560 + Math.sin(time * 0.7 + i * 2) * 60;
      context.fillStyle = '#d8b56a';
      context.beginPath();
      context.moveTo(sx, 0);
      context.lineTo(sx - 70, 396);
      context.lineTo(sx + 70, 396);
      context.closePath();
      context.fill();
    }
    context.restore();
    // The crowd: rows of bobbing heads, cheering harder when the meter is high.
    context.fillStyle = '#120818';
    for (let row = 0; row < 2; row += 1) {
      for (let i = 0; i < 24; i += 1) {
        const x = 20 + i * 40 + (row % 2) * 20;
        const y = 350 + row * 22 + Math.sin(time * 2 + i) * 2;
        context.beginPath();
        context.arc(x, y, 9, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Floor: a narrow band at the stage's ground line; below it the deck stays dark.
    rect(0, 380, FIELD.width, 16, PALETTE.floor);
    rect(0, 380, FIELD.width, 3, PALETTE.floorLine);
    rect(0, 396, FIELD.width, 144, PALETTE.backdrop);
    // A lit stage disc where the duel happens: a filled, radially shaded floor
    // with a golden ring, so the stage reads as a real platform instead of a
    // floating outline. Kept flat (ry 14) so the ring clears the battle log's
    // first line below it.
    const floorGrad = context.createRadialGradient(480, 390, 10, 480, 390, 350);
    floorGrad.addColorStop(0, '#43304a');
    floorGrad.addColorStop(0.7, '#2f1c36');
    floorGrad.addColorStop(1, '#241428');
    context.fillStyle = floorGrad;
    context.beginPath();
    context.ellipse(480, 390, 350, 14, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(201,162,39,0.55)';
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(480, 390, 350, 14, 0, 0, Math.PI * 2);
    context.stroke();
  }

  function drawBar(x, y, w, h, fraction, fill, back) {
    rect(x, y, w, h, back);
    rect(x, y, w * Math.max(0, Math.min(1, fraction)), h, fill);
    context.strokeStyle = '#0d0710';
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  /** HP bar with a ghost-drain trail: the pale bar drains toward the real value. */
  function drawGhostBar(x, y, w, h, hp, ghost, max, fill, back) {
    rect(x, y, w, h, back);
    rect(x, y, w * Math.max(0, Math.min(1, ghost / max)), h, '#e8d8f0');
    rect(x, y, w * Math.max(0, Math.min(1, hp / max)), h, fill);
    context.strokeStyle = '#0d0710';
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  /**
   * The top HUD bar: score centre, floor left, Valor right; below it, two aligned
   * meter groups (HP / SP / Stagger) of identical width, with the Crowd meter fixed
   * in the centre column. The decree slot below is always reserved, so a decree
   * never shifts the layout.
   */
  function drawHud(state, screen) {
    const meta = state.meta;
    text(`FLOOR ${Math.min(state.rung + 1, CHAMPIONS.length)} / ${CHAMPIONS.length}`, 20, 28, 17, GOLD, 'left', true, true);
    text(scoreLabel(state.score), FIELD.width / 2, 28, 20, IVORY, 'center', true, true);
    text(`VALOR ${meta.valor}`, FIELD.width - 20, 28, 17, PALETTE.goldHi, 'right', true, true);
    if (screen === SCREEN_PLAY && state.battle) {
      const battle = state.battle;
      const champ = battle.champ;
      const w = 400;
      const lx = 20;
      const rx = FIELD.width - 20 - w;
      // Labels above the HP bars, in each duelist's own colour.
      text(`REN  ${battle.playerHp}/${battle.playerMaxHp}`, lx, 44, 13, IVORY, 'left', true);
      text(`${champ.name.toUpperCase()}  ${battle.enemyHp}/${champ.hp}`, rx + w, 44, 13, champ.signature || IVORY, 'right', true);
      drawGhostBar(lx, 48, w, 13, battle.playerHp, battle.playerHpGhost, battle.playerMaxHp, PALETTE.hpPlayer, '#1c0f22');
      drawGhostBar(rx, 48, w, 13, battle.enemyHp, battle.enemyHpGhost, champ.hp, PALETTE.hpEnemy, '#1c0f22');
      // SP and Stagger, same widths, same rows on both sides.
      drawBar(lx, 64, w, 6, battle.playerSp / PLAYER.spMax, PALETTE.sp, '#1c0f22');
      drawBar(rx, 64, w, 6, battle.enemySp / PLAYER.spMax, PALETTE.sp, '#1c0f22');
      drawBar(lx, 72, w, 4, battle.playerStagger / 100, '#c98f4e', '#1c0f22');
      drawBar(rx, 72, w, 4, battle.enemyStagger / 100, '#c98f4e', '#1c0f22');
      // Crowd Favor, fixed in the centre column between the two meter groups:
      // label and value share one row, above a wider bar — nothing dangles
      // down toward the decree slot.
      text(`CROWD  ${Math.floor(battle.crowd)}%`, FIELD.width / 2, 44, 11, PALETTE.muted, 'center', true);
      drawBar(FIELD.width / 2 - 50, 48, 100, 13, battle.crowd / 100, '#d8b56a', '#1c0f22');
      // Mode tags sit at the top of the stage zone, opposite the turn counter.
      // (A crowd boon is announced in the log; it needs no banner of its own.)
      if (battle.spar) text('SPARRING', 20, LAYOUT.stage.y + 14, 12, PALETTE.muted, 'left', true);
      if (battle.colette) text('THE HIDDEN DUEL', 20, LAYOUT.stage.y + 14, 12, PALETTE.goldHi, 'left', true);
      if (battle.maid) text("THE HEAD MAID'S AUDIENCE", 20, LAYOUT.stage.y + 14, 12, PALETTE.goldHi, 'left', true);
    }
    // The decree slot is always reserved: a faint outline when no decree is active.
    const d = LAYOUT.decree;
    if (screen === SCREEN_PLAY && state.battle && state.battle.decreeBanner) {
      const decree = state.battle.decreeBanner;
      rect(FIELD.width / 2 - 300, d.y, 600, d.h, '#2a1220');
      context.strokeStyle = GOLD;
      context.lineWidth = 1;
      context.strokeRect(FIELD.width / 2 - 299, d.y + 1, 598, d.h - 2);
      text(`QUEEN'S DECREE — ${decree.name}: ${decree.desc}`, FIELD.width / 2, d.y + 15, 12, PALETTE.goldHi, 'center', true);
    } else if (screen === SCREEN_PLAY) {
      context.strokeStyle = 'rgba(201,162,39,0.18)';
      context.lineWidth = 1;
      context.strokeRect(FIELD.width / 2 - 299, d.y + 1, 598, d.h - 2);
    }
  }

  function drawFighterSprite(champ, x, y, w, h, flip, bob, lunge, flash, kneeling, queen) {
    const img = getFighter(champ, kneeling, queen);
    const yy = y + bob;
    context.save();
    context.imageSmoothingEnabled = false;
    if (flash > 0) {
      context.globalAlpha = 0.55 + 0.45 * Math.sin(flash * 40);
    }
    if (flip) {
      context.translate(x + w + lunge, yy);
      context.scale(-1, 1);
      context.drawImage(img, 0, 0, w, h);
    } else {
      context.translate(x + lunge, yy);
      context.drawImage(img, 0, 0, w, h);
    }
    context.restore();
  }

  function drawDialogueBox(name, lineText) {
    panel(40, 396, FIELD.width - 80, 108);
    text(name, 64, 428, 19, PALETTE.goldHi, 'left', true, true);
    context.font = font(18, false, false);
    const lines = wrapLines(context, lineText, FIELD.width - 140);
    let y = 458;
    for (const line of lines.slice(0, 2)) {
      text(line, 64, y, 18, IVORY, 'left');
      y += 26;
    }
    text('▼ SPACE — next · P — skip to VS', FIELD.width - 64, 492, 13, PALETTE.muted, 'right');
  }

  /** A menu button row: label left, detail right, gold edge when enabled. */
  function drawMenuButton(r, label, detail, enabled, hovered) {
    rect(r.x, r.y, r.w, r.h, !enabled ? '#241428' : hovered ? '#3d2346' : PALETTE.panel);
    context.strokeStyle = enabled ? GOLD : '#4a3550';
    context.lineWidth = 2;
    context.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    text(label, r.x + 16, r.y + r.h / 2 + 6, 18, enabled ? IVORY : '#6b5a70', 'left', true, true);
    if (detail) text(detail, r.x + r.w - 16, r.y + r.h / 2 + 5, 14, enabled ? PALETTE.muted : '#6b5a70', 'right');
  }

  /** Two-column screen header: serif title left, Valor right. */
  function drawScreenHeader(title, state) {
    goldText(title, 40, 52, 30, 'left', 2);
    if (state && state.meta) {
      text(`VALOR ${state.meta.valor}`, FIELD.width - 40, 50, 18, PALETTE.goldHi, 'right', true, true);
    }
    context.strokeStyle = 'rgba(201,162,39,0.5)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(40, 66);
    context.lineTo(FIELD.width - 40, 66);
    context.stroke();
  }

  function drawBackHint(label) {
    text(label || 'SPACE / click — back to the Salon', FIELD.width / 2, 528, 15, PALETTE.muted, 'center');
  }

  /** A candelabra: a gold stem, three candles, flames that flicker with time. */
  function drawCandelabra(x, baseY, time) {
    context.fillStyle = GOLD;
    context.fillRect(x - 14, baseY, 28, 4);
    context.fillRect(x - 2, baseY - 58, 4, 58);
    for (let i = -1; i <= 1; i += 1) {
      const cx = x + i * 11;
      const top = baseY - 58 - (i === 0 ? 8 : 0);
      context.fillStyle = '#f0e6cf';
      context.fillRect(cx - 3, top, 6, 58 - (top - (baseY - 58)));
      const fl = 1 + 0.18 * Math.sin(time * 7 + i * 2.1 + x * 0.13);
      const glow = context.createRadialGradient(cx, top - 8, 1, cx, top - 8, 24);
      glow.addColorStop(0, 'rgba(242,201,76,0.28)');
      glow.addColorStop(1, 'rgba(242,201,76,0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(cx, top - 8, 24, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#f2c94c';
      context.beginPath();
      context.ellipse(cx, top - 8, 3.5, 7 * fl, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#fff6d8';
      context.beginPath();
      context.ellipse(cx, top - 6, 1.8, 3.5 * fl, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTitle(state, best, time) {
    drawArenaBackdrop(time);
    drawEmbers(time, 28);
    // Candlelight at both edges: the salon's ambience, flickering.
    drawCandelabra(30, 336, time);
    drawCandelabra(928, 336, time);
    // Crown, serif title, subtitle — then the Queen herself, large.
    context.fillStyle = GOLD;
    context.fillRect(430, 44, 100, 6);
    for (let i = 0; i < 3; i += 1) context.fillRect(438 + i * 32, 30, 8, 16);
    goldText('ARENA OF THE', FIELD.width / 2, 100, 26, 'center', 4);
    goldText('DEMON QUEEN', FIELD.width / 2, 148, 50, 'center', 6);
    text('— THE QUEEN’S TOWER —', FIELD.width / 2, 176, 17, PALETTE.muted, 'center', true, true);
    text('“Kneel, or be crowned in defeat.” — The Mistress', FIELD.width / 2, 202, 15, PALETTE.goldHi, 'center');
    text('8 CHAMPIONS  ·  2 HIDDEN DUELS  ·  3 ENDINGS  ·  1 WISH', FIELD.width / 2, 226, 12, PALETTE.muted, 'center', true);
    // The hero: the Mistress in her true Queen's form, large and frontal, with
    // her epithet beneath. The seven tower champions stand in a row below her.
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(CHAMPIONS[7], 'confident', true), 660, 190, 180, 225);
    context.drawImage(getPortrait(PLAYER_CHAMP), 52, 258, 110, 138);
    context.restore();
    giltFrame(660, 190, 180, 225, '#b04038');
    giltFrame(52, 258, 110, 138);
    text('THE MISTRESS', 750, 432, 14, PALETTE.goldHi, 'center', true, true);
    text('REN', 107, 412, 14, IVORY, 'center', true, true);
    for (let i = 0; i < CHAMPIONS.length - 1; i += 1) {
      const x = 186 + i * 68;
      const unlocked = state.gallery[i];
      context.save();
      context.imageSmoothingEnabled = false;
      if (!unlocked) context.globalAlpha = 0.55;
      context.drawImage(getPortrait(CHAMPIONS[i]), x, 258, 56, 70);
      context.restore();
      text(CHAMPIONS[i].name, x + 28, 342, 11, unlocked ? IVORY : PALETTE.muted, 'center', true);
    }
    const meta = state.meta;
    if (meta && (meta.valor > 0 || meta.runs > 0 || meta.highestFloor > 0)) {
      text(`VALOR ${meta.valor}  ·  HIGHEST FLOOR ${meta.highestFloor}  ·  RUNS ${meta.runs}`, FIELD.width / 2, 420, 15, PALETTE.goldHi, 'center', true);
    }
    // The pull: one pulsing gold line — press start, enter the Salon.
    context.globalAlpha = 0.65 + 0.35 * Math.sin(time * 2.4);
    text('SPACE — enter the Salon      H — how to play      G — gallery', FIELD.width / 2, 446, 17, PALETTE.goldHi, 'center', true);
    context.globalAlpha = 1;
    if (best > 0) text(bestLabel(best), FIELD.width / 2, 472, 16, PALETTE.goldHi, 'center', true);
    if (Math.floor(time * 1.5) % 2 === 0) {
      text('— INSERT COIN —', FIELD.width / 2, 500, 17, PALETTE.goldHi, 'center', true, true);
    }
    text('All characters are adults. No explicit content — dominance by wit, posture and ritual.', FIELD.width / 2, 526, 12, PALETTE.muted, 'center');
  }

  function drawHowto() {
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawScreenHeader('HOW TO PLAY', null);
    let y = 100;
    for (const line of HOWTO) {
      context.font = font(15, false, false);
      const lines = wrapLines(context, line, FIELD.width - 160);
      for (const wrapped of lines) {
        text(wrapped, 80, y, 15, IVORY, 'left');
        y += 23;
      }
      y += 7;
    }
    text('SPACE / click — back to title', FIELD.width / 2, 520, 15, PALETTE.muted, 'center');
  }

  /** Affinity hearts: four stage diamonds, filled up to the affinity reached. */
  function drawAffinityMarks(x, y, affinity) {
    for (let i = 0; i < 4; i += 1) {
      const filled = affinity >= (i + 1) * 25;
      context.fillStyle = filled ? '#d8b56a' : '#4a3550';
      context.save();
      context.translate(x + i * 18, y);
      context.rotate(Math.PI / 4);
      context.fillRect(-4, -4, 8, 8);
      context.restore();
    }
    text(`${affinity}`, x + 80, y + 4, 12, PALETTE.muted, 'left', true);
  }

  /** The gallery's three tabs: posters, the lore codex, and the endings page. */
  function galleryTabRects() {
    return [
      { id: 'posters', x: 600, y: 34, w: 105, h: 26 },
      { id: 'codex', x: 715, y: 34, w: 105, h: 26 },
      { id: 'endings', x: 830, y: 34, w: 105, h: 26 },
    ];
  }

  function drawGallery(view) {
    const state = view.state;
    const mode = view.galleryMode || 'posters';
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawScreenHeader('CHAMPION GALLERY', state);
    const tabs = galleryTabRects();
    const labels = { posters: 'POSTERS', codex: 'CODEX', endings: 'ENDINGS' };
    for (const t of tabs) {
      const active = mode === t.id;
      rect(t.x, t.y, t.w, t.h, active ? '#3d2346' : PALETTE.panel);
      context.strokeStyle = active ? GOLD : '#4a3550';
      context.lineWidth = 1;
      context.strokeRect(t.x + 0.5, t.y + 0.5, t.w - 1, t.h - 1);
      text(labels[t.id], t.x + t.w / 2, t.y + 18, 13, active ? PALETTE.goldHi : PALETTE.muted, 'center', true);
    }
    if (mode === 'codex') {
      drawCodex(view.codex || []);
      return;
    }
    if (mode === 'endings') {
      drawEndingsPage(state);
      return;
    }
    text('Ten duelists wait — eight on the tower, two hidden. Defeat a champion to unveil her poster.', FIELD.width / 2, 88, 14, PALETTE.muted, 'center');
    const champs = [...CHAMPIONS, COLETTE, HEADMAID];
    for (let i = 0; i < champs.length; i += 1) {
      const col = i % 5;
      const row = Math.floor(i / 5);
      const x = 30 + col * 186;
      const y = 106 + row * 212;
      const champ = champs[i];
      const unlocked = state.gallery[i];
      const affinity = state.meta.affinity[champ.id] || 0;
      context.save();
      context.imageSmoothingEnabled = false;
      if (unlocked) {
        context.drawImage(getPoster(champ), x, y, 120, 164);
      } else {
        // A locked poster shows as a silhouette: the portrait dimmed to a
        // ghost over the dark card, her epithet and weapon still readable —
        // a hook, not a blank. (The poster's own name and lore text stay
        // hidden, so they never double the labels below.)
        rect(x, y, 120, 164, '#1c0f22');
        context.save();
        context.globalAlpha = 0.22;
        context.drawImage(getPortrait(champ), x, y, 120, 164);
        context.restore();
        context.strokeStyle = '#4a3550';
        context.lineWidth = 2;
        context.strokeRect(x + 1, y + 1, 118, 162);
        text('LOCKED', x + 60, y + 88, 13, PALETTE.goldHi, 'center', true);
        text(champ.epithet, x + 60, y + 112, 11, PALETTE.muted, 'center');
        text(`${champ.race} · ${champ.weapon}`, x + 60, y + 130, 10, PALETTE.muted, 'center');
        const hint = champ.id === 'colette' ? 'Spend 300 Valor at her shop' : champ.id === 'maid' ? 'Clear the tower and beat Colette' : 'Defeat her in the tower';
        context.font = font(10, false, false);
        const hintLines = wrapLines(context, hint, 108);
        // Below the race line, clear of the portrait's face: LOCKED, epithet,
        // race, then the hint — one clean stack.
        let hy = y + 148;
        for (const hline of hintLines.slice(0, 2)) {
          text(hline, x + 60, hy, 10, PALETTE.muted, 'center');
          hy += 12;
        }
      }
      context.restore();
      if (unlocked && champ.id !== 'colette') {
        drawAffinityMarks(x + 8, y + 178, affinity);
      } else if (unlocked) {
        text('HIDDEN DUEL WON', x + 60, y + 180, 11, PALETTE.goldHi, 'center', true);
      }
    }
    text('SPACE / click — back', FIELD.width / 2, 530, 15, PALETTE.muted, 'center');
  }

  /** The lore codex: the Revelation and the Queen's design, unlocked by play. */
  function drawCodex(entries) {
    text('What the arena is really for — unlocked as Ren learns it.', FIELD.width / 2, 88, 14, PALETTE.muted, 'center');
    let y = 118;
    for (const entry of entries) {
      text(entry.title, 60, y, 18, entry.unlocked ? PALETTE.goldHi : '#6b5a70', 'left', true, true);
      context.font = font(14, false, false);
      const body = entry.unlocked ? entry.text : (entry.hint || '???');
      const lines = wrapLines(context, body, FIELD.width - 120);
      let ly = y + 22;
      for (const wrapped of lines.slice(0, 2)) {
        text(wrapped, 60, ly, 14, entry.unlocked ? IVORY : PALETTE.muted, 'left');
        ly += 20;
      }
      context.strokeStyle = 'rgba(201,162,39,0.25)';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(60, ly + 4);
      context.lineTo(FIELD.width - 60, ly + 4);
      context.stroke();
      y = ly + 18;
    }
    text('SPACE / click — back', FIELD.width / 2, 530, 15, PALETTE.muted, 'center');
  }

  /** The endings page: which of the three endings Ren has seen, and how to reach the rest. */
  function drawEndingsPage(state) {
    text('Three endings wait at the top of the tower. The roguelite loop continues after each.', FIELD.width / 2, 88, 14, PALETTE.muted, 'center');
    const order = ['normal', 'romance', 'hidden'];
    const seen = state.meta.endingsSeen || {};
    let y = 116;
    for (const id of order) {
      const def = ENDINGS[id];
      const isSeen = !!seen[id];
      panel(60, y, FIELD.width - 120, 104);
      text(def.name, 84, y + 32, 20, isSeen ? PALETTE.goldHi : IVORY, 'left', true, true);
      text(isSeen ? 'SEEN' : 'NOT YET SEEN', FIELD.width - 84, y + 32, 14, isSeen ? PALETTE.goldHi : '#6b5a70', 'right', true);
      context.font = font(14, false, false);
      const body = isSeen ? def.lines[0] : def.hint;
      const lines = wrapLines(context, body, FIELD.width - 168);
      let ly = y + 58;
      for (const wrapped of lines.slice(0, 2)) {
        text(wrapped, 84, ly, 14, isSeen ? IVORY : PALETTE.muted, 'left');
        ly += 20;
      }
      y += 122;
    }
    text('SPACE / click — back', FIELD.width / 2, 530, 15, PALETTE.muted, 'center');
  }

  function drawIntro(view) {
    const index = view.introIndex || 0;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    drawEmbers(view.time, 10);
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(PLAYER_CHAMP), 60, 90, 200, 250);
    context.drawImage(getPortrait(CHAMPIONS[7]), 700, 90, 200, 250);
    context.restore();
    giltFrame(60, 90, 200, 250);
    giltFrame(700, 90, 200, 250);
    goldText('THE GOLDEN INVITATION', FIELD.width / 2, 70, 28, 'center', 2);
    const line = INTRO_LINES[Math.min(index, INTRO_LINES.length - 1)];
    context.font = font(18, false, false);
    const lines = wrapLines(context, line, FIELD.width - 160);
    // A dark panel behind the lines, so the stage ring never strikes through them.
    const introH = 24 + lines.length * 27;
    rect(80, 384, FIELD.width - 160, introH, 'rgba(13,7,16,0.82)');
    context.strokeStyle = GOLD;
    context.lineWidth = 2;
    context.strokeRect(81, 385, FIELD.width - 162, introH - 2);
    let y = 400;
    for (const wrapped of lines) {
      text(wrapped, FIELD.width / 2, y, 18, IVORY, 'center');
      y += 27;
    }
    text(`${index + 1} / ${INTRO_LINES.length} — click / SPACE to continue`, FIELD.width / 2, 500, 14, PALETTE.muted, 'center');
    text('P — skip the whole intro', FIELD.width / 2, 524, 13, PALETTE.goldHi, 'center', true);
  }

  function drawDialogue(view) {
    const { champ, text: lineText } = view.dialogue;
    const battle = view.state.battle;
    const expr = battle ? expressionFor(battle) : 'confident';
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(champ, expr), 60, 60, 240, 320);
    context.restore();
    giltFrame(60, 60, 240, 320);
    text(`${champ.name} — ${champ.title}`, 340, 110, 22, champ.signature || PALETTE.goldHi, 'left', true, true);
    text(champ.epithet, 340, 140, 15, PALETTE.muted, 'left');
    text(`${champ.race}  ·  ${champ.weapon} — ${champ.trait}`, 340, 172, 15, IVORY, 'left');
    text(champ.traitDesc, 340, 196, 13, PALETTE.muted, 'left');
    text(`Hidden weapon: ${champ.trick} — ${champ.trickDesc}`, 340, 222, 13, PALETTE.muted, 'left');
    text(`HP ${champ.hp}   ·   Special: ${champ.specialName}`, 340, 252, 15, IVORY, 'left');
    const desc = champ.id === 'mistress'
      ? 'The elegant proprietor of the arena. Something about her smile does not add up.'
      : champ.lore;
    context.font = font(15, false, false);
    const lines = wrapLines(context, desc, 560);
    let y = 286;
    for (const wrapped of lines) {
      text(wrapped, 340, y, 15, PALETTE.muted, 'left');
      y += 23;
    }
    drawDialogueBox(champ.name, lineText);
  }

  /** The VS splash: symmetrical two-portrait composition, a centred VS seal, and a
   *  fixed info card — with an intel line when Ren holds intel on her. */
  function drawVS(view) {
    const champ = view.vsChamp;
    const state = view.state;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    // Radial burst behind the centre seal.
    context.save();
    context.translate(FIELD.width / 2, 210);
    for (let i = 0; i < 24; i += 1) {
      context.rotate(Math.PI / 12);
      context.fillStyle = i % 2 === 0 ? 'rgba(201,162,39,0.10)' : 'rgba(201,162,39,0.04)';
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(340, -14);
      context.lineTo(340, 14);
      context.closePath();
      context.fill();
    }
    context.restore();
    // Two portraits, symmetrical about the centre.
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(PLAYER_CHAMP), 120, 84, 200, 250);
    context.drawImage(getPortrait(champ), 640, 84, 200, 250);
    context.restore();
    giltFrame(120, 84, 200, 250);
    giltFrame(640, 84, 200, 250);
    text('REN', 220, 356, 18, IVORY, 'center', true, true);
    text(champ.name.toUpperCase(), 740, 356, 18, champ.signature || PALETTE.goldHi, 'center', true, true);
    text('the Lone Challenger', 220, 380, 13, PALETTE.muted, 'center');
    text(champ.title, 740, 380, 13, PALETTE.muted, 'center');
    // The VS seal, dead centre.
    context.save();
    context.translate(FIELD.width / 2, 210);
    context.fillStyle = '#241428';
    context.beginPath();
    context.arc(0, 0, 46, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = GOLD;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(0, 0, 46, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = 'rgba(201,162,39,0.5)';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(0, 0, 38, 0, Math.PI * 2);
    context.stroke();
    context.restore();
    goldText('VS', FIELD.width / 2, 224, 34, 'center', 2);
    // Fixed info card, centred below the portraits — sized to its lines, so a
    // long finisher name or an affinity line never clips or collides.
    const affinity = state.meta.affinity[champ.id] || 0;
    const intelHeld = state.meta.intel.includes(champ.id);
    const finisherName = FINISHERS[champ.id] ? FINISHERS[champ.id].name : 'her finisher';
    const line3Full = intelHeld
      ? `Intel held — her finisher “${finisherName}” is exposed.`
      : `Hidden weapon: ${champ.trick}  ·  Special: ${champ.specialName}`;
    context.font = font(13, false, false);
    // A long finisher name falls back to the short intel line, so the card
    // never grows into the "begin the duel" line below it.
    const line3 = intelHeld && wrapLines(context, line3Full, 376).length > 1
      ? 'Intel held — her finisher is exposed.'
      : line3Full;
    const line3Parts = wrapLines(context, line3, 376).slice(0, 2);
    const cardH = 70 + line3Parts.length * 16 + (affinity > 0 ? 22 : 0);
    panel(280, 404, 400, cardH);
    text(`${champ.race}  ·  ${champ.weapon} — ${champ.trait}`, FIELD.width / 2, 430, 15, IVORY, 'center', true);
    text(champ.traitDesc, FIELD.width / 2, 452, 13, PALETTE.muted, 'center');
    let ly = 474;
    for (const part of line3Parts) {
      text(part, FIELD.width / 2, ly, 13, intelHeld ? PALETTE.goldHi : PALETTE.muted, 'center', intelHeld);
      ly += 16;
    }
    if (affinity > 0) {
      text(`Affinity ${affinity} — she trusts you. Sparring raised it.`, FIELD.width / 2, ly + 6, 13, PALETTE.goldHi, 'center', true);
    }
    text('SPACE / click — begin the duel', FIELD.width / 2, 520, 15, IVORY, 'center');
  }

  function drawBattle(view) {
    const state = view.state;
    const battle = state.battle;
    const time = view.time;
    context.save();
    if (battle.shake > 0) {
      const mag = battle.shake * 18;
      context.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }
    // Camera push on a special-move cut-in: a subtle 3.5% zoom into the stage.
    if (battle && battle.cutin && battle.phase === 'cutin') {
      const z = 1.035;
      context.translate(FIELD.width / 2, 270);
      context.scale(z, z);
      context.translate(-FIELD.width / 2, -270);
    }
    drawArenaBackdrop(time, battle.phase2, true);
    drawHud(state, SCREEN_PLAY);
    if (!battle) {
      context.restore();
      return;
    }
    const champ = battle.champ;
    const queen = battle.phase2;
    const stage = LAYOUT.stage;
    // Stage zone: fixed ground line, sprites standing on it, never touching the HUD.
    text(`TURN ${battle.turn + 1}`, FIELD.width - 20, stage.y + 14, 13, PALETTE.muted, 'right', true);
    const bobP = Math.sin(time * 3) * 3;
    const bobE = Math.sin(time * 3 + 1.4) * 3;
    const swayP = Math.sin(time * 1.1) * 2;
    const swayE = Math.sin(time * 1.1 + 2.2) * 2;
    const lunging = battle.phase === 'resolve' || battle.phase === 'cutin';
    const playerLunge = lunging && (battle.playerMove === 'strike' || battle.playerMove === 'special') ? 26 : 0;
    const enemyLunge = lunging && (battle.enemyMove === 'strike' || battle.enemyMove === 'special') ? -26 : 0;
    const playerFlash = battle.phase === 'resolve' && battle.outcome !== 'win' && battle.outcome !== 'counter' ? battle.anim * 2 : 0;
    const enemyFlash = battle.phase === 'resolve' && (battle.outcome === 'win' || battle.outcome === 'counter' || battle.outcome === 'trade' || battle.outcome === 'clash') ? battle.anim * 2 : 0;
    // Soft contact shadows ground each duelist on the stage disc, with a warm
    // spotlight pool under their feet. Sprite centres: Ren 295, enemy 685.
    context.fillStyle = 'rgba(0,0,0,0.45)';
    for (const px of [295, 685]) {
      context.beginPath();
      context.ellipse(px, 382, 72, 8, 0, 0, Math.PI * 2);
      context.fill();
    }
    for (const px of [295, 685]) {
      const pool = context.createRadialGradient(px, 382, 4, px, 382, 110);
      pool.addColorStop(0, 'rgba(216,181,106,0.20)');
      pool.addColorStop(1, 'rgba(216,181,106,0)');
      context.fillStyle = pool;
      context.beginPath();
      context.ellipse(px, 382, 110, 16, 0, 0, Math.PI * 2);
      context.fill();
    }
    drawFighterSprite(PLAYER_CHAMP, 210 + swayP, 125, 170, 255, false, bobP, playerLunge, playerFlash, battle.playerKneel, false);
    drawFighterSprite(champ, 600 + swayE, 125, 170, 255, true, bobE, enemyLunge, enemyFlash, battle.enemyKneel, queen);
    // BREAK shatter flash: a warm wash over the stage zone plus shards
    // radiating from the kneeling duelist, fading with the flash timer.
    if (battle.breakFlash > 0) {
      const bf = battle.breakFlash;
      context.save();
      context.globalAlpha = Math.min(0.3, bf * 0.45);
      rect(0, stage.y, FIELD.width, stage.h, '#e8c94c');
      context.globalAlpha = Math.min(1, bf * 1.6);
      context.strokeStyle = '#f0e6cf';
      context.lineWidth = 2;
      const cx = battle.enemyKneel ? 685 : 295;
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + bf;
        const len = 26 + 44 * bf;
        context.beginPath();
        context.moveTo(cx + Math.cos(a) * 30, 300 + Math.sin(a) * 30);
        context.lineTo(cx + Math.cos(a) * (30 + len), 300 + Math.sin(a) * (30 + len));
        context.stroke();
      }
      context.restore();
    }
    // Damage numbers with a pop: they scale in fast, then rise with an
    // ease-out and fade. A new float spawns a burst of impact particles.
    const dt = Math.max(0, Math.min(0.05, time - lastTime));
    lastTime = time;
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.t += dt;
      if (p.t >= p.life) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt;
      context.globalAlpha = 1 - p.t / p.life;
      context.fillStyle = p.color;
      context.fillRect(p.x, p.y, p.size, p.size);
    }
    context.globalAlpha = 1;
    for (const f of battle.floats) {
      if (f !== lastFloatObj) {
        lastFloatObj = f;
        spawnBurst(f);
      }
      const fp = f.t / f.life;
      const alpha = 1 - fp;
      const pop = fp < 0.2 ? 1 + 0.55 * (1 - fp / 0.2) : 1;
      const ease = 1 - (1 - fp) * (1 - fp);
      const size = Math.round((f.text.includes('CRIT') ? 27 : 22) * pop);
      context.globalAlpha = alpha;
      text(f.text, f.x, f.y - ease * 52, size, f.color, 'center', true, true);
      context.globalAlpha = 1;
    }
    // Finisher telegraph: a warning strip at the top of the stage zone. The
    // thicker crimson border and the warning diamonds at each end mark it as
    // the live alert, distinct from its echo in the log below. It pulses, so
    // the eye is pulled to it even in a still screenshot.
    if (battle.finisherArmed && battle.finisherLine) {
      context.save();
      context.globalAlpha = 0.72 + 0.28 * Math.sin(time * 6);
      rect(FIELD.width / 2 - 280, stage.y + 4, 560, 24, 'rgba(42,18,32,0.92)');
      context.strokeStyle = '#b04038';
      context.lineWidth = 2;
      context.strokeRect(FIELD.width / 2 - 279, stage.y + 5, 558, 22);
      context.fillStyle = '#b04038';
      for (const dx of [FIELD.width / 2 - 268, FIELD.width / 2 + 268]) {
        context.save();
        context.translate(dx, stage.y + 16);
        context.rotate(Math.PI / 4);
        context.fillRect(-5, -5, 10, 10);
        context.restore();
      }
      text(battle.finisherLine, FIELD.width / 2, stage.y + 21, 14, '#e8a34c', 'center', true);
      context.restore();
    }
    // Mid-fight and BREAK lines, at fixed rows in the stage zone. The shaken line
    // hides while its close-up beat plays, then shows in the log row after.
    if (battle.midLine && !(battle.cutin && battle.cutin.waver) && (battle.phase === 'resolve' || battle.phase === 'cutin')) {
      text(`“${battle.midLine}”`, FIELD.width / 2, stage.y + 34, 15, PALETTE.goldHi, 'center');
    }
    if (battle.breakLine && (battle.phase === 'resolve' || battle.phase === 'choose')) {
      text(battle.breakLine, FIELD.width / 2, stage.y + 56, 15, '#c98f4e', 'center', true);
    }
    // The bottom deck: a 3-line log with fading history, then the even command grid.
    // The finisher line's echo in the log is drawn muted crimson, so it reads as
    // history rather than a stutter of the live banner above.
    const logLines = battle.log.slice(-3);
    const alphas = [0.45, 0.7, 1];
    for (let i = 0; i < logLines.length; i += 1) {
      context.globalAlpha = alphas[logLines.length - 3 + i] || 1;
      context.font = font(14, false, false);
      const lines = wrapLines(context, logLines[i], FIELD.width - 48);
      const isFinisherEcho = battle.finisherLine && logLines[i] === battle.finisherLine;
      text(lines[0], 24, LAYOUT.log.y + i * LAYOUT.log.lineHeight, 14, isFinisherEcho ? '#8e4a42' : IVORY, 'left');
      context.globalAlpha = 1;
    }
    const rects = commandRects();
    const cmds = availableCommands(battle);
    const pointer = view.pointer || { x: -1, y: -1 };
    for (let i = 0; i < rects.length; i += 1) {
      const r = rects[i];
      const cmd = cmds[i];
      const hovered = pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h;
      const active = battle.phase === 'choose' && !battle.itemMenu;
      const bg = !active || cmd.disabled ? '#2a1a30' : hovered ? '#3d2346' : PALETTE.panel;
      rect(r.x, r.y, r.w, r.h, bg);
      context.strokeStyle = cmd.disabled ? '#4a3550' : GOLD;
      context.lineWidth = 2;
      context.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      text(`${cmd.key}  ${cmd.name}`, r.x + r.w / 2, r.y + 26, 17, cmd.disabled ? '#6b5a70' : IVORY, 'center', true, true);
      const sub = cmd.id === 'special'
        ? `${battle.decree && battle.decree.id === 'halfcost' ? SP_COST.specialHalf : SP_COST.special} SP`
        : cmd.hint;
      // The hint wraps to two short lines inside the button instead of
      // running off its edges.
      context.font = font(9, false, false);
      const subLines = wrapLines(context, sub, r.w - 16);
      const subStartY = r.y + (subLines.length > 1 ? 41 : 47);
      for (let j = 0; j < Math.min(2, subLines.length); j += 1) {
        text(subLines[j], r.x + r.w / 2, subStartY + j * 11, 9, PALETTE.muted, 'center');
      }
    }
    // Item menu: a centred modal over the field (the duel waits while it is open).
    if (battle.itemMenu) {
      const items = availableItems(state);
      const rows = Math.ceil(items.length / 2);
      const panelH = 42 + rows * 52 + 36;
      rect(0, 0, FIELD.width, FIELD.height, 'rgba(13,7,16,0.82)');
      panel(FIELD.width / 2 - 300, 90, 600, panelH);
      text('ITEMS — no rules in this arena', FIELD.width / 2, 118, 17, PALETTE.goldHi, 'center', true, true);
      const irects = itemRects(items.length);
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const r = irects[i];
        const hovered = pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h;
        rect(r.x, r.y, r.w, r.h, item.disabled ? '#2a1a30' : hovered ? '#3d2346' : PALETTE.panel);
        context.strokeStyle = item.disabled ? '#4a3550' : GOLD;
        context.lineWidth = 2;
        context.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
        const label = item.kind === 'pouch'
          ? `${item.name}  (${item.chargesLeft} left)`
          : item.name;
        text(label, r.x + 12, r.y + 19, 14, item.disabled ? '#6b5a70' : IVORY, 'left', true);
        text(item.disabled && item.reason ? item.reason : item.desc, r.x + 12, r.y + 36, 11, PALETTE.muted, 'left');
      }
      text('Click an item, or press 5 / ESC to close', FIELD.width / 2, 90 + panelH - 12, 13, PALETTE.muted, 'center');
    }
    // Timing bar and Counter QTE: centred modals inside the stage zone, dimming it.
    if (battle.phase === 'timing' || (battle.phase === 'qte' && battle.qte)) {
      rect(0, stage.y, FIELD.width, stage.h, 'rgba(13,7,16,0.55)');
    }
    if (battle.phase === 'timing') {
      const barX = 230;
      const barW = 500;
      const barY = 236;
      const good = (battle.blind > 0 ? 0.09 : 0.18) + battle.timingBonus;
      const perfect = (battle.blind > 0 ? 0.035 : 0.07) + battle.timingBonus;
      panel(barX - 20, barY - 44, barW + 40, 76);
      text('TIME IT!  Press SPACE in the gold zone!', FIELD.width / 2, barY - 22, 16, PALETTE.goldHi, 'center', true, true);
      rect(barX, barY, barW, 16, '#1c0f22');
      rect(barX + barW * (0.5 - good), barY, barW * good * 2, 16, PALETTE.timingGood);
      rect(barX + barW * (0.5 - perfect), barY, barW * perfect * 2, 16, PALETTE.timingPerfect);
      const mx = barX + battle.timing.pos * barW;
      rect(mx - 3, barY - 6, 6, 28, '#f0e6cf');
    }
    // Counter QTE: a gold-zone timing window against her Special, trick or finisher.
    if (battle.phase === 'qte' && battle.qte) {
      const q = battle.qte;
      const barX = 230;
      const barW = 500;
      const barY = 252;
      const isFinisher = q.kind === 'finisher';
      panel(barX - 20, barY - 70, barW + 40, 110);
      if (isFinisher) {
        context.strokeStyle = '#b04038';
        context.lineWidth = 2 + 1.5 * (0.5 + 0.5 * Math.sin(time * 8));
        context.strokeRect(barX - 19, barY - 69, barW + 38, 108);
      }
      text(isFinisher ? `COUNTER THE FINISHER!` : `COUNTER!  ${q.name}`, FIELD.width / 2, barY - 48, 18, isFinisher ? '#e8a34c' : PALETTE.goldHi, 'center', true, true);
      text(isFinisher ? q.name : q.sub, FIELD.width / 2, barY - 24, 13, PALETTE.muted, 'center');
      rect(barX, barY, barW, 16, '#1c0f22');
      rect(barX + barW * (0.5 - q.zone), barY, barW * q.zone * 2, 16, PALETTE.timingPerfect);
      const mx = barX + q.pos * barW;
      rect(mx - 3, barY - 6, 6, 28, '#f0e6cf');
      text('SPACE in the gold zone to counter — or press 5 for the Sleeve Needle', FIELD.width / 2, barY + 34, 12, PALETTE.muted, 'center');
    }
    // Special-move / trick / finisher cut-in: a centred modal in the stage zone.
    // It plays only in the cut-in phase: during a Counter QTE the QTE panel itself
    // carries the move's name, and the two modals must never stack.
    if (battle.cutin && battle.phase === 'cutin') {
      const c = battle.cutin;
      const slide = Math.min(1, c.t * 4);
      const panelY = 176;
      const panelX = 180 + (1 - slide) * -40;
      context.save();
      context.translate(panelX - 180, 0);
      rect(180, panelY, 600, 84, c.player ? '#12324a' : '#2a1220');
      rect(180, panelY, 600, 3, GOLD);
      rect(180, panelY + 81, 600, 3, GOLD);
      context.imageSmoothingEnabled = false;
      const portraitChamp = c.player ? PLAYER_CHAMP : champ;
      const portraitQueen = !c.player && queen;
      context.drawImage(getPortrait(portraitChamp, c.expression || 'confident', portraitQueen), 196, panelY - 24, 84, 112);
      giltFrame(196, panelY - 24, 84, 112);
      text(c.name, 300, panelY + 38, 26, IVORY, 'left', true, true);
      context.font = font(14, false, false);
      const subLines = wrapLines(context, c.sub, 560);
      let subY = panelY + 60;
      for (const subLine of subLines.slice(0, 2)) {
        text(subLine, 300, subY, 14, PALETTE.muted, 'left');
        subY += 20;
      }
      context.restore();
    }
    context.restore();
  }

  function drawPaused() {
    rect(0, 0, FIELD.width, FIELD.height, 'rgba(13,7,16,0.78)');
    rect(280, 210, 400, 110, 'rgba(13,7,16,0.92)');
    context.strokeStyle = GOLD;
    context.lineWidth = 2;
    context.strokeRect(281, 211, 398, 108);
    text('PAUSED', FIELD.width / 2, 258, 44, IVORY, 'center', true, true);
    text('P / ESC — resume', FIELD.width / 2, 298, 18, PALETTE.muted, 'center');
  }

  /** The Salon hub: Ren's meta on the left, the choices on the right. */
  function salonButtonIds(state) {
    const ids = ['climb', 'spar', 'growth', 'shop', 'gallery'];
    if (state && maidAudienceAvailable(state.meta)) ids.push('audience');
    return ids;
  }

  function salonRects(state) {
    const ids = salonButtonIds(state);
    return ids.map((id, i) => ({ id, x: 440, y: 104 + i * 60, w: 480, h: 52 }));
  }

  function drawSalon(view) {
    const state = view.state;
    const meta = state.meta;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    drawScreenHeader('THE SALON', state);
    // The loop, legible at a glance: climb, settle, grow — then the hidden duels.
    // A dark pill sits behind it, so the backdrop's chandeliers never strike
    // through the text.
    rect(FIELD.width / 2 - 355, 74, 710, 22, 'rgba(13,7,16,0.88)');
    context.strokeStyle = 'rgba(201,162,39,0.35)';
    context.lineWidth = 1;
    context.strokeRect(FIELD.width / 2 - 354, 75, 708, 20);
    text('THE LOOP — CLIMB 8 FLOORS  →  SETTLE VALOR  →  GROW · SPAR · SHOP  →  HIDDEN DUELS  →  3 ENDINGS', FIELD.width / 2, 88, 13, PALETTE.goldHi, 'center', true);
    // Left column: Ren, and what he has earned.
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(PLAYER_CHAMP), 60, 96, 160, 200);
    context.restore();
    giltFrame(60, 96, 160, 200);
    text('REN', 140, 312, 16, IVORY, 'center', true, true);
    text('the Lone Challenger', 140, 334, 13, PALETTE.muted, 'center');
    panel(40, 352, 360, 148);
    const up = meta.upgrades;
    const ups = ['power', 'guard', 'vitality', 'spirit', 'technique']
      .map((id) => `${UPGRADES.find((u) => u.id === id).name} ${'I'.repeat(up[id]) || '—'}`)
      .join('  ·  ');
    text(`Highest floor: ${meta.highestFloor}   ·   Runs: ${meta.runs}`, 60, 384, 15, IVORY, 'left', true);
    context.font = font(13, false, false);
    const upLines = wrapLines(context, ups, 320);
    let uy = 408;
    for (const wrapped of upLines) {
      text(wrapped, 60, uy, 13, PALETTE.muted, 'left');
      uy += 20;
    }
    text(`Skills: ${meta.skills.length ? meta.skills.map((s) => SKILLS.find((k) => k.id === s)?.name || s).join(', ') : 'none yet'}`, 60, uy + 4, 13, PALETTE.muted, 'left');
    text(`Charms: ${meta.equipment.length ? meta.equipment.map((e) => SHOP_ITEMS.find((k) => k.id === e)?.name || e).join(', ') : 'none yet'}`, 60, uy + 24, 13, PALETTE.muted, 'left');
    if (meta.coletteUnlocked && !meta.coletteBeaten) {
      text('Colette will duel you. Ask at her counter.', 60, uy + 44, 13, PALETTE.goldHi, 'left', true);
    }
    // Right column: the choices.
    const pointer = view.pointer || { x: -1, y: -1 };
    const defeated = CHAMPIONS.filter((c, i) => state.gallery[i]).length
      + (state.meta.coletteBeaten ? 1 : 0) + (state.meta.maidBeaten ? 1 : 0);
    const buttons = [
      { id: 'climb', label: 'Climb the Tower', detail: 'A fresh run, floor 1', enabled: true },
      { id: 'spar', label: 'Sparring', detail: `${defeated} sparring partner${defeated === 1 ? '' : 's'} unlocked`, enabled: defeated > 0 },
      { id: 'growth', label: 'Growth', detail: 'Attributes & skills', enabled: true },
      { id: 'shop', label: "Colette's Shop", detail: meta.coletteUnlocked ? 'Challenge ready!' : `Spent ${meta.shopSpent} / 300`, enabled: true },
      { id: 'gallery', label: 'Gallery', detail: `${state.gallery.filter(Boolean).length} / 10 posters`, enabled: true },
    ];
    if (maidAudienceAvailable(meta)) {
      buttons.push({ id: 'audience', label: 'Request an Audience', detail: "The head maid awaits", enabled: true });
    }
    const rects = salonRects(state);
    for (let i = 0; i < rects.length; i += 1) {
      const r = rects[i];
      const hovered = pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h;
      drawMenuButton(r, `${i + 1}  ${buttons[i].label}`, buttons[i].detail, buttons[i].enabled, hovered);
    }
    text('1–5 — choose      SPACE — climb the tower', FIELD.width / 2, 500, 15, PALETTE.muted, 'center');
    text('Ren climbs for his little sister — her cure costs 10,000 gold crowns.', FIELD.width / 2, 522, 13, PALETTE.muted, 'center');
  }

  function settlementRects() {
    return [{ id: 'continue', x: 520, y: 380, w: 400, h: 56 }];
  }

  function drawSettlement(view) {
    const state = view.state;
    const settlement = view.settlement || state.settlement;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    drawScreenHeader('THE RUN SETTLES', state);
    if (!settlement) {
      text('No run has settled yet.', FIELD.width / 2, 200, 18, PALETTE.muted, 'center');
      drawBackHint();
      return;
    }
    text(settlement.clear ? 'The tower is yours. The Wish is won.' : 'The tower keeps its queens — this time.', 40, 96, 16, PALETTE.muted, 'left');
    if (!settlement.clear) {
      text('For her. Again.', 40, 120, 16, PALETTE.goldHi, 'left', true, true);
    }
    // Left column: the itemised earnings.
    let y = settlement.clear ? 130 : 148;
    for (const line of settlement.lines) {
      text(line.label, 60, y, 16, IVORY, 'left');
      text(`+${line.amount}`, 460, y, 16, PALETTE.goldHi, 'right', true);
      context.strokeStyle = 'rgba(201,162,39,0.25)';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(60, y + 8);
      context.lineTo(460, y + 8);
      context.stroke();
      y += 30;
    }
    // Right column: the total, and the way on.
    panel(520, 110, 400, 240);
    text('VALOR EARNED', 720, 150, 16, PALETTE.muted, 'center', true, true);
    goldText(`+${settlement.total}`, 720, 210, 54, 'center', 2);
    text(`Banked Valor: ${state.meta.valor}`, 720, 252, 17, IVORY, 'center', true);
    text(`Highest floor: ${state.meta.highestFloor}`, 720, 282, 15, PALETTE.muted, 'center');
    text(`Floors cleared this run: ${settlement.floors}`, 720, 306, 15, PALETTE.muted, 'center');
    const pointer = view.pointer || { x: -1, y: -1 };
    const r = settlementRects()[0];
    const hovered = pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h;
    drawMenuButton(r, 'Continue to the Salon', 'Spend it, then climb again', true, hovered);
    drawBackHint('SPACE / click — continue to the Salon');
  }

  function growthRects() {
    const out = [];
    for (let i = 0; i < UPGRADES.length; i += 1) {
      out.push({ id: `up:${UPGRADES[i].id}`, x: 40, y: 96 + i * 72, w: 430, h: 64 });
    }
    for (let i = 0; i < SKILLS.length; i += 1) {
      out.push({ id: `skill:${SKILLS[i].id}`, x: 500, y: 96 + i * 52, w: 420, h: 44 });
    }
    out.push({ id: 'back', x: 40, y: 470, w: 200, h: 44 });
    return out;
  }

  function drawGrowth(view) {
    const state = view.state;
    const meta = state.meta;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    drawScreenHeader('GROWTH — THE SALON', state);
    const pointer = view.pointer || { x: -1, y: -1 };
    // Left column: permanent attributes, two-column rows with level pips.
    text('ATTRIBUTES', 40, 90, 15, PALETTE.goldHi, 'left', true, true);
    for (let i = 0; i < UPGRADES.length; i += 1) {
      const u = UPGRADES[i];
      const level = meta.upgrades[u.id] || 0;
      const maxed = level >= u.cap;
      const cost = maxed ? 0 : u.baseCost + u.costStep * level;
      const r = { x: 40, y: 96 + i * 72, w: 430, h: 64 };
      const hovered = pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h;
      const enabled = !maxed && meta.valor >= cost;
      rect(r.x, r.y, r.w, r.h, enabled ? (hovered ? '#3d2346' : PALETTE.panel) : '#241428');
      context.strokeStyle = enabled ? GOLD : '#4a3550';
      context.lineWidth = 2;
      context.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      text(u.name, r.x + 14, r.y + 26, 17, enabled ? IVORY : '#6b5a70', 'left', true, true);
      for (let p = 0; p < u.cap; p += 1) {
        context.fillStyle = p < level ? '#d8b56a' : '#4a3550';
        context.beginPath();
        context.arc(r.x + 130 + p * 16, r.y + 21, 5, 0, Math.PI * 2);
        context.fill();
      }
      text(u.desc, r.x + 14, r.y + 50, 12, PALETTE.muted, 'left');
      text(maxed ? 'MAX' : `${cost} V`, r.x + r.w - 14, r.y + 26, 15, maxed ? PALETTE.muted : (meta.valor >= cost ? PALETTE.goldHi : '#b04038'), 'right', true);
    }
    // Right column: the skill tree.
    text('SKILLS', 500, 90, 15, PALETTE.goldHi, 'left', true, true);
    for (let i = 0; i < SKILLS.length; i += 1) {
      const s = SKILLS[i];
      const owned = meta.skills.includes(s.id);
      const buyable = s.cost > 0 && !owned;
      const enabled = buyable && meta.valor >= s.cost;
      const r = { x: 500, y: 96 + i * 52, w: 420, h: 44 };
      const hovered = pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h;
      rect(r.x, r.y, r.w, r.h, enabled ? (hovered ? '#3d2346' : PALETTE.panel) : '#241428');
      context.strokeStyle = owned ? '#d8b56a' : enabled ? GOLD : '#4a3550';
      context.lineWidth = 2;
      context.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      text(s.name, r.x + 14, r.y + 19, 15, owned ? PALETTE.goldHi : enabled ? IVORY : '#6b5a70', 'left', true, true);
      text(s.desc, r.x + 14, r.y + 36, 11, PALETTE.muted, 'left');
      text(owned ? 'LEARNED' : s.cost === 0 ? 'EARN IT' : `${s.cost} V`, r.x + r.w - 14, r.y + 19, 13, owned ? PALETTE.goldHi : (enabled ? PALETTE.goldHi : '#b04038'), 'right', true);
    }
    if (view.growthMsg) text(view.growthMsg, FIELD.width / 2, 462, 15, PALETTE.goldHi, 'center', true);
    const back = { x: 40, y: 470, w: 200, h: 44 };
    const hovered = pointer.x >= back.x && pointer.x <= back.x + back.w && pointer.y >= back.y && pointer.y <= back.y + back.h;
    drawMenuButton(back, '← Back', '', true, hovered);
    drawBackHint('Click a row to buy — ESC / SPACE back to the Salon');
  }

  function shopRects(state) {
    const out = [];
    for (let i = 0; i < SHOP_ITEMS.length; i += 1) {
      out.push({ id: `shop:${SHOP_ITEMS[i].id}`, x: 440, y: 96 + i * 56, w: 480, h: 48 });
    }
    if (state.meta.coletteUnlocked && !state.meta.coletteBeaten) {
      out.push({ id: 'challenge', x: 40, y: 470, w: 360, h: 44 });
    }
    return out;
  }

  function drawShop(view) {
    const state = view.state;
    const meta = state.meta;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    drawScreenHeader("COLETTE'S SHOP", state);
    const pointer = view.pointer || { x: -1, y: -1 };
    // Left column: Colette, her ledger, and the road to her duel.
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(COLETTE), 60, 96, 200, 250);
    context.restore();
    giltFrame(60, 96, 200, 250);
    text('COLETTE', 160, 362, 16, PALETTE.goldHi, 'center', true, true);
    text("the Salon's Shopkeeper", 160, 384, 13, PALETTE.muted, 'center');
    panel(40, 400, 360, 60);
    if (meta.coletteBeaten) {
      text('The counter is yours, challenger.', 60, 426, 14, PALETTE.goldHi, 'left', true);
      text('Golden Tongue is already learned.', 60, 448, 13, PALETTE.muted, 'left');
    } else if (meta.coletteUnlocked) {
      text('You have spent enough at my counter.', 60, 426, 14, PALETTE.goldHi, 'left', true);
      text('Shall we settle it with a duel, darling?', 60, 448, 13, PALETTE.muted, 'left');
    } else {
      text(`Spent at my counter: ${meta.shopSpent} / 300 Valor.`, 60, 426, 14, IVORY, 'left', true);
      text('Spend a little more, and I may agree to a duel.', 60, 448, 13, PALETTE.muted, 'left');
    }
    if (meta.coletteUnlocked && !meta.coletteBeaten) {
      const r = { x: 40, y: 470, w: 360, h: 44 };
      const hovered = pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h;
      drawMenuButton(r, 'Challenge Colette', 'the hidden duel', true, hovered);
    }
    // Right column: the stock.
    text('STOCK', 440, 90, 15, PALETTE.goldHi, 'left', true, true);
    for (let i = 0; i < SHOP_ITEMS.length; i += 1) {
      const item = SHOP_ITEMS[i];
      const locked = meta.highestFloor < item.minFloor;
      const ownedCount = item.kind === 'consumable' ? (meta.shopOwned[item.id] || 0) : (meta.equipment.includes(item.id) ? 1 : 0);
      const maxed = item.kind === 'consumable' ? ownedCount >= item.cap : ownedCount > 0;
      const charmsFull = item.kind === 'charm' && meta.equipment.length >= 3 && !meta.equipment.includes(item.id);
      const price = Math.round(item.cost * (meta.skills.includes('goldenTongue') ? 0.75 : 1));
      const enabled = !locked && !maxed && !charmsFull && meta.valor >= price;
      const r = { x: 440, y: 96 + i * 56, w: 480, h: 48 };
      const hovered = pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h;
      rect(r.x, r.y, r.w, r.h, enabled ? (hovered ? '#3d2346' : PALETTE.panel) : '#241428');
      context.strokeStyle = enabled ? GOLD : '#4a3550';
      context.lineWidth = 2;
      context.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      text(item.name, r.x + 14, r.y + 20, 15, enabled ? IVORY : '#6b5a70', 'left', true, true);
      text(item.desc, r.x + 14, r.y + 38, 11, PALETTE.muted, 'left');
      const status = locked ? `Floor ${item.minFloor} to unlock` : maxed ? 'OWNED' : charmsFull ? 'No charm slot' : `${price} V${ownedCount ? ` · ×${ownedCount}` : ''}`;
      text(status, r.x + r.w - 14, r.y + 20, 13, locked || maxed ? PALETTE.muted : (enabled ? PALETTE.goldHi : '#b04038'), 'right', true);
    }
    if (view.shopMsg) text(view.shopMsg, FIELD.width / 2, 500, 15, PALETTE.goldHi, 'center', true);
    drawBackHint('Click a row to buy — ESC / SPACE back to the Salon');
  }

  function sparRects(state) {
    const roster = [...CHAMPIONS, HEADMAID, COLETTE];
    const out = [];
    for (let i = 0; i < roster.length; i += 1) {
      const col = i % 5;
      const row = Math.floor(i / 5);
      out.push({
        id: `spar:${roster[i].id}`,
        x: 30 + col * 184,
        y: 100 + row * 200,
        w: 170,
        h: 186,
        enabled: sparUnlocked(state, roster[i], i),
      });
    }
    return out;
  }

  /** Whether a sparring card is open: champions by their gallery poster, the
   *  head maid and Colette by having been beaten in their hidden duels. */
  function sparUnlocked(state, champ, i) {
    if (champ.id === 'maid') return state.meta.maidBeaten;
    if (champ.id === 'colette') return state.meta.coletteBeaten;
    return state.gallery[i];
  }

  function drawSpar(view) {
    const state = view.state;
    const roster = [...CHAMPIONS, HEADMAID, COLETTE];
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    drawScreenHeader('SPARRING — THE SALON', state);
    text('Defeated champions will spar with you. Win, break and crit to raise Affinity.', FIELD.width / 2, 88, 14, PALETTE.muted, 'center');
    const pointer = view.pointer || { x: -1, y: -1 };
    for (let i = 0; i < roster.length; i += 1) {
      const champ = roster[i];
      const col = i % 5;
      const row = Math.floor(i / 5);
      const x = 30 + col * 184;
      const y = 100 + row * 200;
      const unlocked = sparUnlocked(state, champ, i);
      const affinity = state.meta.affinity[champ.id] || 0;
      const hovered = pointer.x >= x && pointer.x <= x + 170 && pointer.y >= y && pointer.y <= y + 186;
      rect(x, y, 170, 186, unlocked ? (hovered ? '#3d2346' : PALETTE.panel) : '#241428');
      context.strokeStyle = unlocked ? GOLD : '#4a3550';
      context.lineWidth = 2;
      context.strokeRect(x + 1, y + 1, 168, 184);
      context.save();
      context.imageSmoothingEnabled = false;
      if (unlocked) {
        context.drawImage(getPortrait(champ), x + 35, y + 10, 100, 125);
      } else {
        rect(x + 35, y + 10, 100, 125, '#1c0f22');
        text('?', x + 85, y + 80, 40, '#4a3550', 'center', true, true);
        text('LOCKED', x + 85, y + 112, 11, PALETTE.muted, 'center', true);
      }
      context.restore();
      text(champ.name, x + 85, y + 152, 15, unlocked ? IVORY : '#6b5a70', 'center', true, true);
      if (unlocked) drawAffinityMarks(x + 28, y + 168, affinity);
      else if (champ.id === 'maid') text('Clear the tower & beat Colette', x + 85, y + 172, 10, PALETTE.muted, 'center');
      else if (champ.id === 'colette') text('Beat her at the counter', x + 85, y + 172, 11, PALETTE.muted, 'center');
      else text('Defeat her in the tower', x + 85, y + 172, 11, PALETTE.muted, 'center');
    }
    if (view.sparMsg) text(view.sparMsg, FIELD.width / 2, 500, 15, PALETTE.goldHi, 'center', true);
    drawBackHint('Click a champion to spar — ESC / SPACE back to the Salon');
  }

  function drawSubmission(view) {
    const battle = view.state.battle;
    const champ = battle.champ;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getFighter(champ, false, battle.phase2), 640, 180, 170, 255);
    context.drawImage(getFighter(PLAYER_CHAMP, true, false), 150, 265, 140, 210);
    context.restore();
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(champ, 'confident', battle.phase2), 60, 60, 160, 200);
    context.restore();
    giltFrame(60, 60, 160, 200);
    goldText('SUBMISSION', FIELD.width / 2, 60, 38, 'center', 3);
    text(`${champ.name} wins the duel.`, 340, 140, 21, IVORY, 'left', true, true);
    context.font = font(17, false, false);
    const lines = wrapLines(context, champ.submit, 540);
    let y = 190;
    for (const wrapped of lines) {
      text(wrapped, 340, y, 17, IVORY, 'left');
      y += 25;
    }
    text(battle.spar ? 'The spar is over. The Salon awaits.' : (battle.colette || battle.maid) ? 'The hidden duel is over. The Salon awaits.' : 'The run is over. Time to settle.', 340, y + 40, 17, PALETTE.goldHi, 'left', true);
    text('SPACE / click — continue', FIELD.width / 2, 470, 16, IVORY, 'center');
  }

  /** Arcade rank badge, drawn large on the results screen. */
  function drawRankBadge(rank, x, y) {
    const colors = { S: '#d8b56a', A: '#b04038', B: '#4fc3f7', C: '#b06fd8', D: '#b39db8' };
    context.save();
    context.translate(x, y);
    context.rotate(-0.12);
    context.fillStyle = colors[rank] || '#b39db8';
    context.beginPath();
    context.arc(0, 0, 44, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = GOLD;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(0, 0, 44, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = '#0d0710';
    context.font = font(52, true, true);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(rank, 0, 3);
    context.restore();
  }

  function drawResults(view) {
    const battle = view.state.battle;
    const champ = battle.champ;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getFighter(PLAYER_CHAMP, false, false), 70, 200, 130, 195);
    context.drawImage(getFighter(champ, true, battle.phase2), 730, 260, 130, 195);
    context.restore();
    goldText(battle.colette ? 'THE COUNTER YIELDS!' : battle.maid ? 'THE MAID YIELDS!' : 'FLOOR CLEAR!', FIELD.width / 2, 70, 38, 'center', 3);
    text(`${champ.name} yields — ${champ.win}`, FIELD.width / 2, 106, 16, IVORY, 'center');
    if (battle.rank) {
      drawRankBadge(battle.rank, 872, 150);
      text('RANK', 872, 210, 13, PALETTE.goldHi, 'center', true);
    }
    panel(230, 150, 500, 210);
    let y = 190;
    for (const line of battle.scoreLines) {
      text(line, 260, y, 17, IVORY, 'left');
      y += 30;
    }
    if (battle.scoreGain > 0) text(`Floor bonus: +${battle.scoreGain}`, 260, y + 6, 19, PALETTE.goldHi, 'left', true);
    text(`Total score: ${view.state.score}`, FIELD.width / 2, 400, 22, IVORY, 'center', true, true);
    text(battle.spar || battle.colette || battle.maid
      ? 'SPACE / click — back to the Salon'
      : 'SPACE / click — climb to the next floor', FIELD.width / 2, 470, 16, IVORY, 'center');
  }

  /**
   * An ending, shown as a queen's declaration: one large frontal portrait, her
   * epithet in large type, and one signature quote line — then the ending text.
   */
  function drawEnding(view) {
    const ending = view.ending || { id: 'normal', title: 'DAWN — THE NORMAL ENDING', quote: '', lines: [] };
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time, ending.id === 'hidden');
    drawEmbers(view.time, 16);
    const portraitChamp = ending.id === 'romance' && ending.partner ? ending.partner : CHAMPIONS[7];
    const queen = ending.id === 'hidden';
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(portraitChamp, ending.id === 'hidden' ? 'confident' : 'defeated', queen), FIELD.width / 2 - 80, 28, 160, 200);
    context.restore();
    giltFrame(FIELD.width / 2 - 80, 28, 160, 200, ending.id === 'hidden' ? '#b04038' : GOLD);
    goldText(ending.title, FIELD.width / 2, 262, 30, 'center', 2);
    if (ending.quote) text(`“${ending.quote}”`, FIELD.width / 2, 288, 15, PALETTE.goldHi, 'center');
    // A dark panel behind the ending text, tall enough for the longest ending
    // (the hidden one wraps to 8 lines at 15 px) with the recorded line clear
    // below the last line — nothing overlaps any more.
    rect(80, 300, FIELD.width - 160, 214, 'rgba(13,7,16,0.82)');
    context.strokeStyle = GOLD;
    context.lineWidth = 2;
    context.strokeRect(81, 301, FIELD.width - 162, 212);
    context.font = font(15, false, false);
    const lines = [];
    for (const line of ending.lines) lines.push(...wrapLines(context, line, FIELD.width - 200));
    let y = 322;
    for (const wrapped of lines.slice(0, 10)) {
      text(wrapped, FIELD.width / 2, y, 15, IVORY, 'center');
      y += 19;
    }
    text("ENDING RECORDED — see the gallery's endings page.", FIELD.width / 2, 502, 14, PALETTE.muted, 'center');
    text('SPACE / click — settle the run', FIELD.width / 2, 530, 15, IVORY, 'center');
  }

  function drawOver(view) {
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    goldText('GAME OVER', FIELD.width / 2, 200, 50, 'center', 4);
    text('The tower keeps its queens — this time.', FIELD.width / 2, 250, 17, PALETTE.muted, 'center');
    text(finalLabel(view.state.score), FIELD.width / 2, 310, 26, IVORY, 'center', true, true);
    text(bestLabel(view.best), FIELD.width / 2, 350, 19, PALETTE.goldHi, 'center', true);
    text(`You reached floor ${Math.min(view.state.rung + 1, CHAMPIONS.length)} of ${CHAMPIONS.length}.`, FIELD.width / 2, 388, 16, IVORY, 'center');
    text('SPACE / click — back to title', FIELD.width / 2, 450, 16, IVORY, 'center');
  }

  function draw(view) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    switch (view.screen) {
      case SCREEN_TITLE:
        drawTitle(view.state, view.best, view.time);
        break;
      case SCREEN_HOWTO:
        drawHowto();
        break;
      case SCREEN_GALLERY:
        drawGallery(view);
        break;
      case SCREEN_INTRO:
        drawIntro(view);
        break;
      case SCREEN_DIALOGUE:
        drawDialogue(view);
        break;
      case SCREEN_VS:
        drawVS(view);
        break;
      case SCREEN_PLAY:
        drawBattle(view);
        break;
      case SCREEN_PAUSED:
        drawBattle(view);
        drawPaused();
        break;
      case SCREEN_SUBMISSION:
        drawSubmission(view);
        break;
      case SCREEN_RESULTS:
        drawResults(view);
        break;
      case SCREEN_ENDING:
        drawEnding(view);
        break;
      case SCREEN_SALON:
        drawSalon(view);
        break;
      case SCREEN_SETTLEMENT:
        drawSettlement(view);
        break;
      case SCREEN_GROWTH:
        drawGrowth(view);
        break;
      case SCREEN_SHOP:
        drawShop(view);
        break;
      case SCREEN_SPAR:
        drawSpar(view);
        break;
      case SCREEN_OVER:
        drawOver(view);
        break;
      default:
        drawTitle(view.state, view.best, view.time);
    }
  }

  return { draw, toLogical, commandRects, itemRects, salonRects, settlementRects, growthRects, shopRects, sparRects, galleryTabRects, resize };
}
