// Drawing only: the world's state and the current screen in, pixels out. The 960x540
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Pixel-art sprites are drawn with smoothing off; text that holds a number is rebuilt
// only when the number changes, so a frame allocates nothing.
import { CHAMPIONS, COMMANDS, CROWD, FIELD, FONT, HOWTO, ITEMS, PALETTE, PLAYER, SP_COST, STAGGER } from './config.js';
import { availableCommands, computeRank } from './world.js';
import { PLAYER_CHAMP, getFighter, getPortrait, getPoster } from './sprites.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_HOWTO = 'howto';
export const SCREEN_GALLERY = 'gallery';
export const SCREEN_DIALOGUE = 'dialogue';
export const SCREEN_VS = 'vs';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_SUBMISSION = 'submission';
export const SCREEN_RESULTS = 'results';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const CMD_BAR = { y: 452, height: 62, gap: 10, margin: 24 };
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
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${FONT}`);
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

  /** Convert canvas-relative CSS pixels to logical playfield coordinates. */
  function toLogical(x, y) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (x * ratio - view.x) / view.scale,
      y: (y * ratio - view.y) / view.scale,
    };
  }

  function commandRects() {
    // Four command buttons plus a narrower ITEM button at the right end.
    const itemW = 118;
    const count = COMMANDS.length;
    const width = (FIELD.width - CMD_BAR.margin * 2 - CMD_BAR.gap * count - itemW) / count;
    const rects = COMMANDS.map((c, i) => ({
      id: c.id,
      x: CMD_BAR.margin + i * (width + CMD_BAR.gap),
      y: CMD_BAR.y,
      w: width,
      h: CMD_BAR.height,
    }));
    rects.push({
      id: 'item',
      x: CMD_BAR.margin + count * (width + CMD_BAR.gap),
      y: CMD_BAR.y,
      w: itemW,
      h: CMD_BAR.height,
    });
    return rects;
  }

  /** The item menu's rows, in ITEMS order, centred on the arena. */
  function itemRects() {
    return ITEMS.map((item, i) => ({
      id: item.id,
      index: i,
      x: 280,
      y: 218 + i * 64,
      w: 400,
      h: 54,
    }));
  }

  /** A gilded frame around a portrait: double gold border with corner gems. */
  function gildedFrame(x, y, w, h, accent) {
    context.strokeStyle = GOLD;
    context.lineWidth = 3;
    context.strokeRect(x - 4, y - 4, w + 8, h + 8);
    context.strokeStyle = accent;
    context.lineWidth = 1;
    context.strokeRect(x - 8, y - 8, w + 16, h + 16);
    context.fillStyle = GOLD;
    for (const [cx, cy] of [[x - 4, y - 4], [x + w + 4, y - 4], [x - 4, y + h + 4], [x + w + 4, y + h + 4]]) {
      context.beginPath();
      context.moveTo(cx, cy - 6);
      context.lineTo(cx + 6, cy);
      context.lineTo(cx, cy + 6);
      context.lineTo(cx - 6, cy);
      context.closePath();
      context.fill();
    }
  }

  /** The expression a duelist's portrait wears at this fraction of health. */
  function exprFor(hp, max) {
    const f = max > 0 ? hp / max : 0;
    if (f > 0.5) return 'confident';
    if (f > 0.25) return 'strained';
    return 'desperate';
  }

  function drawArenaBackdrop(time, opts = {}) {
    // Deep purple hall: pillars, a balcony of silhouettes, chandeliers, swaying
    // spotlights, a reactive crowd and a lit floor. In the Demon Queen's true-form
    // phase the hall darkens and embers drift up through the gloom.
    const dark = opts.dark ? 1 : 0;
    rect(0, 0, FIELD.width, FIELD.height, dark ? '#0a0410' : PALETTE.arena);
    const glow = context.createRadialGradient(480, 180, 40, 480, 180, 420);
    glow.addColorStop(0, dark ? 'rgba(229,83,75,0.16)' : 'rgba(201,162,39,0.20)');
    glow.addColorStop(1, 'rgba(201,162,39,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Spotlights swaying from the ceiling.
    context.fillStyle = 'rgba(244,234,216,0.05)';
    for (const [apexX, phase] of [[240, 0], [480, 2.1], [720, 4.2]]) {
      const footX = apexX + Math.sin(time * 0.6 + phase) * 60;
      context.beginPath();
      context.moveTo(apexX - 8, 0);
      context.lineTo(apexX + 8, 0);
      context.lineTo(footX + 90, 400);
      context.lineTo(footX - 90, 400);
      context.closePath();
      context.fill();
    }
    for (let i = 0; i < 6; i += 1) {
      const x = 60 + i * 170;
      rect(x, 40, 34, 300, dark ? '#170a1e' : '#241428');
      rect(x - 6, 36, 46, 10, dark ? '#20102a' : '#2f1a36');
    }
    // Chandeliers: gold clusters with candle glints, gently swaying.
    for (const cx of [240, 480, 720]) {
      const sway = Math.sin(time * 0.8 + cx) * 3;
      rect(cx + sway - 2, 0, 4, 26, '#3d2346');
      rect(cx + sway - 30, 26, 60, 5, GOLD);
      for (let i = -2; i <= 2; i += 1) {
        const fx = cx + sway + i * 13;
        rect(fx - 1, 18, 2, 8, GOLD);
        const flicker = 0.6 + 0.4 * Math.sin(time * 7 + i * 2 + cx);
        context.fillStyle = `rgba(242,201,76,${flicker})`;
        context.fillRect(fx - 2, 12, 4, 5);
      }
    }
    // The balcony: a railing and a row of watching silhouettes.
    rect(0, 96, FIELD.width, 6, '#3d2346');
    rect(0, 128, FIELD.width, 4, '#3d2346');
    context.fillStyle = dark ? '#0d0514' : '#150a1c';
    for (let i = 0; i < 32; i += 1) {
      const x = 14 + i * 30;
      const y = 118 + Math.sin(time * 1.3 + i * 1.7) * 1.5;
      context.beginPath();
      context.arc(x, y, 7, 0, Math.PI * 2);
      context.fill();
    }
    // The crowd: rows of heads that bounce harder as their favour rises.
    const amp = 2 + (opts.crowdAmp || 0) * 6;
    context.fillStyle = dark ? '#08030c' : '#120818';
    for (let row = 0; row < 2; row += 1) {
      for (let i = 0; i < 24; i += 1) {
        const x = 20 + i * 40 + (row % 2) * 20;
        const y = 350 + row * 22 + Math.sin(time * (2 + (opts.crowdAmp || 0) * 3) + i) * amp;
        context.beginPath();
        context.arc(x, y, 9, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Floor.
    rect(0, 396, FIELD.width, 144, dark ? '#1c0d18' : PALETTE.floor);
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
    // True-form embers: deterministic drift, a function of time only.
    if (dark) {
      for (let i = 0; i < 22; i += 1) {
        const x = (i * 173 + Math.sin(time * 0.7 + i) * 24 + 960) % 960;
        const y = 540 - ((i * 89 + time * (16 + (i % 4) * 6)) % 560);
        context.fillStyle = `rgba(229,${120 + (i % 3) * 30},60,${0.35 + 0.3 * Math.sin(time * 3 + i)})`;
        context.fillRect(x, y, 3, 3);
      }
    }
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
      // Crowd favour meter, under the score: full means a boon rains down.
      const cw = 150;
      drawBar(FIELD.width / 2 - cw / 2, 66, cw, 6, state.crowd / CROWD.max, '#e3646e', '#1c0f22');
      text('CROWD', FIELD.width / 2 - cw / 2 - 8, 73, 11, PALETTE.muted, 'right', true);
    }
  }

  function drawBar(x, y, w, h, fraction, fill, back, label, ghostFraction) {
    rect(x, y, w, h, back);
    const f = Math.max(0, Math.min(1, fraction));
    // Ghost bar: the pale segment is health already lost but still draining away.
    if (ghostFraction !== undefined && ghostFraction > f) {
      rect(x + w * f, y, w * (Math.min(1, ghostFraction) - f), h, 'rgba(244,234,216,0.55)');
    }
    rect(x, y, w * f, h, fill);
    context.strokeStyle = '#0d0710';
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, w - 2, h - 2);
    if (label) text(label, x, y - 6, 13, PALETTE.text, 'left', true);
  }

  function drawFighterSprite(champ, x, y, w, h, flip, bob, lunge, flash, pose = 'stand', form = 'normal') {
    const img = getFighter(champ, pose, form);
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
    // Word-wrap the line into the box.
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
    drawArenaBackdrop(time, { crowdAmp: 0.3 });
    // A throne silhouette behind the title.
    context.fillStyle = '#1c0f22';
    context.fillRect(400, 90, 160, 190);
    context.fillStyle = GOLD;
    context.fillRect(430, 76, 100, 10);
    for (let i = 0; i < 3; i += 1) context.fillRect(438 + i * 32, 58, 8, 20);
    // Flanking figures: the challenger at the left, the Demon Queen at the right,
    // standing in the spotlights at the edge of the ring.
    drawFighterSprite(PLAYER_CHAMP, 8, 168, 128, 192, false, Math.sin(time * 2.4) * 2, 0, 0);
    drawFighterSprite(CHAMPIONS[5], 824, 168, 128, 192, true, Math.sin(time * 2.4 + 1) * 2, 0, 0, 'stand', 'queen');
    text('ARENA OF THE', FIELD.width / 2, 150, 34, GOLD, 'center', true);
    text('DEMON QUEEN', FIELD.width / 2, 205, 58, PALETTE.text, 'center', true);
    text('女王的地下竞技场', FIELD.width / 2, 240, 20, PALETTE.muted, 'center');
    text('Six queens. One challenger. No mercy — only manners.', FIELD.width / 2, 272, 17, PALETTE.muted, 'center');
    // Champion portraits in a row.
    for (let i = 0; i < CHAMPIONS.length; i += 1) {
      const x = 150 + i * 110;
      const unlocked = state.gallery[i];
      context.save();
      context.imageSmoothingEnabled = false;
      if (!unlocked) context.globalAlpha = 0.55;
      context.drawImage(getPortrait(CHAMPIONS[i]), x, 296, 72, 96);
      context.restore();
      text(CHAMPIONS[i].name, x + 36, 410, 14, unlocked ? PALETTE.text : PALETTE.muted, 'center', true);
    }
    // Drifting embers over the hall.
    for (let i = 0; i < 18; i += 1) {
      const x = (i * 211 + Math.sin(time * 0.5 + i * 2) * 30 + 960) % 960;
      const y = 540 - ((i * 67 + time * (10 + (i % 3) * 5)) % 580);
      context.fillStyle = `rgba(242,201,76,${0.25 + 0.25 * Math.sin(time * 2.4 + i * 1.3)})`;
      context.fillRect(x, y, 3, 3);
    }
    if (Math.floor(time * 1.5 + 1) % 2 === 0) {
      text('— INSERT COIN —', FIELD.width / 2, 446, 20, GOLD, 'center', true);
    }
    text('SPACE / ENTER — climb the ladder      H — how to play      G — gallery', FIELD.width / 2, 476, 17, PALETTE.text, 'center');
    if (best > 0) text(bestLabel(best), FIELD.width / 2, 502, 17, GOLD, 'center', true);
    text('All characters are adults. No explicit content — dominance by wit, posture and ritual.', FIELD.width / 2, 526, 13, PALETTE.muted, 'center');
  }

  function drawHowto() {
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    text('HOW TO PLAY', FIELD.width / 2, 70, 34, GOLD, 'center', true);
    let y = 120;
    for (const line of HOWTO) {
      context.font = font(17);
      const words = line.split(' ');
      let cur = '';
      for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (context.measureText(test).width > FIELD.width - 160 && cur) {
          text(cur, 80, y, 17, PALETTE.text, 'left');
          cur = word;
          y += 26;
        } else cur = test;
      }
      if (cur) text(cur, 80, y, 17, PALETTE.text, 'left');
      y += 34;
    }
    text('SPACE / click — back to title', FIELD.width / 2, 500, 16, PALETTE.muted, 'center');
  }

  function drawGallery(state) {
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    text('CHAMPION GALLERY', FIELD.width / 2, 60, 30, GOLD, 'center', true);
    text('Defeat a champion to unveil her poster.', FIELD.width / 2, 88, 15, PALETTE.muted, 'center');
    for (let i = 0; i < CHAMPIONS.length; i += 1) {
      const x = 140 + (i % 3) * 280;
      const y = 104 + Math.floor(i / 3) * 190;
      const champ = CHAMPIONS[i];
      context.save();
      context.imageSmoothingEnabled = false;
      if (state.gallery[i]) {
        context.drawImage(getPoster(champ), x, y, 120, 160);
        text(champ.title, x + 60, y + 178, 12, PALETTE.muted, 'center');
      } else {
        rect(x, y, 120, 160, '#1c0f22');
        context.strokeStyle = '#4a3550';
        context.lineWidth = 2;
        context.strokeRect(x + 1, y + 1, 118, 158);
        text('?', x + 60, y + 95, 56, '#4a3550', 'center', true);
        text('LOCKED', x + 60, y + 135, 13, PALETTE.muted, 'center', true);
        text(champ.epithet, x + 60, y + 178, 12, PALETTE.muted, 'center');
      }
      context.restore();
    }
    text('SPACE / click — back', FIELD.width / 2, 520, 16, PALETTE.muted, 'center');
  }

  function drawDialogue(view) {
    const { champ, text: lineText } = view.dialogue;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(champ), 60, 60, 240, 320);
    context.restore();
    gildedFrame(60, 60, 240, 320, champ.colors.accent);
    text(`${champ.name} — ${champ.title}`, 340, 110, 24, GOLD, 'left', true);
    text(champ.epithet, 340, 140, 16, PALETTE.muted, 'left');
    text(`HP ${champ.hp}   ·   Special: ${champ.specialName}`, 340, 172, 16, PALETTE.text, 'left');
    const desc = champ.id === 'mistress'
      ? 'The elegant proprietor of the arena. Something about her smile does not add up.'
      : 'A queen of the arena, waiting at her rung of the ladder.';
    text(desc, 340, 210, 16, PALETTE.muted, 'left');
    drawDialogueBox(champ.name, lineText);
  }

  /**
   * The VS splash: the JSK signature moment. Big gilded portraits face off across a
   * pulsing VS seal — the champion's name, epithet and taunt on her side, the
   * challenger's on his. Confirm (or a few seconds) starts the duel.
   */
  function drawVs(view) {
    const battle = view.state.battle;
    if (!battle) return;
    const champ = battle.champ;
    const time = view.time;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(time, { dark: champ.id === 'mistress', crowdAmp: 0.4 });
    // Champion side (right): big portrait, name, epithet, taunt.
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(champ, 'confident'), 640, 56, 252, 336);
    context.restore();
    gildedFrame(640, 56, 252, 336, champ.colors.accent);
    text(champ.name.toUpperCase(), 766, 428, 30, PALETTE.text, 'center', true);
    text(`${champ.epithet} — ${champ.title}`, 766, 454, 15, GOLD, 'center');
    // Challenger side (left).
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(PLAYER_CHAMP, 'confident'), 68, 56, 252, 336);
    context.restore();
    gildedFrame(68, 56, 252, 336, PLAYER_CHAMP.colors.accent);
    text('REN', 194, 428, 30, PALETTE.text, 'center', true);
    text(PLAYER.title, 194, 454, 15, GOLD, 'center');
    // The VS seal, pulsing at the centre.
    const pulse = 1 + 0.07 * Math.sin(time * 5);
    context.save();
    context.translate(FIELD.width / 2, 218);
    context.scale(pulse, pulse);
    context.fillStyle = 'rgba(13,7,16,0.85)';
    context.beginPath();
    context.arc(0, 0, 52, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = GOLD;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(0, 0, 52, 0, Math.PI * 2);
    context.stroke();
    text('VS', 0, 16, 44, GOLD, 'center', true);
    context.restore();
    text(`RUNG ${Math.min(view.state.rung + 1, CHAMPIONS.length)} OF ${CHAMPIONS.length}`, FIELD.width / 2, 320, 16, PALETTE.muted, 'center', true);
    // Her taunt, in a quote panel along the bottom.
    panel(120, 470, 720, 44);
    text(`“${champ.taunt.replace(/^[^:]+: /, '').replace(/^"|"$/g, '')}”`, FIELD.width / 2, 498, 16, PALETTE.text, 'center');
    if (Math.floor(time * 1.5 + 1) % 2 === 0) {
      text('SPACE — TO BATTLE!', FIELD.width / 2, 40, 18, GOLD, 'center', true);
    }
  }

  /** A big arcade rank letter in a gilded seal, for the final results screens. */
  function drawRankBadge(state, x, y) {
    const rank = computeRank(state);
    const colors = { S: '#f2c94c', A: '#7be495', B: '#4fc3f7', C: '#b39db8', D: '#e5534b' };
    context.save();
    context.fillStyle = 'rgba(13,7,16,0.88)';
    context.beginPath();
    context.arc(x, y, 46, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = GOLD;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(x, y, 46, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = colors[rank];
    context.lineWidth = 1;
    context.beginPath();
    context.arc(x, y, 39, 0, Math.PI * 2);
    context.stroke();
    text(rank, x, y + 8, 52, colors[rank], 'center', true);
    text('RANK', x, y + 66, 13, PALETTE.muted, 'center', true);
    context.restore();
  }

  function drawBattle(view) {
    const state = view.state;
    const battle = state.battle;
    const time = view.time;
    context.save();
    if (battle && battle.shake > 0) {
      const mag = battle.shake * 18;
      context.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }
    drawArenaBackdrop(time, {
      dark: battle && battle.phase2,
      crowdAmp: state.crowd / CROWD.max,
    });
    drawHud(state, SCREEN_PLAY);
    if (!battle) {
      context.restore();
      return;
    }
    const champ = battle.champ;
    const form = battle.phase2 ? 'queen' : 'normal';
    const decree = battle.decree || battle.decreeNext;
    // HP bars with ghost drain, then the thin stagger gauges beneath.
    drawBar(24, 66, 340, 18, battle.playerHp / PLAYER.maxHp, PALETTE.hpPlayer, '#1c0f22', `REN  ${battle.playerHp}/${PLAYER.maxHp}`, battle.playerGhost / PLAYER.maxHp);
    drawBar(FIELD.width - 364, 66, 340, 18, battle.enemyHp / champ.hp, PALETTE.hpEnemy, '#1c0f22', `${champ.name.toUpperCase()}  ${battle.enemyHp}/${champ.hp}`, battle.enemyGhost / champ.hp);
    // SP gauge.
    drawBar(24, 108, 340, 10, battle.playerSp / PLAYER.spMax, PALETTE.sp, '#1c0f22', `SP ${Math.floor(battle.playerSp)} / ${PLAYER.spMax}`);
    drawBar(FIELD.width - 364, 108, 340, 10, battle.enemySp / PLAYER.spMax, PALETTE.sp, '#1c0f22', `SP ${Math.floor(battle.enemySp)}`);
    // Stagger gauges: gold filling toward a BREAK.
    drawBar(24, 126, 340, 6, battle.playerStagger / STAGGER.max, '#f2c94c', '#1c0f22');
    drawBar(FIELD.width - 364, 126, 340, 6, battle.enemyStagger / STAGGER.max, '#f2c94c', '#1c0f22');
    if (battle.playerBroken > 0) text('BROKEN!', 24, 148, 13, PALETTE.crimson, 'left', true);
    if (battle.enemyBroken > 0) text('BROKEN!', FIELD.width - 24, 148, 13, PALETTE.crimson, 'right', true);
    if (battle.evadeNext) text('SMOKE SET — the next blow will miss', 24, 148, 12, '#7be495', 'left', true);
    // The Queen's Decree banner, while the player chooses under it.
    if (decree && battle.phase === 'choose' && !battle.itemMenu) {
      panel(190, 150, 580, 44);
      text(decree.name, FIELD.width / 2, 170, 15, GOLD, 'center', true);
      text(decree.text, FIELD.width / 2, 188, 12, PALETTE.muted, 'center');
    }
    // Fighters: idle sway and bob, lunge on resolve, recoil when hit, kneeling when
    // broken or beaten. The champion's sprite wears her true form in phase two.
    const bobP = Math.sin(time * 3) * 3;
    const bobE = Math.sin(time * 3 + 1.4) * 3;
    const swayP = Math.sin(time * 1.7) * 2;
    const swayE = Math.sin(time * 1.7 + 0.9) * 2;
    const lunging = battle.phase === 'resolve' || battle.phase === 'cutin';
    const playerFlash = battle.phase === 'resolve' && battle.outcome !== 'win' && battle.outcome !== 'counter' ? battle.anim * 2 : 0;
    const enemyFlash = battle.phase === 'resolve' && (battle.outcome === 'win' || battle.outcome === 'counter' || battle.outcome === 'trade' || battle.outcome === 'clash' || battle.outcome === 'broken-turn') ? battle.anim * 2 : 0;
    const playerLunge = (lunging && (battle.playerMove === 'strike' || battle.playerMove === 'special') ? 26 : 0) + (playerFlash > 0 ? -10 : 0) + swayP;
    const enemyLunge = (lunging && (battle.enemyMove === 'strike' || battle.enemyMove === 'special') ? -26 : 0) + (enemyFlash > 0 ? 10 : 0) + swayE;
    const playerPose = battle.playerBroken > 0 || (battle.phase === 'aftermath' && battle.result === 'lose') ? 'kneel' : 'stand';
    const enemyPose = battle.enemyBroken > 0 || (battle.phase === 'aftermath' && battle.result === 'win') ? 'kneel' : 'stand';
    drawFighterSprite(PLAYER_CHAMP, 165, 250, 155, 232, false, bobP, playerLunge, playerFlash, playerPose);
    drawFighterSprite(champ, 640, 250, 155, 232, true, bobE, enemyLunge, enemyFlash, enemyPose, form);
    // Hit particles.
    for (const p of battle.particles) {
      context.globalAlpha = Math.max(0, 1 - p.t / p.life);
      context.fillStyle = p.color;
      context.fillRect(p.x, p.y, p.size, p.size);
    }
    context.globalAlpha = 1;
    // Special-move flash.
    if (battle.flash > 0) {
      context.fillStyle = `rgba(255,240,210,${Math.min(0.38, battle.flash * 1.7)})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    // Damage numbers.
    for (const f of battle.floats) {
      const alpha = 1 - f.t / f.life;
      context.globalAlpha = alpha;
      text(f.text, f.x, f.y - f.t * 46, 24, f.color, 'center', true);
      context.globalAlpha = 1;
    }
    // Low-HP drama: a pulsing crimson vignette while Ren hangs on.
    if (battle.playerHp > 0 && battle.playerHp <= PLAYER.maxHp * 0.25 && battle.phase !== 'aftermath') {
      const pulse = 0.16 + 0.12 * Math.sin(time * 6);
      context.fillStyle = `rgba(229,83,75,${pulse})`;
      context.fillRect(0, 0, FIELD.width, 12);
      context.fillRect(0, FIELD.height - 12, FIELD.width, 12);
      context.fillRect(0, 0, 12, FIELD.height);
      context.fillRect(FIELD.width - 12, 0, 12, FIELD.height);
    }
    // Battle log.
    let logY = 300;
    context.font = font(14);
    for (const line of battle.log.slice(-3)) {
      text(line, FIELD.width / 2, logY, 14, PALETTE.muted, 'center');
      logY += 20;
    }
    if (battle.midLine && (battle.phase === 'resolve' || battle.phase === 'cutin')) {
      text(`“${battle.midLine}”`, FIELD.width / 2, 160, 16, GOLD, 'center');
    }
    if (battle.despLine && (battle.phase === 'resolve' || battle.phase === 'cutin')) {
      text(`“${battle.despLine}”`, FIELD.width / 2, 184, 16, PALETTE.crimson, 'center');
    }
    // Command bar: four commands plus the ITEM button.
    const rects = commandRects();
    const cmds = availableCommands(battle);
    const pointer = view.pointer || { x: -1, y: -1 };
    const specialCost = decree && decree.id === 'halfspecial' ? Math.ceil(SP_COST.special / 2) : SP_COST.special;
    const itemsLeft = ITEMS.reduce((sum, item) => sum + state.items[item.id], 0);
    for (let i = 0; i < rects.length; i += 1) {
      const r = rects[i];
      const hovered = pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h;
      const active = battle.phase === 'choose' && !battle.itemMenu;
      if (r.id === 'item') {
        const usable = active && !battle.itemUsed && itemsLeft > 0;
        rect(r.x, r.y, r.w, r.h, usable && hovered ? '#3d2346' : PALETTE.panel);
        context.strokeStyle = usable ? GOLD : '#4a3550';
        context.lineWidth = 2;
        context.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
        text('5  ITEM', r.x + r.w / 2, r.y + 28, 19, usable ? PALETTE.text : '#6b5a70', 'center', true);
        text(battle.itemUsed ? 'used this duel' : `${itemsLeft} left`, r.x + r.w / 2, r.y + 50, 11, PALETTE.muted, 'center');
        continue;
      }
      const cmd = cmds[i];
      const bg = !active || cmd.disabled ? '#2a1a30' : hovered ? '#3d2346' : PALETTE.panel;
      rect(r.x, r.y, r.w, r.h, bg);
      context.strokeStyle = cmd.disabled ? '#4a3550' : GOLD;
      context.lineWidth = 2;
      context.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      text(`${cmd.key}  ${cmd.name}`, r.x + r.w / 2, r.y + 28, 19, cmd.disabled ? '#6b5a70' : PALETTE.text, 'center', true);
      text(cmd.id === 'special' ? `${specialCost} SP` : cmd.hint, r.x + r.w / 2, r.y + 50, 11, PALETTE.muted, 'center');
    }
    // The arena-item menu, over the stage.
    if (battle.itemMenu) {
      rect(0, 0, FIELD.width, FIELD.height, 'rgba(13,7,16,0.72)');
      panel(260, 168, 440, 262);
      text('ARENA ITEMS', FIELD.width / 2, 200, 22, GOLD, 'center', true);
      text('One item per duel. Using one is a free action.', FIELD.width / 2, 224, 13, PALETTE.muted, 'center');
      const rows = itemRects();
      for (let i = 0; i < rows.length; i += 1) {
        const r = rows[i];
        const item = ITEMS[i];
        const left = state.items[item.id];
        const hovered = pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h;
        rect(r.x, r.y, r.w, r.h, left > 0 ? (hovered ? '#3d2346' : PALETTE.panel) : '#2a1a30');
        context.strokeStyle = left > 0 ? GOLD : '#4a3550';
        context.lineWidth = 2;
        context.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
        text(`${item.key}  ${item.name}  ×${left}`, r.x + 16, r.y + 24, 17, left > 0 ? PALETTE.text : '#6b5a70', 'left', true);
        text(item.desc, r.x + 16, r.y + 44, 12, PALETTE.muted, 'left');
      }
      text('1 / 2 / 3 — use      4 / ESC — back', FIELD.width / 2, 452, 14, PALETTE.muted, 'center');
    }
    // Timing bar, while an attack is being timed.
    if (battle.phase === 'timing') {
      const barX = 230;
      const barW = 500;
      const barY = 420;
      panel(barX - 20, barY - 34, barW + 40, 66);
      text('TIME IT!  Press SPACE in the gold zone!', FIELD.width / 2, barY - 12, 16, GOLD, 'center', true);
      rect(barX, barY, barW, 16, '#1c0f22');
      rect(barX + barW * (0.5 - 0.18), barY, barW * 0.36, 16, PALETTE.timingGood);
      rect(barX + barW * (0.5 - 0.07), barY, barW * 0.14, 16, PALETTE.timingPerfect);
      const mx = barX + battle.timing.pos * barW;
      rect(mx - 3, barY - 6, 6, 28, '#ffffff');
    }
    // Counter-QTE, while her special hangs in the air.
    if (battle.phase === 'qte') {
      const barX = 230;
      const barW = 500;
      const barY = 420;
      panel(barX - 20, barY - 34, barW + 40, 66);
      text(`COUNTER ${champ.specialName.toUpperCase()}!  Press SPACE in the gold zone!`, FIELD.width / 2, barY - 12, 16, PALETTE.crimson, 'center', true);
      rect(barX, barY, barW, 16, '#1c0f22');
      rect(barX + barW * (0.5 - 0.18), barY, barW * 0.36, 16, PALETTE.timingGood);
      rect(barX + barW * (0.5 - 0.07), barY, barW * 0.14, 16, PALETTE.timingPerfect);
      const mx = barX + battle.qte.pos * barW;
      rect(mx - 3, barY - 6, 6, 28, '#ffffff');
    }
    // Special-move cut-in: dimmed stage, radial burst, rose-and-thorn banner, gilded portrait.
    if (battle.cutin && battle.phase === 'cutin') {
      const c = battle.cutin;
      const slide = Math.min(1, c.t * 4);
      const ease = 1 - (1 - slide) * (1 - slide);
      const bannerY = 150;
      context.fillStyle = 'rgba(8,3,12,0.55)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      // Radial burst behind the banner, turning slowly with the cut-in's clock.
      context.save();
      context.translate(FIELD.width / 2, bannerY + 42);
      context.fillStyle = c.player ? 'rgba(79,195,247,0.10)' : 'rgba(229,83,75,0.12)';
      for (let i = 0; i < 12; i += 1) {
        context.save();
        context.rotate((i / 12) * Math.PI * 2 + c.t * 0.7);
        context.beginPath();
        context.moveTo(0, 0);
        context.lineTo(560, -26);
        context.lineTo(560, 26);
        context.closePath();
        context.fill();
        context.restore();
      }
      context.restore();
      context.save();
      context.translate((1 - ease) * -FIELD.width, 0);
      rect(0, bannerY, FIELD.width, 96, c.player ? '#12324a' : '#3d0f2a');
      rect(0, bannerY, FIELD.width, 4, GOLD);
      rect(0, bannerY + 92, FIELD.width, 4, GOLD);
      // Rose-and-thorn motifs along the gold rules.
      context.fillStyle = c.player ? '#4fc3f7' : '#e3646e';
      for (let i = 0; i < 10; i += 1) {
        const rx = 40 + i * 96;
        context.beginPath();
        context.arc(rx, bannerY + 2, 5, 0, Math.PI * 2);
        context.arc(rx + 40, bannerY + 94, 5, 0, Math.PI * 2);
        context.fill();
        context.beginPath();
        context.moveTo(rx + 18, bannerY - 3);
        context.lineTo(rx + 24, bannerY + 4);
        context.lineTo(rx + 12, bannerY + 4);
        context.closePath();
        context.fill();
      }
      context.imageSmoothingEnabled = false;
      const who = c.player ? PLAYER_CHAMP : champ;
      const cForm = !c.player && battle.phase2 ? 'queen' : 'normal';
      const cExpr = c.player ? exprFor(battle.playerHp, PLAYER.maxHp) : exprFor(battle.enemyHp, champ.hp);
      context.drawImage(getPortrait(who, cExpr, cForm), 26, bannerY - 34, 108, 144);
      gildedFrame(26, bannerY - 34, 108, 144, who.colors.accent);
      const nameSize = Math.round(30 + 5 * Math.min(1, c.t * 5));
      text(c.name, 156, bannerY + 48, nameSize, '#ffffff', 'left', true);
      text(c.sub, 158, bannerY + 76, 16, PALETTE.muted, 'left');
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
    drawArenaBackdrop(view.time, { crowdAmp: 0.5 });
    text('SUBMISSION', FIELD.width / 2, 64, 40, GOLD, 'center', true);
    text(`${champ.name} wins the duel.`, FIELD.width / 2, 96, 19, PALETTE.text, 'center');
    // The tableau on the arena stage: the champion standing dominant with her
    // portrait's confidence, the challenger kneeling before her.
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(champ, 'confident', battle.phase2 ? 'queen' : 'normal'), 56, 116, 132, 176);
    context.restore();
    gildedFrame(56, 116, 132, 176, champ.colors.accent);
    drawFighterSprite(champ, 560, 128, 170, 255, true, Math.sin(view.time * 2.2) * 2, 0, 0, 'stand', battle.phase2 ? 'queen' : 'normal');
    drawFighterSprite(PLAYER_CHAMP, 330, 196, 150, 225, false, 0, 0, 0, 'kneel');
    // Her verdict and the submission scene, in a panel along the bottom.
    panel(70, 404, 820, 96);
    text(`“${champ.lose.replace(/^[^:]+: /, '').replace(/^"|"$/g, '')}”`, FIELD.width / 2, 432, 16, GOLD, 'center');
    const words = champ.submit.split(' ');
    let line = '';
    let y = 460;
    context.font = font(15);
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (context.measureText(test).width > 780 && line) {
        text(line, FIELD.width / 2, y, 15, PALETTE.text, 'center');
        line = word;
        y += 22;
      } else line = test;
    }
    if (line) text(line, FIELD.width / 2, y, 15, PALETTE.text, 'center');
    text(`Credits left: ${view.state.credits}`, FIELD.width - 70, 386, 16, GOLD, 'right', true);
    text('SPACE / click — ' + (view.state.credits > 0 ? 'challenge her again' : 'see the result'), FIELD.width / 2, 524, 16, PALETTE.text, 'center');
  }

  function drawResults(view) {
    const battle = view.state.battle;
    const champ = battle.champ;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    text('RUNG CLEAR!', FIELD.width / 2, 90, 40, GOLD, 'center', true);
    text(`${champ.name} yields — ${champ.win}`, FIELD.width / 2, 126, 17, PALETTE.text, 'center');
    // The victory tableau flanks the score panel: Ren standing, the champion kneeling.
    drawFighterSprite(PLAYER_CHAMP, 56, 168, 130, 195, false, Math.sin(view.time * 2.2) * 2, 0, 0, 'stand');
    drawFighterSprite(champ, 774, 190, 130, 195, true, 0, 0, 0, 'kneel', battle.phase2 ? 'queen' : 'normal');
    panel(230, 160, 500, 210);
    let y = 200;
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
    drawArenaBackdrop(view.time);
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(CHAMPIONS[5], 'defeated', 'queen'), FIELD.width / 2 - 120, 60, 240, 320);
    context.restore();
    text('THE QUEEN YIELDS', FIELD.width / 2, 430, 36, GOLD, 'center', true);
    text('Ren stands alone at the top of the ladder. The arena is his — and the Mistress, for once, bows first.', FIELD.width / 2, 462, 16, PALETTE.text, 'center');
    text(finalLabel(view.state.score), FIELD.width / 2, 496, 22, PALETTE.text, 'center', true);
    text(`Turns taken: ${view.state.turns} · Credits left: ${view.state.credits}`, FIELD.width / 2, 518, 14, PALETTE.muted, 'center');
    drawRankBadge(view.state, 852, 120);
    text('SPACE / click — back to title', FIELD.width / 2, 536, 15, PALETTE.muted, 'center');
  }

  function drawOver(view) {
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    text('GAME OVER', FIELD.width / 2, 200, 52, PALETTE.crimson, 'center', true);
    text('The credits are spent. The arena keeps its queens — this time.', FIELD.width / 2, 250, 18, PALETTE.muted, 'center');
    text(finalLabel(view.state.score), FIELD.width / 2, 310, 28, PALETTE.text, 'center', true);
    text(bestLabel(view.best), FIELD.width / 2, 350, 20, GOLD, 'center', true);
    text(`You reached rung ${Math.min(view.state.rung + 1, CHAMPIONS.length)} of ${CHAMPIONS.length}.`, FIELD.width / 2, 388, 17, PALETTE.text, 'center');
    text(`Turns taken: ${view.state.turns}`, FIELD.width / 2, 414, 14, PALETTE.muted, 'center');
    drawRankBadge(view.state, 852, 130);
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
      case SCREEN_DIALOGUE:
        drawDialogue(view);
        break;
      case SCREEN_VS:
        drawVs(view);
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
