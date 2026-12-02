// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is there.
// The game moves between title, how-to, gallery, the Salon hub, growth, shop, sparring,
// intro, dialogue, VS, battle, paused, submission, settlement, results, ending and the
// final victory screen.
//
// A run climbs the Queen's Tower and ends on defeat or a clear; the run settles into
// Valor, spent in the Salon on growth, skills, affinity sparring and Colette's shop.
// A tower clear earns one of three endings (hidden > romance > normal), shown on the
// ending screen and recorded in the gallery.
//
// ?seed=N fixes the duel pattern. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, CHAMPIONS, COLETTE, GALLERY_KEY, HEADMAID, INTRO_LINES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { EVENT_CRIT, EVENT_FINISHER, EVENT_GUARD, EVENT_HIT, EVENT_LOSE, EVENT_PROVOKE, EVENT_SPECIAL, EVENT_WIN, availableItems, createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_GALLERY, ACTION_HOWTO, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_DIALOGUE, SCREEN_ENDING, SCREEN_GALLERY, SCREEN_GROWTH, SCREEN_HOWTO, SCREEN_INTRO, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_SALON, SCREEN_SETTLEMENT, SCREEN_SHOP, SCREEN_SPAR, SCREEN_SUBMISSION, SCREEN_TITLE, SCREEN_VS } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** How long the victory / submission beat plays before the screen changes. */
const AFTERMATH_SECONDS = 1.4;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function readGallery() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(GALLERY_KEY) ?? '[]');
    if (Array.isArray(saved)) return [...CHAMPIONS, COLETTE, HEADMAID].map((_, i) => saved[i] === true);
  } catch {
    // A corrupt save is the same as no save.
  }
  return [...CHAMPIONS, COLETTE, HEADMAID].map(() => false);
}

