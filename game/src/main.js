// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is there.
// The game moves between title, how-to, gallery, dialogue, battle, paused, submission,
// results, game over and the final victory screen.
//
// ?seed=N fixes the duel pattern. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, CHAMPIONS, GALLERY_KEY, INTRO_LINES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { EVENT_CRIT, EVENT_GUARD, EVENT_HIT, EVENT_LOSE, EVENT_PROVOKE, EVENT_SPECIAL, EVENT_WIN, availableItems, createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_GALLERY, ACTION_HOWTO, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_DIALOGUE, SCREEN_GALLERY, SCREEN_HOWTO, SCREEN_INTRO, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_SUBMISSION, SCREEN_TITLE, SCREEN_VS, SCREEN_WIN } from './render.js';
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
    if (Array.isArray(saved)) return CHAMPIONS.map((_, i) => saved[i] === true);
  } catch {
    // A corrupt save is the same as no save.
  }
  return CHAMPIONS.map(() => false);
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
    renderer.draw({ screen: scene.screen, state: world.state, best: scene.best, time: 0.4, dialogue: scene.dialogue || null, introIndex: scene.introIndex || 0, vsChamp: scene.vsChamp || null, pointer: { x: -1, y: -1 } });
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
    if (events & EVENT_WIN) {
      audio.sfx.fanfare();
      for (let i = 0; i < CHAMPIONS.length; i += 1) savedGallery[i] = world.state.gallery[i];
      saveGallery();
    }
    if (events & EVENT_LOSE) {
      audio.sfx.defeat();
      world.spendCredit();
    }
  }

  function enterDialogue() {
    dialogueIndex = 0;
    screen = SCREEN_DIALOGUE;
    const champ = CHAMPIONS[world.state.rung];
    announce(`${champ.name}, ${champ.title}.`);
  }

  function startRun() {
    resetRun();
    world.startBattle(0);
    introIndex = 0;
    screen = SCREEN_INTRO;
    announce('The golden invitation. The ladder awaits. Eight queens, one challenger.');
  }

  function advanceIntro() {
    introIndex += 1;
    if (introIndex >= INTRO_LINES.length) {
      enterDialogue();
    }
  }

  function advanceDialogue() {
    const champ = CHAMPIONS[world.state.rung];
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
        startRun();
      } else if (actions & ACTION_HOWTO) screen = SCREEN_HOWTO;
      else if (actions & ACTION_GALLERY) screen = SCREEN_GALLERY;
      return;
    }
    if (screen === SCREEN_HOWTO || screen === SCREEN_GALLERY) {
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        screen = SCREEN_TITLE;
      }
      return;
    }
    if (screen === SCREEN_INTRO) {
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        advanceIntro();
      }
      return;
    }
    if (screen === SCREEN_DIALOGUE) {
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        advanceDialogue();
      }
      return;
    }
    if (screen === SCREEN_VS) {
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        screen = SCREEN_PLAY;
        announce(`Duel with ${CHAMPIONS[world.state.rung].name}. Pick a command.`);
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
          for (const r of renderer.itemRects()) {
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
        if (world.state.credits > 0) {
          world.startBattle(world.state.rung);
          screen = SCREEN_PLAY;
          announce('The duel begins again.');
        } else {
          screen = SCREEN_OVER;
          announce(`Game over. Score ${world.state.score}. Best ${best}.`);
        }
      }
      return;
    }
    if (screen === SCREEN_RESULTS) {
      if (actions & ACTION_CONFIRM) {
        audio.sfx.click();
        world.advanceRung();
        if (world.state.rung >= CHAMPIONS.length) {
          screen = SCREEN_WIN;
          announce(`The Queen yields. Final score ${world.state.score}.`);
        } else {
          world.startBattle(world.state.rung);
          enterDialogue();
        }
      }
      return;
    }
    if (screen === SCREEN_WIN || screen === SCREEN_OVER) {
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
      vsChamp: screen === SCREEN_VS ? CHAMPIONS[world.state.rung] : null,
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
    return `${screen}|rung:${world.state.rung}|credits:${world.state.credits}|score:${world.state.score}|phase:${b ? b.phase : '-'}|result:${b ? b.result : '-'}|hp:${b ? b.playerHp : '-'}|ehp:${b ? b.enemyHp : '-'}|pstag:${b ? b.playerStagger : '-'}|estag:${b ? b.enemyStagger : '-'}|crowd:${b ? b.crowd : '-'}|decree:${b && b.decree ? b.decree.id : '-'}|qte:${b && b.qte ? b.qte.kind : '-'}|trick:${b ? b.trickFired : '-'}|phase2:${b ? b.phase2 : '-'}|pouch:${3 - world.state.pouchUsed}|items:${3 - world.state.itemsUsedRun}|rank:${b && b.rank ? b.rank : '-'}`;
  };
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
