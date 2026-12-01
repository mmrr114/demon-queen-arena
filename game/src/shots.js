// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world, steered by a simple autopilot, so the frame is what a short game really
// looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Step the world until a battle is waiting for a command or has finished. */
function untilSettled(world, maxSteps) {
  for (let index = 0; index < maxSteps; index += 1) {
    const battle = world.state.battle;
    if (!battle) return;
    if (battle.phase === 'choose' || battle.phase === 'aftermath') return;
    world.step(STEP);
  }
}

/** Play one full turn: pick a command, lock the timing bar at `distance` from the sweet spot. */
function playTurn(world, command, distance) {
  const battle = world.state.battle;
  if (!battle || battle.phase !== 'choose') return;
  world.chooseCommand(command);
  if (world.state.battle.phase === 'timing') world.lockTiming(distance);
  untilSettled(world, 600);
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'play') {
    // Win the first rung with perfect-timed strikes, then open the second duel, trade a
    // couple of turns (her stagger gauge is filling, the crowd is warming up), and freeze
    // the frame on Ren's special-move cut-in: banner, gilded portrait and all.
    world.startBattle(0);
    let turns = 0;
    while (!world.state.battle.result && turns < 40) {
      playTurn(world, 'strike', 0);
      turns += 1;
    }
    world.advanceRung();
    world.startBattle(1);
    playTurn(world, 'strike', 0);
    playTurn(world, 'guard', 0);
    world.chooseCommand('special');
    if (world.state.battle.phase === 'timing') world.lockTiming(0);
    // Advance into the cut-in until the banner has slid fully in, then freeze it there.
    for (let index = 0; index < 20; index += 1) world.step(STEP);
    world.state.battle.shake = 0;
    return { screen: SCREEN_PLAY, best: world.state.score };
  }

  // End: win the first rung (so the frame carries a real score), then a hopeless challenger
  // who only ever provokes, timing everything late, until the credits run out. The frame is
  // the game-over screen with a final score.
  world.startBattle(0);
  let turns = 0;
  while (!world.state.battle.result && turns < 40) {
    playTurn(world, 'strike', 0);
    turns += 1;
  }
  world.advanceRung();
  world.startBattle(1);
  turns = 0;
  while (world.state.credits > 0 && turns < 400) {
    const battle = world.state.battle;
    if (battle.result === 'win') {
      world.advanceRung();
      world.startBattle(world.state.rung);
      continue;
    }
    if (battle.result === 'lose') {
      world.spendCredit();
      if (world.state.credits <= 0) break;
      world.startBattle(world.state.rung);
      continue;
    }
    if (battle.phase === 'choose') {
      world.chooseCommand('provoke');
      turns += 1;
    } else if (battle.phase === 'timing') {
      world.lockTiming(1);
    } else {
      world.step(STEP);
    }
  }
  return { screen: SCREEN_OVER, best: world.state.score };
}
