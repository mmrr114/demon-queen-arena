// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world, steered by a simple autopilot, so the frame is what a short game really
// looks like and the same seed always gives the same frame. The staged meta (Valor, growth,
// affinity) is scripted so the screenshots are deterministic.
import { CHAMPIONS, STEP } from './config.js';
import { SCREEN_ENDING, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** The scripted meta state the screenshots stage from: a Ren two runs in. */
function scriptMeta(world) {
  const meta = world.state.meta;
  meta.valor = 340;
  meta.highestFloor = 3;
  meta.runs = 2;
  meta.upgrades = { power: 2, guard: 2, vitality: 3, spirit: 1, technique: 1 };
  meta.skills = ['spSurge'];
  meta.affinity = { mira: 30, selene: 15 };
  meta.intel = [];
  meta.unlockedPouch = ['moonpetal'];
  meta.equipment = ['charmVitality'];
  meta.shopOwned = { pouchPlus: 1 };
  meta.shopSpent = 220;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // Start: the tower title, with every champion's portrait unveiled and a scripted
    // meta (Valor, highest floor, affinity) so the title's meta line shows.
    world.state.gallery = CHAMPIONS.map(() => true);
    scriptMeta(world);
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'play') {
    // The head maid's duel, frozen at her finisher QTE: script a grown Ren who has
    // cleared the tower and beaten Colette, open the audience, and drive Seraphine's
    // duel until her finisher opens — the frame shows the red-bordered finisher
    // counter modal, the tidy HUD and the fixed deck. The driver never counters a
    // finisher QTE: it steps once when one is telegraphed, then leaves it open.
    scriptMeta(world);
    world.state.meta.towerCleared = true;
    world.state.meta.coletteBeaten = true;
    world.state.meta.skills = ['spSurge', 'queensBane', 'roseStep'];
    world.startHeadMaidDuel();
    const maidBattle = world.state.battle;
    maidBattle.enemyHp = Math.floor(maidBattle.champ.hp * 0.24);
    let guard = 0;
    while (guard < 200) {
      guard += 1;
      const battle = world.state.battle;
      if (!battle || battle.result) break;
      if (battle.phase === 'qte') {
        if (battle.qte && battle.qte.kind === 'finisher') break;
        world.lockQte(0);
        continue;
      }
      if (battle.phase === 'choose') {
        if (battle.finisherArmed) {
          // Step once so the telegraphed finisher fires, then leave the QTE open.
          world.step(STEP);
          continue;
        }
        if (battle.playerHp < 35 && world.state.itemsUsedRun < world.state.arenaPerRun && !battle.itemsUsedDuel.includes('drink')) {
          world.chooseCommand('items');
          world.useItem('drink');
          continue;
        }
        world.chooseCommand(battle.playerSp >= 35 ? 'special' : 'strike');
        if (world.state.battle.phase === 'timing') world.lockTiming(0);
        continue;
      }
      if (battle.phase === 'timing') {
        world.lockTiming(0);
        continue;
      }
      world.step(STEP);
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

  // End: the hidden ending — the Fated One. Script the meta that earns it (tower
  // cleared, head maid beaten, intel on the Queen) and evaluate it for real.
  scriptMeta(world);
  world.state.meta.towerCleared = true;
  world.state.meta.coletteBeaten = true;
  world.state.meta.maidBeaten = true;
  world.state.meta.revelationSeen = true;
  world.state.meta.intel = ['mistress'];
  const ending = world.evaluateEnding();
  world.recordEnding(ending.id);
  return { screen: SCREEN_ENDING, best: world.state.score, ending: world.endingText(ending) };
}
