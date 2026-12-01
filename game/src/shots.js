// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world, steered by a simple autopilot, so the frame is what a short game really
// looks like and the same seed always gives the same frame.
import { CHAMPIONS, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

/** Step the world until the battle reaches one of the given phases, or finishes. */
function untilPhase(world, phases, maxSteps) {
  for (let index = 0; index < maxSteps; index += 1) {
    const battle = world.state.battle;
    if (!battle) return;
    if (phases.includes(battle.phase)) return;
    if (battle.phase === 'qte' && !phases.includes('qte')) {
      // An enemy Special or trick opened the Counter QTE: counter it perfectly and carry on.
      world.lockQte(0);
      continue;
    }
    world.step(STEP);
  }
}

/** Step the world until a battle is waiting for a command or has finished. */
function untilSettled(world, maxSteps) {
  untilPhase(world, ['choose', 'aftermath'], maxSteps);
}

/** Play one full turn: pick a command, lock the timing bar at `distance` from the sweet spot. */
function playTurn(world, command, distance) {
  const battle = world.state.battle;
  if (!battle || battle.phase !== 'choose') return;
  world.chooseCommand(command);
  if (world.state.battle.phase === 'timing') world.lockTiming(distance);
  untilSettled(world, 600);
}

/** Play one duel to its result with perfect timing. Returns true when Ren wins. */
function playDuelToWin(world) {
  let guard = 0;
  while (guard < 300) {
    guard += 1;
    const battle = world.state.battle;
    if (!battle) return false;
    if (battle.result === 'win') return true;
    if (battle.result === 'lose') return false;
    if (battle.phase === 'choose') {
      if (battle.playerHp < 35 && world.state.itemsUsedRun < 3 && !battle.itemsUsedDuel.includes('drink')) {
        world.chooseCommand('items');
        world.useItem('drink');
        continue;
      }
      if (battle.playerHp < 30 && world.state.pouchUsed < 3 && battle.weakened === 0) {
        world.chooseCommand('items');
        world.useItem('pellet');
        continue;
      }
      if (battle.playerSp >= 35) playTurn(world, 'special', 0);
      else playTurn(world, 'strike', 0);
    } else if (battle.phase === 'timing') {
      world.lockTiming(0);
    } else if (battle.phase === 'qte') {
      world.lockQte(0);
    } else {
      world.step(STEP);
    }
  }
  return false;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // Start: the polished title, with every champion's portrait unveiled.
    world.state.gallery = CHAMPIONS.map(() => true);
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'play') {
    // Win the first rung with perfect-timed strikes, then open the second duel and drive it
    // turn by turn until a Counter QTE opens (Selene's hidden-weapon trick, or her Special):
    // the frame shows the cut-in banner, the gold-zone QTE bar, and a live decree / stagger
    // / crowd HUD.
    world.startBattle(0);
    let turns = 0;
    while (!world.state.battle.result && turns < 40) {
      playTurn(world, 'strike', 0);
      turns += 1;
    }
    world.advanceRung();
    world.startBattle(1);
    let guard = 0;
    while (guard < 40) {
      guard += 1;
      const battle = world.state.battle;
      if (!battle || battle.result) break;
      if (battle.phase === 'choose') {
        world.chooseCommand('strike');
        if (world.state.battle.phase === 'timing') world.lockTiming(0);
      } else if (battle.phase === 'timing') {
        world.lockTiming(0);
      } else if (battle.phase === 'qte') {
        // Prefer the hidden-weapon trick QTE (it comes with full stagger/crowd HUD);
        // counter an early Special QTE and keep driving.
        if (battle.qte && battle.qte.kind === 'trick') break;
        if (guard >= 10) break;
        world.lockQte(0);
      } else {
        untilPhase(world, ['qte', 'choose', 'aftermath'], 600);
        continue;
      }
      untilPhase(world, ['qte', 'choose', 'aftermath'], 600);
      const settled = world.state.battle;
      if (settled && settled.phase === 'qte') {
        if (settled.qte && settled.qte.kind === 'trick') break;
        if (guard >= 10) break;
      }
    }
    // Freeze the QTE marker just inside the gold zone.
    const qteBattle = world.state.battle;
    if (qteBattle && qteBattle.qte) {
      let steps = 0;
      while (qteBattle.qte && qteBattle.qte.pos < 0.44 && steps < 120) {
        world.step(STEP);
        steps += 1;
      }
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }

  // End: climb the whole ladder with the autopilot. The frame is the final victory tableau
  // with the revealed Demon Queen — or, if the run falls short, the game-over screen.
  world.startBattle(0);
  let attempts = 0;
  while (world.state.rung < CHAMPIONS.length && attempts < 40) {
    attempts += 1;
    if (playDuelToWin(world)) {
      world.advanceRung();
      if (world.state.rung < CHAMPIONS.length) world.startBattle(world.state.rung);
    } else {
      world.spendCredit();
      if (world.state.credits <= 0) break;
      world.startBattle(world.state.rung);
    }
  }
  if (world.state.rung >= CHAMPIONS.length) {
    return { screen: SCREEN_WIN, best: world.state.score };
  }
  return { screen: SCREEN_OVER, best: world.state.score };
}
