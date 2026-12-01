// Drawing only: the world's state and the current screen in, pixels out. The 960x540
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Pixel-art sprites are drawn with smoothing off; text that holds a number is rebuilt
// only when the number changes, so a frame allocates nothing.
import { CHAMPIONS, COMMANDS, FIELD, FONT, HOWTO, INTRO_LINES, PALETTE, PLAYER, SP_COST } from './config.js';
import { availableCommands, availableItems } from './world.js';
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
export const SCREEN_WIN = 'win';

const CMD_BAR = { y: 452, height: 62, gap: 8, margin: 20 };
const GOLD = PALETTE.gold;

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

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const fonts = new Map();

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

  function font(size, bold) {
    const key = `${bold ? 'b' : ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'b' : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, bold) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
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

  function commandRects() {
    const count = COMMANDS.length;
    const width = (FIELD.width - CMD_BAR.margin * 2 - CMD_BAR.gap * (count - 1)) / count;
    return COMMANDS.map((c, i) => ({
      id: c.id,
      x: CMD_BAR.margin + i * (width + CMD_BAR.gap),
      y: CMD_BAR.y,
      w: width,
      h: CMD_BAR.height,
    }));
  }

  /** Rects for the item menu entries (arena items, then pouch items). */
  function itemRects() {
    const width = 260;
    const height = 44;
    const x = FIELD.width / 2 - width / 2;
    return [0, 1, 2, 3, 4, 5].map((i) => ({
      index: i,
      x,
      y: 120 + i * (height + 8),
      w: width,
      h: height,
    }));
  }

  /** Rising embers for the title and victory screens. */
  function drawEmbers(time, count) {
    for (let i = 0; i < count; i += 1) {
      const seed = i * 137.5;
      const x = (seed * 7.3) % FIELD.width;
      const y = FIELD.height - ((time * 24 + seed) % (FIELD.height + 40)) + 20;
      const size = 2 + (i % 3);
      context.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(time + i));
      context.fillStyle = i % 4 === 0 ? '#f2c94c' : '#e5534b';
      context.fillRect(x, y, size, size);
    }
    context.globalAlpha = 1;
  }

  function drawArenaBackdrop(time, darkened) {
    // Deep purple hall, pillars, chandeliers, spotlights, a crowd of silhouettes, a lit floor.
    rect(0, 0, FIELD.width, FIELD.height, darkened ? '#12060f' : PALETTE.arena);
    const glow = context.createRadialGradient(480, 180, 40, 480, 180, 420);
    glow.addColorStop(0, darkened ? 'rgba(229,83,75,0.22)' : 'rgba(201,162,39,0.20)');
    glow.addColorStop(1, 'rgba(201,162,39,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Balcony silhouettes with chandeliers.
    for (let i = 0; i < 3; i += 1) {
      const x = 120 + i * 360;
      rect(x, 30, 120, 16, '#1c0f22');
      rect(x + 44, 46, 4, 22, '#3d2346');
      context.fillStyle = GOLD;
      context.beginPath();
      context.arc(x + 46, 78, 12, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#f2c94c';
      for (let k = 0; k < 5; k += 1) context.fillRect(x + 34 + k * 6, 76, 3, 5);
    }
    // Pillars.
    for (let i = 0; i < 6; i += 1) {
      const x = 60 + i * 170;
      rect(x, 40, 34, 300, '#241428');
      rect(x - 6, 36, 46, 10, '#2f1a36');
    }
    // Spotlights sweeping the ring.
    context.save();
    context.globalAlpha = 0.10;
    for (let i = 0; i < 2; i += 1) {
      const sx = 200 + i * 560 + Math.sin(time * 0.7 + i * 2) * 60;
      context.fillStyle = '#f2c94c';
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
    // Floor.
    rect(0, 396, FIELD.width, 144, PALETTE.floor);
    rect(0, 396, FIELD.width, 4, PALETTE.floorLine);
    for (let i = 0; i < 8; i += 1) {
      rect(60 + i * 110, 420, 60, 3, PALETTE.floorLine);
    }
    // A golden ring where the duel happens.
    context.strokeStyle = GOLD;
    context.lineWidth = 3;
    context.beginPath();
    context.ellipse(480, 430, 330, 26, 0, 0, Math.PI * 2);
    context.stroke();
  }

  function drawHud(state, screen) {
    // Score at the top, rung at the left, credits at the right.
    text(scoreLabel(state.score), FIELD.width / 2, 34, 26, PALETTE.text, 'center', true);
    text(`RUNG ${Math.min(state.rung + 1, CHAMPIONS.length)} / ${CHAMPIONS.length}`, 24, 34, 20, GOLD, 'left', true);
    for (let i = 0; i < 3; i += 1) {
      const x = FIELD.width - 40 - i * 30;
      context.fillStyle = i < state.credits ? GOLD : '#4a3550';
      context.beginPath();
      context.moveTo(x, 18);
      context.lineTo(x + 8, 30);
      context.lineTo(x, 42);
      context.lineTo(x - 8, 30);
      context.closePath();
      context.fill();
    }
    text('CREDITS', FIELD.width - 210, 34, 14, PALETTE.muted, 'left', true);
    if (screen === SCREEN_PLAY && state.battle) {
      text(`TURN ${state.battle.turn + 1}`, FIELD.width / 2, 60, 15, PALETTE.muted, 'center');
    }
  }

  function drawBar(x, y, w, h, fraction, fill, back, label) {
    rect(x, y, w, h, back);
    rect(x, y, w * Math.max(0, Math.min(1, fraction)), h, fill);
    context.strokeStyle = '#0d0710';
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, w - 2, h - 2);
    if (label) text(label, x, y - 6, 13, PALETTE.text, 'left', true);
  }

  /** HP bar with a ghost-drain trail: the pale bar drains toward the real value. */
  function drawGhostBar(x, y, w, h, hp, ghost, max, fill, back, label) {
    rect(x, y, w, h, back);
    rect(x, y, w * Math.max(0, Math.min(1, ghost / max)), h, '#e8d8f0');
    rect(x, y, w * Math.max(0, Math.min(1, hp / max)), h, fill);
    context.strokeStyle = '#0d0710';
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, w - 2, h - 2);
    if (label) text(label, x, y - 6, 13, PALETTE.text, 'left', true);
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
    text(name, 64, 428, 20, GOLD, 'left', true);
    const words = lineText.split(' ');
    let line = '';
    let y = 458;
    context.font = font(19);
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (context.measureText(test).width > FIELD.width - 140 && line) {
        text(line, 64, y, 19, PALETTE.text, 'left');
        line = word;
        y += 26;
      } else {
        line = test;
      }
    }
    if (line) text(line, 64, y, 19, PALETTE.text, 'left');
    text('▼ click / SPACE', FIELD.width - 64, 492, 14, PALETTE.muted, 'right');
  }

  function drawTitle(state, best, time) {
    drawArenaBackdrop(time);
    drawEmbers(time, 18);
    // Flanking portraits: Ren on the left, the Mistress on the right.
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(PLAYER_CHAMP), 36, 100, 140, 175);
    context.drawImage(getPortrait(CHAMPIONS[7]), 784, 100, 140, 175);
    context.restore();
    giltFrame(36, 100, 140, 175);
    giltFrame(784, 100, 140, 175);
    text('REN', 106, 292, 16, PALETTE.text, 'center', true);
    text('THE MISTRESS', 854, 292, 16, GOLD, 'center', true);
    // A small golden crown above the title.
    context.fillStyle = GOLD;
    context.fillRect(430, 56, 100, 8);
    for (let i = 0; i < 3; i += 1) context.fillRect(438 + i * 32, 40, 8, 18);
    text('ARENA OF THE', FIELD.width / 2, 150, 34, GOLD, 'center', true);
    text('DEMON QUEEN', FIELD.width / 2, 205, 58, PALETTE.text, 'center', true);
    text('女王的地下竞技场', FIELD.width / 2, 240, 20, PALETTE.muted, 'center');
    text('Eight queens. One challenger. No rules — only manners.', FIELD.width / 2, 272, 17, PALETTE.muted, 'center');
    // Champion portraits in a row.
    for (let i = 0; i < CHAMPIONS.length; i += 1) {
      const x = 120 + i * 92;
      const unlocked = state.gallery[i];
      context.save();
      context.imageSmoothingEnabled = false;
      if (!unlocked) context.globalAlpha = 0.55;
      context.drawImage(getPortrait(CHAMPIONS[i]), x, 300, 64, 80);
      context.restore();
      text(CHAMPIONS[i].name, x + 32, 396, 13, unlocked ? PALETTE.text : PALETTE.muted, 'center', true);
    }
    text('SPACE — climb the ladder      H — how to play      G — gallery', FIELD.width / 2, 432, 17, PALETTE.text, 'center');
    if (best > 0) text(bestLabel(best), FIELD.width / 2, 460, 17, GOLD, 'center', true);
    if (Math.floor(time * 1.5) % 2 === 0) {
      text('— INSERT COIN —', FIELD.width / 2, 492, 18, GOLD, 'center', true);
    }
    text('All characters are adults. No explicit content — dominance by wit, posture and ritual.', FIELD.width / 2, 524, 13, PALETTE.muted, 'center');
  }

  function drawHowto() {
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    text('HOW TO PLAY', FIELD.width / 2, 60, 34, GOLD, 'center', true);
    let y = 100;
    for (const line of HOWTO) {
      context.font = font(16);
      const words = line.split(' ');
      let cur = '';
      for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (context.measureText(test).width > FIELD.width - 160 && cur) {
          text(cur, 80, y, 16, PALETTE.text, 'left');
          cur = word;
          y += 24;
        } else cur = test;
      }
      if (cur) text(cur, 80, y, 16, PALETTE.text, 'left');
      y += 30;
    }
    text('SPACE / click — back to title', FIELD.width / 2, 520, 16, PALETTE.muted, 'center');
  }

  function drawGallery(state) {
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    text('CHAMPION GALLERY', FIELD.width / 2, 60, 30, GOLD, 'center', true);
    text('Defeat a champion to unveil her poster.', FIELD.width / 2, 88, 15, PALETTE.muted, 'center');
    for (let i = 0; i < CHAMPIONS.length; i += 1) {
      const x = 50 + (i % 4) * 225;
      const y = 92 + Math.floor(i / 4) * 214;
      const champ = CHAMPIONS[i];
      context.save();
      context.imageSmoothingEnabled = false;
      if (state.gallery[i]) {
        context.drawImage(getPoster(champ), x, y, 150, 205);
      } else {
        rect(x, y, 150, 205, '#1c0f22');
        context.strokeStyle = '#4a3550';
        context.lineWidth = 2;
        context.strokeRect(x + 1, y + 1, 148, 203);
        text('?', x + 75, y + 105, 48, '#4a3550', 'center', true);
        text('LOCKED', x + 75, y + 140, 12, PALETTE.muted, 'center', true);
        text(champ.epithet, x + 75, y + 175, 12, PALETTE.muted, 'center');
        text(`${champ.race} · ${champ.weapon}`, x + 75, y + 193, 11, PALETTE.muted, 'center');
      }
      context.restore();
    }
    text('SPACE / click — back', FIELD.width / 2, 530, 16, PALETTE.muted, 'center');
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
    text('THE GOLDEN INVITATION', FIELD.width / 2, 70, 30, GOLD, 'center', true);
    const line = INTRO_LINES[Math.min(index, INTRO_LINES.length - 1)];
    const words = line.split(' ');
    let cur = '';
    let y = 400;
    context.font = font(19);
    for (const word of words) {
      const test = cur ? `${cur} ${word}` : word;
      if (context.measureText(test).width > FIELD.width - 160 && cur) {
        text(cur, FIELD.width / 2, y, 19, PALETTE.text, 'center');
        cur = word;
        y += 28;
      } else cur = test;
    }
    if (cur) text(cur, FIELD.width / 2, y, 19, PALETTE.text, 'center');
    text(`${index + 1} / ${INTRO_LINES.length} — click / SPACE to continue`, FIELD.width / 2, 500, 15, PALETTE.muted, 'center');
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
    text(`${champ.name} — ${champ.title}`, 340, 110, 24, GOLD, 'left', true);
    text(champ.epithet, 340, 140, 16, PALETTE.muted, 'left');
    text(`${champ.race}  ·  ${champ.weapon} — ${champ.trait}`, 340, 172, 16, PALETTE.text, 'left');
    text(champ.traitDesc, 340, 196, 14, PALETTE.muted, 'left');
    text(`Hidden weapon: ${champ.trick} — ${champ.trickDesc}`, 340, 222, 14, PALETTE.muted, 'left');
    text(`HP ${champ.hp}   ·   Special: ${champ.specialName}`, 340, 252, 16, PALETTE.text, 'left');
    const desc = champ.id === 'mistress'
      ? 'The elegant proprietor of the arena. Something about her smile does not add up.'
      : champ.lore;
    const words = desc.split(' ');
    let cur = '';
    let y = 286;
    context.font = font(16);
    for (const word of words) {
      const test = cur ? `${cur} ${word}` : word;
      if (context.measureText(test).width > 560 && cur) {
        text(cur, 340, y, 16, PALETTE.muted, 'left');
        cur = word;
        y += 24;
      } else cur = test;
    }
    if (cur) text(cur, 340, y, 16, PALETTE.muted, 'left');
    drawDialogueBox(champ.name, lineText);
  }

  /** The VS splash: big portrait, name, epithet, race, weapon + trait, taunt. */
  function drawVS(view) {
    const champ = view.vsChamp;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    // Radial burst behind the portrait.
    context.save();
    context.translate(300, 270);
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
    // Rose-and-thorn motif along the bottom.
    for (let i = 0; i < 10; i += 1) {
      const x = 60 + i * 90;
      context.fillStyle = '#e5534b';
      context.beginPath();
      context.arc(x, 525, 10, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#f2c94c';
      context.beginPath();
      context.arc(x, 525, 4, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#2e7d5b';
      context.fillRect(x + 12, 521, 26, 3);
    }
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(champ), 140, 70, 320, 400);
    context.restore();
    giltFrame(140, 70, 320, 400);
    text('VERSUS', FIELD.width / 2, 60, 26, GOLD, 'center', true);
    text(champ.name.toUpperCase(), 640, 150, 44, PALETTE.text, 'center', true);
    text(champ.title, 640, 190, 20, GOLD, 'center', true);
    text(champ.epithet, 640, 222, 16, PALETTE.muted, 'center', true);
    text(`${champ.race}  ·  ${champ.weapon}`, 640, 262, 19, PALETTE.text, 'center', true);
    text(`Trait: ${champ.trait} — ${champ.traitDesc}`, 640, 292, 15, PALETTE.muted, 'center');
    text(`Hidden weapon: ${champ.trick}`, 640, 320, 15, PALETTE.muted, 'center');
    text(`Special: ${champ.specialName}`, 640, 348, 15, PALETTE.text, 'center');
    // The taunt, wrapped so it never runs off the screen.
    const taunt = `“${champ.intro[champ.intro.length - 1]}”`;
    const tauntWords = taunt.split(' ');
    let tauntLine = '';
    let tauntY = 392;
    context.font = font(15);
    for (const word of tauntWords) {
      const test = tauntLine ? `${tauntLine} ${word}` : word;
      if (context.measureText(test).width > 360 && tauntLine) {
        text(tauntLine, 640, tauntY, 15, GOLD, 'center');
        tauntLine = word;
        tauntY += 24;
      } else tauntLine = test;
    }
    if (tauntLine) text(tauntLine, 640, tauntY, 15, GOLD, 'center');
    text('SPACE / click — begin the duel', FIELD.width / 2, 505, 16, PALETTE.text, 'center');
    // Ren's small portrait, the challenger.
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(PLAYER_CHAMP), 852, 390, 84, 105);
    context.restore();
    giltFrame(852, 390, 84, 105);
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
    drawArenaBackdrop(time, battle.phase2);
    drawHud(state, SCREEN_PLAY);
    if (!battle) {
      context.restore();
      return;
    }
    const champ = battle.champ;
    const queen = battle.phase2;
    // HP bars with ghost drain.
    drawGhostBar(24, 66, 340, 18, battle.playerHp, battle.playerHpGhost, PLAYER.maxHp, PALETTE.hpPlayer, '#1c0f22', `REN  ${battle.playerHp}/${PLAYER.maxHp}`);
    drawGhostBar(FIELD.width - 364, 66, 340, 18, battle.enemyHp, battle.enemyHpGhost, champ.hp, PALETTE.hpEnemy, '#1c0f22', `${champ.name.toUpperCase()}  ${battle.enemyHp}/${champ.hp}`);
    // SP gauge.
    drawBar(24, 108, 340, 10, battle.playerSp / PLAYER.spMax, PALETTE.sp, '#1c0f22', `SP ${Math.floor(battle.playerSp)} / ${PLAYER.spMax}`);
    drawBar(FIELD.width - 364, 108, 340, 10, battle.enemySp / PLAYER.spMax, PALETTE.sp, '#1c0f22', `SP ${Math.floor(battle.enemySp)}`);
    // Stagger gauges.
    drawBar(24, 132, 340, 7, battle.playerStagger / 100, '#e8a34c', '#1c0f22', `STAGGER ${Math.floor(battle.playerStagger)}%`);
    drawBar(FIELD.width - 364, 132, 340, 7, battle.enemyStagger / 100, '#e8a34c', '#1c0f22', `STAGGER ${Math.floor(battle.enemyStagger)}%`);
    // Crowd Favor meter.
    drawBar(FIELD.width / 2 - 110, 132, 220, 7, battle.crowd / 100, '#f2c94c', '#1c0f22', `CROWD ${Math.floor(battle.crowd)}%`);
    if (battle.crowdBoon) text(battle.crowdBoon, FIELD.width / 2, 152, 14, GOLD, 'center', true);
    // Queen's Decree banner.
    if (battle.decreeBanner) {
      const d = battle.decreeBanner;
      rect(FIELD.width / 2 - 300, 164, 600, 26, '#3d0f2a');
      context.strokeStyle = GOLD;
      context.lineWidth = 2;
      context.strokeRect(FIELD.width / 2 - 299, 165, 598, 24);
      text(`QUEEN'S DECREE — ${d.name}: ${d.desc}`, FIELD.width / 2, 182, 12, GOLD, 'center', true);
    }
    // Fighters: idle bob, lunge on resolve, flash when hit, kneeling when broken.
    const bobP = Math.sin(time * 3) * 3;
    const bobE = Math.sin(time * 3 + 1.4) * 3;
    const lunging = battle.phase === 'resolve' || battle.phase === 'cutin';
    const playerLunge = lunging && (battle.playerMove === 'strike' || battle.playerMove === 'special') ? 26 : 0;
    const enemyLunge = lunging && (battle.enemyMove === 'strike' || battle.enemyMove === 'special') ? -26 : 0;
    const playerFlash = battle.phase === 'resolve' && battle.outcome !== 'win' && battle.outcome !== 'counter' ? battle.anim * 2 : 0;
    const enemyFlash = battle.phase === 'resolve' && (battle.outcome === 'win' || battle.outcome === 'counter' || battle.outcome === 'trade' || battle.outcome === 'clash') ? battle.anim * 2 : 0;
    drawFighterSprite(PLAYER_CHAMP, 170, 250, 150, 225, false, bobP, playerLunge, playerFlash, battle.playerKneel, false);
    drawFighterSprite(champ, 640, 250, 150, 225, true, bobE, enemyLunge, enemyFlash, battle.enemyKneel, queen);
    // Damage numbers.
    for (const f of battle.floats) {
      const alpha = 1 - f.t / f.life;
      context.globalAlpha = alpha;
      text(f.text, f.x, f.y - f.t * 46, 24, f.color, 'center', true);
      context.globalAlpha = 1;
    }
    // Battle log.
    let logY = 300;
    context.font = font(14);
    for (const line of battle.log.slice(-3)) {
      text(line, FIELD.width / 2, logY, 14, PALETTE.muted, 'center');
      logY += 20;
    }
    if (battle.midLine && (battle.phase === 'resolve' || battle.phase === 'cutin')) {
      text(`“${battle.midLine}”`, FIELD.width / 2, 208, 16, GOLD, 'center');
    }
    if (battle.breakLine && (battle.phase === 'resolve' || battle.phase === 'choose')) {
      text(battle.breakLine, FIELD.width / 2, 234, 16, '#e8a34c', 'center', true);
    }
    // Command bar.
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
      text(`${cmd.key}  ${cmd.name}`, r.x + r.w / 2, r.y + 28, 18, cmd.disabled ? '#6b5a70' : PALETTE.text, 'center', true);
      text(cmd.id === 'special' ? '35 SP' : cmd.hint, r.x + r.w / 2, r.y + 50, 10, PALETTE.muted, 'center');
    }
    // Item menu overlay.
    if (battle.itemMenu) {
      rect(0, 0, FIELD.width, FIELD.height, 'rgba(13,7,16,0.82)');
      panel(FIELD.width / 2 - 190, 84, 380, 380);
      text('ITEMS — no rules in this arena', FIELD.width / 2, 116, 18, GOLD, 'center', true);
      const items = availableItems(state);
      const irects = itemRects();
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
        text(label, r.x + 12, r.y + 19, 15, item.disabled ? '#6b5a70' : PALETTE.text, 'left', true);
        text(item.disabled && item.reason ? item.reason : item.desc, r.x + 12, r.y + 36, 11, PALETTE.muted, 'left');
      }
      text('Click an item, or press 5 / ESC to close', FIELD.width / 2, 440, 14, PALETTE.muted, 'center');
    }
    // Timing bar, while an attack is being timed.
    if (battle.phase === 'timing') {
      const barX = 230;
      const barW = 500;
      const barY = 420;
      const good = battle.blind > 0 ? 0.09 : 0.18;
      const perfect = battle.blind > 0 ? 0.035 : 0.07;
      panel(barX - 20, barY - 34, barW + 40, 66);
      text('TIME IT!  Press SPACE in the gold zone!', FIELD.width / 2, barY - 12, 16, GOLD, 'center', true);
      rect(barX, barY, barW, 16, '#1c0f22');
      rect(barX + barW * (0.5 - good), barY, barW * good * 2, 16, PALETTE.timingGood);
      rect(barX + barW * (0.5 - perfect), barY, barW * perfect * 2, 16, PALETTE.timingPerfect);
      const mx = barX + battle.timing.pos * barW;
      rect(mx - 3, barY - 6, 6, 28, '#ffffff');
    }
    // Counter QTE: a gold-zone timing window against her Special or trick.
    if (battle.phase === 'qte' && battle.qte) {
      const q = battle.qte;
      const barX = 230;
      const barW = 500;
      const barY = 420;
      panel(barX - 20, barY - 60, barW + 40, 92);
      text(`COUNTER!  ${q.name}`, FIELD.width / 2, barY - 38, 18, GOLD, 'center', true);
      text(q.sub, FIELD.width / 2, barY - 14, 14, PALETTE.muted, 'center');
      rect(barX, barY, barW, 16, '#1c0f22');
      rect(barX + barW * (0.5 - q.zone), barY, barW * q.zone * 2, 16, PALETTE.timingPerfect);
      const mx = barX + q.pos * barW;
      rect(mx - 3, barY - 6, 6, 28, '#ffffff');
      text('SPACE in the gold zone to counter — or press 5 for the Sleeve Needle', FIELD.width / 2, barY + 28, 12, PALETTE.muted, 'center');
    }
    // Special-move / trick cut-in banner with a radial burst.
    if (battle.cutin && (battle.phase === 'cutin' || battle.phase === 'qte')) {
      const c = battle.cutin;
      const slide = Math.min(1, c.t * 4);
      const bannerY = 150;
      const bannerX = (1 - slide) * -FIELD.width;
      context.save();
      context.translate(bannerX, 0);
      // Radial burst behind the banner.
      context.save();
      context.translate(FIELD.width / 2, bannerY + 42);
      for (let i = 0; i < 16; i += 1) {
        context.rotate(Math.PI / 8);
        context.fillStyle = i % 2 === 0 ? 'rgba(201,162,39,0.16)' : 'rgba(201,162,39,0.05)';
        context.beginPath();
        context.moveTo(0, 0);
        context.lineTo(520, -10);
        context.lineTo(520, 10);
        context.closePath();
        context.fill();
      }
      context.restore();
      rect(0, bannerY, FIELD.width, 84, c.player ? '#12324a' : '#3d0f2a');
      rect(0, bannerY, FIELD.width, 4, GOLD);
      rect(0, bannerY + 80, FIELD.width, 4, GOLD);
      context.imageSmoothingEnabled = false;
      const portraitChamp = c.player ? PLAYER_CHAMP : champ;
      const portraitQueen = !c.player && queen;
      context.drawImage(getPortrait(portraitChamp, 'confident', portraitQueen), 30, bannerY - 30, 90, 120);
      text(c.name, 140, bannerY + 42, 30, '#ffffff', 'left', true);
      text(c.sub, 140, bannerY + 68, 16, PALETTE.muted, 'left');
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
    text('PAUSED', FIELD.width / 2, 258, 44, PALETTE.text, 'center', true);
    text('P / ESC — resume', FIELD.width / 2, 298, 18, PALETTE.muted, 'center');
  }

  function drawSubmission(view) {
    const battle = view.state.battle;
    const champ = battle.champ;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    // Victory tableau: the winner stands dominant, the loser kneels.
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
    text('SUBMISSION', FIELD.width / 2, 60, 40, GOLD, 'center', true);
    text(`${champ.name} wins the duel.`, 340, 140, 22, PALETTE.text, 'left', true);
    const words = champ.submit.split(' ');
    let line = '';
    let y = 190;
    context.font = font(18);
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (context.measureText(test).width > 540 && line) {
        text(line, 340, y, 18, PALETTE.text, 'left');
        line = word;
        y += 26;
      } else line = test;
    }
    if (line) text(line, 340, y, 18, PALETTE.text, 'left');
    text(`Credits left: ${view.state.credits}`, 340, y + 60, 18, GOLD, 'left', true);
    text('SPACE / click — ' + (view.state.credits > 0 ? 'challenge her again' : 'see the result'), FIELD.width / 2, 470, 17, PALETTE.text, 'center');
  }

  /** Arcade rank badge, drawn large on the results screen. */
  function drawRankBadge(rank, x, y) {
    const colors = { S: '#f2c94c', A: '#e5534b', B: '#4fc3f7', C: '#b06fd8', D: '#b39db8' };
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
    context.font = font(52, true);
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
    // Victory tableau: Ren standing, the champion kneeling.
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getFighter(PLAYER_CHAMP, false, false), 70, 200, 130, 195);
    context.drawImage(getFighter(champ, true, battle.phase2), 730, 260, 130, 195);
    context.restore();
    text('RUNG CLEAR!', FIELD.width / 2, 70, 40, GOLD, 'center', true);
    text(`${champ.name} yields — ${champ.win}`, FIELD.width / 2, 106, 17, PALETTE.text, 'center');
    drawRankBadge(battle.rank || 'D', 872, 150);
    text('RANK', 872, 210, 14, GOLD, 'center', true);
    panel(230, 150, 500, 210);
    let y = 190;
    for (const line of battle.scoreLines) {
      text(line, 260, y, 18, PALETTE.text, 'left');
      y += 30;
    }
    text(`Rung bonus: +${battle.scoreGain}`, 260, y + 6, 20, GOLD, 'left', true);
    text(`Total score: ${view.state.score}`, FIELD.width / 2, 400, 24, PALETTE.text, 'center', true);
    text('SPACE / click — climb to the next rung', FIELD.width / 2, 470, 17, PALETTE.text, 'center');
  }

  function drawWin(view) {
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time, true);
    drawEmbers(view.time, 24);
    // Final victory tableau: Ren standing, the revealed Demon Queen kneeling in her true form.
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getFighter(PLAYER_CHAMP, false, false), 180, 160, 180, 270);
    context.drawImage(getFighter(CHAMPIONS[7], true, true), 620, 210, 180, 270);
    context.restore();
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(CHAMPIONS[7], 'defeated', true), FIELD.width / 2 - 80, 60, 160, 200);
    context.restore();
    giltFrame(FIELD.width / 2 - 80, 60, 160, 200, '#e5534b');
    // A dark panel behind the victory text so it reads over the sprites.
    rect(110, 272, 740, 108, 'rgba(13,7,16,0.78)');
    context.strokeStyle = GOLD;
    context.lineWidth = 2;
    context.strokeRect(111, 273, 738, 106);
    text('THE QUEEN YIELDS', FIELD.width / 2, 306, 36, GOLD, 'center', true);
    text('Ren stands alone at the top of the ladder. The arena is his — and the Mistress, for once, bows first.', FIELD.width / 2, 342, 16, PALETTE.text, 'center');
    text('The Wish is his. The arena grants it.', FIELD.width / 2, 368, 16, PALETTE.muted, 'center');
    drawRankBadge(view.state.battle && view.state.battle.rank ? view.state.battle.rank : 'S', 830, 300);
    text('FINAL RANK', 830, 360, 14, GOLD, 'center', true);
    text(finalLabel(view.state.score), FIELD.width / 2, 400, 22, PALETTE.text, 'center', true);
    text('SPACE / click — back to title', FIELD.width / 2, 440, 15, PALETTE.muted, 'center');
  }

  function drawOver(view) {
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    text('GAME OVER', FIELD.width / 2, 200, 52, PALETTE.crimson, 'center', true);
    text('The credits are spent. The arena keeps its queens — this time.', FIELD.width / 2, 250, 18, PALETTE.muted, 'center');
    text(finalLabel(view.state.score), FIELD.width / 2, 310, 28, PALETTE.text, 'center', true);
    text(bestLabel(view.best), FIELD.width / 2, 350, 20, GOLD, 'center', true);
    text(`You reached rung ${Math.min(view.state.rung + 1, CHAMPIONS.length)} of ${CHAMPIONS.length}.`, FIELD.width / 2, 388, 17, PALETTE.text, 'center');
    text('SPACE / click — back to title', FIELD.width / 2, 450, 17, PALETTE.text, 'center');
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
        drawGallery(view.state);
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
      case SCREEN_WIN:
        drawWin(view);
        break;
      case SCREEN_OVER:
        drawOver(view);
        break;
      default:
        drawTitle(view.state, view.best, view.time);
    }
  }

  return { draw, toLogical, commandRects, itemRects, resize };
}