function saveGallery() {
  try {
    window.localStorage.setItem(GALLERY_KEY, JSON.stringify(world.state.gallery));
  } catch {
    // Storage can be off: the gallery then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw({
      screen: scene.screen,
      state: world.state,
      best: scene.best,
      time: 0.4,
      dialogue: scene.dialogue || null,
      introIndex: scene.introIndex || 0,
      vsChamp: scene.vsChamp || null,
      settlement: scene.settlement || null,
      ending: scene.ending || null,
      codex: world.codexEntries(),
      galleryMode: 'posters',
      pointer: { x: -1, y: -1 },
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let time = 0;
  let dialogueIndex = 0;
  let introIndex = 0;
  let muted = false;
  /** The champion of the current dialogue / VS / duel (tower, sparring or Colette). */
  let currentChamp = CHAMPIONS[0];
  /** Where the gallery returns to: the title or the Salon. */
  let galleryReturn = SCREEN_TITLE;
  /** The gallery's current tab: posters, codex or endings. */
  let galleryMode = 'posters';
  /** The ending being shown on the ending screen (null outside it). */
  let currentEnding = null;
  /** Transient messages on the growth / shop / sparring screens. */
  let growthMsg = '';
  let shopMsg = '';
  let sparMsg = '';
  /** The affinity result of the last sparring duel, shown on the sparring screen. */
  let sparResult = null;

  // The gallery outlives a run: restore it after every reset.
  const savedGallery = readGallery();
  function resetRun() {
    world.reset();
    world.state.gallery = savedGallery.slice();
  }
  resetRun();

  function announce(message) {
    status.textContent = message;
  }

  function handleEvents(events) {
    if (!events) return;
    if (events & EVENT_CRIT) audio.sfx.crit();
    else if (events & EVENT_HIT) audio.sfx.hit();
    if (events & EVENT_GUARD) audio.sfx.guard();
    if (events & EVENT_SPECIAL) audio.sfx.special();
    if (events & EVENT_PROVOKE) audio.sfx.provoke();
    if (events & EVENT_FINISHER) audio.sfx.special();
    if (events & EVENT_WIN) {
      audio.sfx.fanfare();
      for (let i = 0; i < CHAMPIONS.length + 2; i += 1) savedGallery[i] = world.state.gallery[i];
      saveGallery();
    }
    if (events & EVENT_LOSE) {
      audio.sfx.defeat();
    }
  }

  function enterDialogue() {
    dialogueIndex = 0;
    screen = SCREEN_DIALOGUE;
    const battle = world.state.battle;
    currentChamp = battle ? battle.champ : CHAMPIONS[world.state.rung];
    announce(`${currentChamp.name}, ${currentChamp.title}.`);
  }

  function startClimb() {
    world.startRun();
    sparResult = null;
    if (world.state.meta.runs === 0) {
      introIndex = 0;
      screen = SCREEN_INTRO;
      announce('The golden invitation. The tower awaits. Eight queens, one challenger.');
    } else {
      world.startBattle(0);
      enterDialogue();
    }
  }

  function advanceIntro() {
    introIndex += 1;
    if (introIndex >= INTRO_LINES.length) {
      world.startBattle(0);
      enterDialogue();
    }
  }

  function advanceDialogue() {
    const champ = currentChamp;
    dialogueIndex += 1;
    if (dialogueIndex >= champ.intro.length) {
      screen = SCREEN_VS;
      announce(`Versus ${champ.name}.`);
    }
  }

  function afterDuel() {
    const battle = world.state.battle;
    if (!battle || battle.phase !== 'aftermath' || battle.anim < AFTERMATH_SECONDS) return;
    if (battle.result === 'win') {
      if (world.state.score > best) {
        best = world.state.score;
        saveBest(best);
      }
      screen = SCREEN_RESULTS;
    } else {
      if (world.state.score > best) {
        best = world.state.score;
        saveBest(best);
      }
      screen = SCREEN_SUBMISSION;
    }
  }

  function enterSalon() {
    screen = SCREEN_SALON;
    announce(`The Salon. Valor ${world.state.meta.valor}. Climb, spar, grow, or shop.`);
  }

  /** Record a finished sparring duel's affinity, for the sparring screen to show. */
  function finishSpar() {
    const battle = world.state.battle;
    if (!battle || !battle.spar) return;
    const result = world.recordAffinity(battle.champ.id, battle.result === 'win', battle.duelBreaks, battle.duelCrits);
    sparResult = { champ: battle.champ, ...result };
    const granted = result.granted.map((g) => g.label).join(' — ');
    sparMsg = granted
      ? `${battle.champ.name}: affinity ${result.total} (+${result.gained}). ${granted}.`
      : `${battle.champ.name}: affinity ${result.total} (+${result.gained}).`;
  }

  function clickRects(rects, click) {
    if (!click) return null;
    const logical = renderer.toLogical(click.x, click.y);
    for (const r of rects) {
      if (r.enabled === false) continue;
      if (logical.x >= r.x && logical.x <= r.x + r.w && logical.y >= r.y && logical.y <= r.y + r.h) {
        return r.id;
      }
    }
    return null;
  }

  function handleActions() {
    const actions = input.takeActions();
    const command = input.takeCommand();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) {
      muted = !muted;
      audio.setEnabled(!muted);
    }
    if (actions & (ACTION_CONFIRM | ACTION_PAUSE | ACTION_GALLERY | ACTION_HOWTO)) audio.unlock();

    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        const meta = world.state.meta;
        if (meta.runs === 0 && meta.valor === 0 && meta.highestFloor === 0) startClimb();
        else enterSalon();
      } else if (actions & ACTION_HOWTO) screen = SCREEN_HOWTO;
      else if (actions & ACTION_GALLERY) {
        galleryReturn = SCREEN_TITLE;
        screen = SCREEN_GALLERY;
      }
      return;
    }
    if (screen === SCREEN_HOWTO) {
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        screen = SCREEN_TITLE;
      }
      return;
    }
    if (screen === SCREEN_GALLERY) {
      const picked = click ? clickRects(renderer.galleryTabRects(), click) : null;
      if (picked) {
        audio.sfx.click();
        galleryMode = picked;
        return;
      }
      if (click) return;
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        screen = galleryReturn;
      }
      return;
    }
    if (screen === SCREEN_SALON) {
      // A click and a keypress both raise ACTION_CONFIRM: handle the click first,
      // so clicking a button never also triggers the confirm-key action.
      const picked = click
        ? clickRects(renderer.salonRects(world.state), click)
        : (command === 'strike' ? 'climb'
          : command === 'special' ? 'spar'
            : command === 'guard' ? 'growth'
              : command === 'provoke' ? 'shop'
                : command === 'items' ? 'gallery' : null);
      if (picked) {
        audio.sfx.click();
        if (picked === 'climb') startClimb();
        else if (picked === 'spar') {
          sparMsg = sparResult ? sparMsg : '';
          screen = SCREEN_SPAR;
        } else if (picked === 'growth') {
          growthMsg = '';
          screen = SCREEN_GROWTH;
        } else if (picked === 'shop') {
          shopMsg = '';
          screen = SCREEN_SHOP;
        } else if (picked === 'gallery') {
          galleryReturn = SCREEN_SALON;
          screen = SCREEN_GALLERY;
        } else if (picked === 'audience') {
          if (world.startHeadMaidDuel()) {
            sparResult = null;
            enterDialogue();
          }
        }
        return;
      }
      if (click) return;
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        startClimb();
      }
      return;
    }
    if (screen === SCREEN_GROWTH) {
      const picked = click ? clickRects(renderer.growthRects(), click) : null;
      if (picked) {
        if (picked === 'back') {
          audio.sfx.click();
          enterSalon();
          return;
        }
        if (picked.startsWith('up:')) {
          const id = picked.slice(3);
          if (world.buyUpgrade(id)) {
            audio.sfx.click();
            growthMsg = `${id} strengthened. Valor ${world.state.meta.valor}.`;
          } else {
            growthMsg = 'Not enough Valor — or already at the cap.';
          }
        } else if (picked.startsWith('skill:')) {
          const id = picked.slice(6);
          if (world.buySkill(id)) {
            audio.sfx.click();
            growthMsg = `Skill learned. Valor ${world.state.meta.valor}.`;
          } else {
            growthMsg = 'That skill cannot be bought — earn it, or save more Valor.';
          }
        }
        return;
      }
      if (click) return;
      if (actions & (ACTION_CONFIRM | ACTION_PAUSE)) {
        audio.sfx.click();
        enterSalon();
      }
      return;
    }
    if (screen === SCREEN_SHOP) {
      const picked = click ? clickRects(renderer.shopRects(world.state), click) : null;
      if (picked) {
        if (picked === 'challenge') {
          audio.sfx.click();
          world.startColetteDuel();
          sparResult = null;
          enterDialogue();
          return;
        }
        if (picked.startsWith('shop:')) {
          const id = picked.slice(5);
          const result = world.buyShop(id);
          if (result.ok) {
            audio.sfx.click();
            shopMsg = `Bought for ${result.price} Valor. Spent at the counter: ${world.state.meta.shopSpent}.`;
          } else {
            shopMsg = `Colette shakes her head: ${result.reason}.`;
          }
        }
        return;
      }
      if (click) return;
      if (actions & (ACTION_CONFIRM | ACTION_PAUSE)) {
        audio.sfx.click();
        enterSalon();
      }
      return;
    }
    if (screen === SCREEN_SPAR) {
      const picked = click ? clickRects(renderer.sparRects(world.state), click) : null;
      if (picked && picked.startsWith('spar:')) {
        const id = picked.slice(5);
        if (world.startSpar(id)) {
          audio.sfx.click();
          sparResult = null;
          sparMsg = '';
          enterDialogue();
        }
        return;
      }
      if (click) return;
      if (actions & (ACTION_CONFIRM | ACTION_PAUSE)) {
        audio.sfx.click();
        enterSalon();
      }
      return;
    }
    if (screen === SCREEN_SETTLEMENT) {
      const picked = clickRects(renderer.settlementRects(), click);
      if (actions & ACTION_CONFIRM || picked === 'continue') {
        audio.sfx.click();
        enterSalon();
      }
      return;
    }
    if (screen === SCREEN_INTRO) {
      // P / ESC skips the whole intro: a judge reaches the first duel in seconds.
      if (actions & ACTION_PAUSE) {
        audio.sfx.click();
        world.startBattle(0);
        enterDialogue();
      } else if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        advanceIntro();
      }
      return;
    }
    if (screen === SCREEN_DIALOGUE) {
      // P / ESC skips the taunt and goes straight to the VS splash.
      if (actions & ACTION_PAUSE) {
        audio.sfx.click();
        screen = SCREEN_VS;
        announce(`Versus ${currentChamp.name}.`);
      } else if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        advanceDialogue();
      }
      return;
    }
    if (screen === SCREEN_VS) {
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        screen = SCREEN_PLAY;
        announce(`Duel with ${currentChamp.name}. Pick a command.`);
      }
      return;
    }
    if (screen === SCREEN_PLAY) {
      const battle = world.state.battle;
      if (!battle) return;
      // The item menu: P / ESC closes it, clicks pick an item, 5 toggles it.
      if (battle.itemMenu) {
        if (actions & ACTION_PAUSE) {
          world.closeItemMenu();
          return;
        }
        if (command === 'items') {
          world.closeItemMenu();
          return;
        }
        if (click) {
          const logical = renderer.toLogical(click.x, click.y);
          const items = availableItems(world.state);
          for (const r of renderer.itemRects(items.length)) {
            if (logical.x >= r.x && logical.x <= r.x + r.w && logical.y >= r.y && logical.y <= r.y + r.h) {
              const item = items[r.index];
              if (item && !item.disabled) handleEvents(world.useItem(item.id));
              break;
            }
          }
        }
        return;
      }
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
        return;
      }
      if (battle.phase === 'timing') {
        if (actions & ACTION_CONFIRM) handleEvents(world.lockTiming());
        return;
      }
      if (battle.phase === 'qte') {
        if (actions & ACTION_CONFIRM) handleEvents(world.lockQte());
        else if (command === 'items') battle.itemMenu = true;
        return;
      }
      if (battle.phase === 'choose') {
        if (command) {
          handleEvents(world.chooseCommand(command));
          return;
        }
        if (click) {
          const logical = renderer.toLogical(click.x, click.y);
          for (const r of renderer.commandRects()) {
            if (logical.x >= r.x && logical.x <= r.x + r.w && logical.y >= r.y && logical.y <= r.y + r.h) {
              handleEvents(world.chooseCommand(r.id));
              break;
            }
          }
        }
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (screen === SCREEN_SUBMISSION) {
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        const battle = world.state.battle;
        if (battle && battle.spar) {
          finishSpar();
          screen = SCREEN_SPAR;
          announce('The spar is over. The Salon awaits.');
        } else if (battle && (battle.colette || battle.maid)) {
          // A hidden duel is not a run: no settlement, straight back to the Salon.
          screen = SCREEN_SALON;
          announce(battle.maid ? 'The Revelation is yours. The Salon awaits.' : 'Golden Tongue learned. The Salon awaits.');
        } else {
          world.settleRun(false);
          screen = SCREEN_SETTLEMENT;
          announce(`The run settles: +${world.state.settlement.total} Valor.`);
        }
      }
      return;
    }
    if (screen === SCREEN_RESULTS) {
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        const battle = world.state.battle;
        if (battle && battle.spar) {
          finishSpar();
          screen = SCREEN_SPAR;
          announce('The spar is over. The Salon awaits.');
        } else if (battle && battle.colette) {
          screen = SCREEN_SALON;
          announce('Golden Tongue learned. The Salon awaits.');
        } else if (battle && battle.maid) {
          screen = SCREEN_SALON;
          announce('The Revelation is yours. The Salon awaits.');
        } else if (world.state.rung >= CHAMPIONS.length - 1) {
          // The tower is cleared: which ending Ren earns, hidden > romance > normal.
          const ending = world.evaluateEnding();
          world.recordEnding(ending.id);
          currentEnding = world.endingText(ending);
          screen = SCREEN_ENDING;
          announce(`Ending — ${currentEnding.title}.`);
        } else {
          world.advanceRung();
          world.startBattle(world.state.rung);
          enterDialogue();
        }
      }
      return;
    }
    if (screen === SCREEN_ENDING) {
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        world.settleRun(true);
        screen = SCREEN_SETTLEMENT;
        announce(`The tower is cleared: +${world.state.settlement.total} Valor.`);
      }
      return;
    }
    if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        resetRun();
        screen = SCREEN_TITLE;
      }
    }
  }

  function step() {
    if (screen === SCREEN_PLAY) {
      handleEvents(world.step(STEP));
      afterDuel();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;
    time += dt;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const battle = world.state.battle;
    const champ = battle ? battle.champ : null;
    const dialogue = screen === SCREEN_DIALOGUE && champ
      ? { champ, text: champ.intro[Math.min(dialogueIndex, champ.intro.length - 1)] }
      : null;
    const pointer = input.pointer();
    const logicalPointer = pointer.x >= 0
      ? renderer.toLogical(pointer.x, pointer.y)
      : { x: -1, y: -1 };
    renderer.draw({
      screen,
      state: world.state,
      best,
      time,
      dialogue,
      introIndex,
      vsChamp: screen === SCREEN_VS ? currentChamp : null,
      settlement: world.state.settlement,
      ending: currentEnding,
      codex: world.codexEntries(),
      galleryMode,
      growthMsg,
      shopMsg,
      sparMsg,
      pointer: logicalPointer,
    });
  }

  // Leaving the tab pauses a running game rather than letting the timing bar run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Arena of the Demon Queen. Press Space or click to start.');
  // Read-only state dump for automated checks (screenshots, smoke tests).
  window.__dqState = () => {
    const b = world.state.battle;
    const m = world.state.meta;
    return `${screen}|rung:${world.state.rung}|score:${world.state.score}|phase:${b ? b.phase : '-'}|result:${b ? b.result : '-'}|hp:${b ? b.playerHp : '-'}|ehp:${b ? b.enemyHp : '-'}|pstag:${b ? b.playerStagger : '-'}|estag:${b ? b.enemyStagger : '-'}|crowd:${b ? b.crowd : '-'}|decree:${b && b.decree ? b.decree.id : '-'}|qte:${b && b.qte ? b.qte.kind : '-'}|tpos:${b && b.timing ? b.timing.pos.toFixed(3) : '-'}|qpos:${b && b.qte ? b.qte.pos.toFixed(3) : '-'}|trick:${b ? b.trickFired : '-'}|finisher:${b ? b.finisherFired : '-'}|phase2:${b ? b.phase2 : '-'}|pouch:${world.state.pouchCharges - world.state.pouchUsed}|items:${world.state.arenaPerRun - world.state.itemsUsedRun}|rank:${b && b.rank ? b.rank : '-'}|valor:${m.valor}|highest:${m.highestFloor}|runs:${m.runs}|aff:${Object.entries(m.affinity).map(([k, v]) => `${k}:${v}`).join(',')}|intel:${m.intel.join(',')}|shopSpent:${m.shopSpent}|colette:${m.coletteUnlocked ? 'unlocked' : 'locked'}|spar:${b ? !!b.spar : false}|maid:${m.maidBeaten ? 'beaten' : (m.towerCleared && m.coletteBeaten ? 'audience' : 'locked')}|towerCleared:${m.towerCleared}|endings:${Object.keys(m.endingsSeen).join(',') || '-'}`;
  };
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
