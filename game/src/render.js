// Drawing only: the world's state and the current screen in, pixels out. The 960x540
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Pixel-art sprites are drawn with smoothing off; text that holds a number is rebuilt
// only when the number changes, so a frame allocates nothing.
import { CHAMPIONS, COMMANDS, FIELD, FONT, HOWTO, PALETTE, PLAYER, SP_COST } from './config.js';
import { availableCommands } from './world.js';
import { PLAYER_CHAMP, getFighter, getPortrait, getPoster } from './sprites.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_HOWTO = 'howto';
export const SCREEN_GALLERY = 'gallery';
export const SCREEN_DIALOGUE = 'dialogue';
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

  function drawArenaBackdrop(time) {
    // Deep purple hall, pillars, a crowd of silhouettes and a lit floor.
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.arena);
    const glow = context.createRadialGradient(480, 180, 40, 480, 180, 420);
    glow.addColorStop(0, 'rgba(201,162,39,0.20)');
    glow.addColorStop(1, 'rgba(201,162,39,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (let i = 0; i < 6; i += 1) {
      const x = 60 + i * 170;
      rect(x, 40, 34, 300, '#241428');
      rect(x - 6, 36, 46, 10, '#2f1a36');
    }
    // The crowd: rows of bobbing heads.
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

  function drawFighterSprite(champ, x, y, w, h, flip, bob, lunge, flash) {
    const img = getFighter(champ);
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
    drawArenaBackdrop(time);
    // A throne silhouette behind the title.
    context.fillStyle = '#1c0f22';
    context.fillRect(400, 90, 160, 190);
    context.fillStyle = GOLD;
    context.fillRect(430, 76, 100, 10);
    for (let i = 0; i < 3; i += 1) context.fillRect(438 + i * 32, 58, 8, 20);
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
    text('SPACE — climb the ladder      H — how to play      G — gallery', FIELD.width / 2, 470, 17, PALETTE.text, 'center');
    if (best > 0) text(bestLabel(best), FIELD.width / 2, 500, 17, GOLD, 'center', true);
    text('All characters are adults. No explicit content — dominance by wit, posture and ritual.', FIELD.width / 2, 524, 13, PALETTE.muted, 'center');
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
    text(`${champ.name} — ${champ.title}`, 340, 110, 24, GOLD, 'left', true);
    text(champ.epithet, 340, 140, 16, PALETTE.muted, 'left');
    text(`HP ${champ.hp}   ·   Special: ${champ.specialName}`, 340, 172, 16, PALETTE.text, 'left');
    const desc = champ.id === 'mistress'
      ? 'The elegant proprietor of the arena. Something about her smile does not add up.'
      : 'A queen of the arena, waiting at her rung of the ladder.';
    text(desc, 340, 210, 16, PALETTE.muted, 'left');
    drawDialogueBox(champ.name, lineText);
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
    drawArenaBackdrop(time);
    drawHud(state, SCREEN_PLAY);
    if (!battle) {
      context.restore();
      return;
    }
    const champ = battle.champ;
    // HP bars.
    drawBar(24, 66, 340, 18, battle.playerHp / PLAYER.maxHp, PALETTE.hpPlayer, '#1c0f22', `REN  ${battle.playerHp}/${PLAYER.maxHp}`);
    drawBar(FIELD.width - 364, 66, 340, 18, battle.enemyHp / champ.hp, PALETTE.hpEnemy, '#1c0f22', `${champ.name.toUpperCase()}  ${battle.enemyHp}/${champ.hp}`);
    // SP gauge.
    drawBar(24, 108, 340, 10, battle.playerSp / PLAYER.spMax, PALETTE.sp, '#1c0f22', `SP ${Math.floor(battle.playerSp)} / ${PLAYER.spMax}`);
    drawBar(FIELD.width - 364, 108, 340, 10, battle.enemySp / PLAYER.spMax, PALETTE.sp, '#1c0f22', `SP ${Math.floor(battle.enemySp)}`);
    // Fighters: idle bob, lunge on resolve, flash when hit.
    const bobP = Math.sin(time * 3) * 3;
    const bobE = Math.sin(time * 3 + 1.4) * 3;
    const lunging = battle.phase === 'resolve' || battle.phase === 'cutin';
    const playerLunge = lunging && (battle.playerMove === 'strike' || battle.playerMove === 'special') ? 26 : 0;
    const enemyLunge = lunging && (battle.enemyMove === 'strike' || battle.enemyMove === 'special') ? -26 : 0;
    const playerFlash = battle.phase === 'resolve' && battle.outcome !== 'win' && battle.outcome !== 'counter' ? battle.anim * 2 : 0;
    const enemyFlash = battle.phase === 'resolve' && (battle.outcome === 'win' || battle.outcome === 'counter' || battle.outcome === 'trade' || battle.outcome === 'clash') ? battle.anim * 2 : 0;
    drawFighterSprite(PLAYER_CHAMP, 170, 250, 150, 225, false, bobP, playerLunge, playerFlash);
    drawFighterSprite(champ, 640, 250, 150, 225, true, bobE, enemyLunge, enemyFlash);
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
      text(`“${battle.midLine}”`, FIELD.width / 2, 160, 16, GOLD, 'center');
    }
    // Command bar.
    const rects = commandRects();
    const cmds = availableCommands(battle);
    const pointer = view.pointer || { x: -1, y: -1 };
    for (let i = 0; i < rects.length; i += 1) {
      const r = rects[i];
      const cmd = cmds[i];
      const hovered = pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h;
      const active = battle.phase === 'choose';
      const bg = !active || cmd.disabled ? '#2a1a30' : hovered ? '#3d2346' : PALETTE.panel;
      rect(r.x, r.y, r.w, r.h, bg);
      context.strokeStyle = cmd.disabled ? '#4a3550' : GOLD;
      context.lineWidth = 2;
      context.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      text(`${cmd.key}  ${cmd.name}`, r.x + r.w / 2, r.y + 28, 19, cmd.disabled ? '#6b5a70' : PALETTE.text, 'center', true);
      text(cmd.id === 'special' ? `35 SP` : cmd.hint, r.x + r.w / 2, r.y + 50, 11, PALETTE.muted, 'center');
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
    // Special-move cut-in banner.
    if (battle.cutin && battle.phase === 'cutin') {
      const c = battle.cutin;
      const slide = Math.min(1, c.t * 4);
      const bannerY = 150;
      const bannerX = (1 - slide) * -FIELD.width;
      context.save();
      context.translate(bannerX, 0);
      rect(0, bannerY, FIELD.width, 84, c.player ? '#12324a' : '#3d0f2a');
      rect(0, bannerY, FIELD.width, 4, GOLD);
      rect(0, bannerY + 80, FIELD.width, 4, GOLD);
      context.imageSmoothingEnabled = false;
      context.drawImage(getPortrait(c.player ? PLAYER_CHAMP : champ), 30, bannerY - 30, 90, 120);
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
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(getPortrait(champ), 60, 60, 240, 320);
    context.restore();
    text('SUBMISSION', FIELD.width / 2, 90, 40, GOLD, 'center', true);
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

  function drawResults(view) {
    const battle = view.state.battle;
    const champ = battle.champ;
    rect(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    drawArenaBackdrop(view.time);
    text('RUNG CLEAR!', FIELD.width / 2, 90, 40, GOLD, 'center', true);
    text(`${champ.name} yields — ${champ.win}`, FIELD.width / 2, 126, 17, PALETTE.text, 'center');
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
    context.drawImage(getPortrait(CHAMPIONS[5]), FIELD.width / 2 - 120, 60, 240, 320);
    context.restore();
    text('THE QUEEN YIELDS', FIELD.width / 2, 430, 36, GOLD, 'center', true);
    text('Ren stands alone at the top of the ladder. The arena is his — and the Mistress, for once, bows first.', FIELD.width / 2, 462, 16, PALETTE.text, 'center');
    text(finalLabel(view.state.score), FIELD.width / 2, 496, 22, PALETTE.text, 'center', true);
    text('SPACE / click — back to title', FIELD.width / 2, 524, 15, PALETTE.muted, 'center');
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
      case SCREEN_DIALOGUE:
        drawDialogue(view);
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

  return { draw, toLogical, commandRects, resize };
}
