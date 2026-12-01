// The game's rules and state, with no drawing and no browser in it: the ladder of champions,
// the turn-based command duel over a rock-paper-scissors core, the SP gauge, the timing bar,
// score, credits and the gallery. step() advances one fixed step and returns what happened as
// bit flags, so the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns (except log strings and damage floats).
import { CHAMPIONS, COMMANDS, CREDITS, FIELD, PLAYER, RPS, SCORE, SP_COST, TIMING } from './config.js';
import { weightedPick } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_CRIT = 2;
export const EVENT_GUARD = 4;
export const EVENT_SPECIAL = 8;
export const EVENT_PROVOKE = 16;
export const EVENT_WIN = 32;
export const EVENT_LOSE = 64;
export const EVENT_CUTIN = 128;

/** How long a resolution animation plays, in seconds. */
const RESOLVE_SECONDS = 0.85;
/** How long a special-move cut-in banner stays up, in seconds. */
const CUTIN_SECONDS = 1.1;
/** How long the victory / submission beat plays before the screen changes. */
const AFTERMATH_SECONDS = 1.4;

const PHASE_CHOOSE = 'choose';
const PHASE_TIMING = 'timing';
const PHASE_RESOLVE = 'resolve';
const PHASE_CUTIN = 'cutin';
const PHASE_AFTERMATH = 'aftermath';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function createWorld(random) {
  const state = {
    // Run state.
    rung: 0,
    score: 0,
    credits: CREDITS,
    // Timing accuracy across the run, for the score bonus.
    timingTotal: 0,
    timingGood: 0,
    timingPerfect: 0,
    // Gallery unlocks, one per champion, in ladder order.
    gallery: CHAMPIONS.map(() => false),
    // Battle state (null outside a battle).
    battle: null,
  };

  function newBattle(champ) {
    return {
      champ,
      playerHp: PLAYER.maxHp,
      enemyHp: champ.hp,
      playerSp: 40,
      enemySp: 30,
      turn: 0,
      phase: PHASE_CHOOSE,
      playerMove: null,
      enemyMove: null,
      outcome: null,
      timing: { pos: 0, locked: false, quality: 'ok', mult: 1 },
      anim: 0,
      cutin: null,
      log: [],
      floats: [],
      shake: 0,
      midShown: false,
      midLine: null,
      result: null,
      scoreGain: 0,
      scoreLines: [],
      lastPlayerMove: null,
    };
  }

  function reset() {
    state.rung = 0;
    state.score = 0;
    state.credits = CREDITS;
    state.timingTotal = 0;
    state.timingGood = 0;
    state.timingPerfect = 0;
    for (let i = 0; i < state.gallery.length; i += 1) state.gallery[i] = false;
    state.battle = null;
  }

  function startBattle(rung) {
    state.battle = newBattle(CHAMPIONS[rung]);
    state.battle.log.push(`${CHAMPIONS[rung].name} — ${CHAMPIONS[rung].title} — takes the stage.`);
    return state.battle;
  }

  function addFloat(battle, x, y, text, color) {
    if (battle.floats.length > 12) battle.floats.shift();
    battle.floats.push({ x, y, text, color, t: 0, life: 0.9 });
  }

  function playerAttackDamage(battle) {
    const base = battle.playerMove === 'special' ? PLAYER.special : PLAYER.strike;
    return Math.round(base * battle.timing.mult);
  }

  function enemyAttackDamage(battle) {
    return battle.enemyMove === 'special' ? battle.champ.special : battle.champ.strike;
  }

  /** The enemy's move: its weighted pattern, nudged by the last turn (a provoked champion strikes). */
  function pickEnemyMove(battle) {
    const weights = { ...battle.champ.ai };
    if (battle.lastPlayerMove === 'provoke') weights.strike = (weights.strike ?? 0) + 0.25;
    if (battle.enemySp < SP_COST.special) weights.special = 0;
    if (battle.enemyHp < battle.champ.hp * 0.3) weights.special = (weights.special ?? 0) + 0.1;
    return weightedPick(random, weights);
  }

  function timingQuality(distance) {
    if (distance <= TIMING.perfect) return { name: 'PERFECT', mult: 1.6 };
    if (distance <= TIMING.good) return { name: 'GOOD', mult: 1.25 };
    return { name: 'HIT', mult: 1 };
  }

  /**
   * Resolve the player's locked-in command against the enemy's move. Returns event flags;
   * the renderer's animation timers are driven by step().
   */
  function resolveTurn(battle) {
    let events = 0;
    const enemyMove = pickEnemyMove(battle);
    battle.enemyMove = enemyMove;
    const outcome = RPS[battle.playerMove][enemyMove];
    battle.outcome = outcome;
    battle.turn += 1;
    const champ = battle.champ;
    const enemyX = FIELD.width * 0.72;
    const playerX = FIELD.width * 0.28;
    const midY = 300;

    const dealToEnemy = (dmg, label) => {
      battle.enemyHp = Math.max(0, battle.enemyHp - dmg);
      battle.playerSp = clamp(battle.playerSp + PLAYER.spPerHit, 0, PLAYER.spMax);
      addFloat(battle, enemyX, midY - 40, `-${dmg}${label ? ` ${label}` : ''}`, '#f2c94c');
      events |= EVENT_HIT;
    };
    const dealToPlayer = (dmg) => {
      battle.playerHp = Math.max(0, battle.playerHp - dmg);
      battle.playerSp = clamp(battle.playerSp + PLAYER.spPerTaken, 0, PLAYER.spMax);
      battle.enemySp = clamp(battle.enemySp + PLAYER.spPerHit, 0, PLAYER.spMax);
      addFloat(battle, playerX, midY - 40, `-${dmg}`, '#e5534b');
      battle.shake = 0.35;
      events |= EVENT_HIT;
    };

    if (battle.playerMove === 'strike' || battle.playerMove === 'special') {
      const isSpecial = battle.playerMove === 'special';
      if (isSpecial) {
        battle.playerSp = clamp(battle.playerSp - SP_COST.special, 0, PLAYER.spMax);
        battle.cutin = { name: 'Ren — RISING VERDICT', sub: 'The challenger answers in steel.', t: 0, dur: CUTIN_SECONDS, player: true };
        battle.phase = PHASE_CUTIN;
        battle.anim = 0;
        events |= EVENT_CUTIN | EVENT_SPECIAL;
      }
      if (outcome === 'win' || outcome === 'trade') {
        const dmg = playerAttackDamage(battle);
        const label = battle.timing.quality === 'PERFECT' ? 'CRIT!' : battle.timing.quality === 'GOOD' ? 'GOOD' : '';
        dealToEnemy(dmg, label);
        if (battle.timing.quality === 'PERFECT') events |= EVENT_CRIT;
        battle.log.push(`Ren's ${isSpecial ? 'special' : 'strike'} lands for ${dmg}.`);
      } else if (outcome === 'blocked') {
        dealToEnemy(PLAYER.chip, 'BLOCKED');
        battle.enemySp = clamp(battle.enemySp + 10, 0, PLAYER.spMax);
        battle.log.push(`${champ.name} guards — only a chip gets through.`);
        events |= EVENT_GUARD;
      } else if (outcome === 'clash') {
        const dmg = Math.round(playerAttackDamage(battle) / 2);
        const edmg = Math.round(enemyAttackDamage(battle) / 2);
        dealToEnemy(dmg, 'CLASH');
        dealToPlayer(edmg);
        battle.log.push('Specials clash — sparks fly, both duelists reel.');
      } else if (outcome === 'lose') {
        // The enemy's special (or strike) lands first and interrupts the attack.
        const dmg = enemyMove === 'special' ? champ.special : champ.strike;
        dealToPlayer(dmg);
        battle.log.push(`${champ.name}'s ${enemyMove} interrupts Ren's attack!`);
        if (enemyMove === 'special') {
          battle.cutin = { name: `${champ.name} — ${champ.specialName}`, sub: champ.specialDesc, t: 0, dur: CUTIN_SECONDS, player: false };
          battle.phase = PHASE_CUTIN;
          battle.anim = 0;
          events |= EVENT_CUTIN | EVENT_SPECIAL;
        }
      }
      if (outcome === 'trade') {
        const dmg = enemyAttackDamage(battle);
        dealToPlayer(dmg);
        battle.log.push(`They trade blows — ${champ.name} answers for ${dmg}.`);
      }
    } else if (battle.playerMove === 'guard') {
      if (outcome === 'counter') {
        const dmg = PLAYER.counter + (enemyMove === 'special' ? 3 : 0);
        dealToEnemy(dmg, 'COUNTER');
        battle.playerSp = clamp(battle.playerSp + 8, 0, PLAYER.spMax);
        battle.log.push(`Ren guards ${enemyMove === 'special' ? champ.specialName : 'the strike'} and ripostes for ${dmg}.`);
        events |= EVENT_GUARD;
      } else if (outcome === 'broken') {
        battle.playerHp = Math.max(0, battle.playerHp - 4);
        battle.playerSp = clamp(battle.playerSp - 10, 0, PLAYER.spMax);
        battle.enemySp = clamp(battle.enemySp + 10, 0, PLAYER.spMax);
        addFloat(battle, playerX, midY - 40, '-4 GUARD BROKEN', '#e5534b');
        battle.shake = 0.25;
        battle.log.push(`${champ.name}'s provoke shatters Ren's guard!`);
        events |= EVENT_PROVOKE;
      } else {
        battle.playerSp = clamp(battle.playerSp + 10, 0, PLAYER.spMax);
        battle.enemySp = clamp(battle.enemySp + 10, 0, PLAYER.spMax);
        battle.log.push('Both duelists hold their ground. The crowd murmurs.');
      }
    } else if (battle.playerMove === 'provoke') {
      if (outcome === 'win') {
        dealToEnemy(6, 'TAUNTED');
        battle.playerSp = clamp(battle.playerSp + PLAYER.spProvoke, 0, PLAYER.spMax);
        battle.enemySp = clamp(battle.enemySp - 10, 0, PLAYER.spMax);
        battle.log.push(`Ren's taunt rattles ${champ.name} — she loses her poise.`);
        events |= EVENT_PROVOKE;
      } else if (outcome === 'lose') {
        const dmg = Math.round(enemyAttackDamage(battle) * 1.25);
        dealToPlayer(dmg);
        battle.log.push(`${champ.name} answers the taunt with steel — ${dmg} damage!`);
      } else {
        battle.playerSp = clamp(battle.playerSp + 10, 0, PLAYER.spMax);
        battle.enemySp = clamp(battle.enemySp + 10, 0, PLAYER.spMax);
        battle.log.push('Taunt meets taunt. The arena laughs.');
        events |= EVENT_PROVOKE;
      }
    }

    // Enemy special cut-in when the enemy's special lands on its own (strike-vs-special trade
    // handled above; here the enemy special beat a strike or provoke).
    if (enemyMove === 'special' && battle.phase !== PHASE_CUTIN && (outcome === 'lose' || outcome === 'trade')) {
      battle.cutin = { name: `${champ.name} — ${champ.specialName}`, sub: champ.specialDesc, t: 0, dur: CUTIN_SECONDS, player: false };
      battle.phase = PHASE_CUTIN;
      battle.anim = 0;
      events |= EVENT_CUTIN | EVENT_SPECIAL;
    }

    if (battle.phase !== PHASE_CUTIN) {
      battle.phase = PHASE_RESOLVE;
      battle.anim = 0;
    }
    battle.lastPlayerMove = battle.playerMove;

    // Mid-fight line, once, when the champion drops below half health.
    if (!battle.midShown && battle.enemyHp > 0 && battle.enemyHp <= champ.hp / 2) {
      battle.midShown = true;
      battle.midLine = champ.mid;
      battle.log.push(champ.mid);
    }
    if (battle.log.length > 6) battle.log.splice(0, battle.log.length - 6);
    return events;
  }

  /** Score for a won duel, with the breakdown lines the results screen shows. */
  function scoreWin(battle) {
    const accuracy = state.timingTotal === 0 ? 0 : (state.timingPerfect + state.timingGood * 0.6) / state.timingTotal;
    const lines = [];
    let total = SCORE.base + SCORE.perRung * state.rung;
    lines.push(`Rung clear ${SCORE.base + SCORE.perRung * state.rung}`);
    const hpBonus = battle.playerHp * SCORE.perHp;
    total += hpBonus;
    lines.push(`HP remaining ${battle.playerHp} × ${SCORE.perHp} = ${hpBonus}`);
    const fastBonus = Math.max(0, SCORE.fastTurns - battle.turn) * SCORE.perFastTurn;
    total += fastBonus;
    lines.push(`Fast win (${battle.turn} turns) = ${fastBonus}`);
    const accBonus = Math.round(accuracy * 100) * SCORE.perAccuracy;
    total += accBonus;
    lines.push(`Timing accuracy ${Math.round(accuracy * 100)}% = ${accBonus}`);
    battle.scoreLines = lines;
    return total;
  }

  function finishBattle(battle) {
    if (battle.enemyHp <= 0) {
      battle.result = 'win';
      battle.scoreGain = scoreWin(battle);
      state.score += battle.scoreGain;
      state.gallery[state.rung] = true;
      battle.log.push(`${battle.champ.name} yields the rung.`);
      battle.phase = PHASE_AFTERMATH;
      battle.anim = 0;
      return EVENT_WIN;
    }
    if (battle.playerHp <= 0) {
      battle.result = 'lose';
      battle.log.push(battle.champ.lose);
      battle.phase = PHASE_AFTERMATH;
      battle.anim = 0;
      return EVENT_LOSE;
    }
    return 0;
  }

  /**
   * The player picks a command. Strike and Special open the timing bar; Guard and Provoke
   * resolve at once. Returns event flags (0 when the command was not accepted).
   */
  function chooseCommand(command) {
    const battle = state.battle;
    if (!battle || battle.phase !== PHASE_CHOOSE) return 0;
    if (command === 'special' && battle.playerSp < SP_COST.special) return 0;
    battle.playerMove = command;
    if (command === 'strike' || command === 'special') {
      battle.phase = PHASE_TIMING;
      battle.timing.pos = 0;
      battle.timing.locked = false;
      return 0;
    }
    return resolveTurn(battle);
  }

  /**
   * Lock the timing bar at its current position (interactive play), or at a forced distance
   * from the sweet spot (autopilot: 0 = perfect, 1 = a whiff). Returns event flags.
   */
  function lockTiming(forcedDistance) {
    const battle = state.battle;
    if (!battle || battle.phase !== PHASE_TIMING) return 0;
    const distance = forcedDistance === undefined ? Math.abs(battle.timing.pos - 0.5) : forcedDistance;
    const quality = timingQuality(distance);
    battle.timing.quality = quality.name;
    battle.timing.mult = quality.mult;
    battle.timing.locked = true;
    state.timingTotal += 1;
    if (quality.name === 'PERFECT') state.timingPerfect += 1;
    else if (quality.name === 'GOOD') state.timingGood += 1;
    return resolveTurn(battle);
  }

  /** One fixed step: advance the timing sweep, animations, floats and shake. */
  function step(dt) {
    const battle = state.battle;
    if (!battle) return 0;
    let events = 0;
    if (battle.phase === PHASE_TIMING) {
      battle.timing.pos += dt / TIMING.sweepSeconds;
      if (battle.timing.pos >= 1) {
        // The bar ran out: a late, weak hit.
        battle.timing.quality = 'LATE';
        battle.timing.mult = 0.7;
        battle.timing.locked = true;
        state.timingTotal += 1;
        events |= resolveTurn(battle);
      }
    } else if (battle.phase === PHASE_CUTIN) {
      battle.anim += dt;
      if (battle.cutin) battle.cutin.t += dt;
      if (battle.anim >= CUTIN_SECONDS) {
        battle.phase = PHASE_RESOLVE;
        battle.anim = 0;
      }
    } else if (battle.phase === PHASE_RESOLVE) {
      battle.anim += dt;
      if (battle.anim >= RESOLVE_SECONDS) {
        battle.anim = 0;
        events |= finishBattle(battle);
        if (battle.phase === PHASE_RESOLVE) battle.phase = PHASE_CHOOSE;
      }
    } else if (battle.phase === PHASE_AFTERMATH) {
      battle.anim += dt;
    }
    for (let i = battle.floats.length - 1; i >= 0; i -= 1) {
      const f = battle.floats[i];
      f.t += dt;
      if (f.t >= f.life) battle.floats.splice(i, 1);
    }
    if (battle.shake > 0) battle.shake = Math.max(0, battle.shake - dt);
    return events;
  }

  /** The run advances after a won duel: heal a little, climb one rung. */
  function advanceRung() {
    state.rung += 1;
  }

  /** After a lost duel: spend a credit and re-enter the same rung. */
  function spendCredit() {
    state.credits = Math.max(0, state.credits - 1);
  }

  function accuracy() {
    if (state.timingTotal === 0) return 0;
    return (state.timingPerfect + state.timingGood * 0.6) / state.timingTotal;
  }

  reset();
  return {
    state,
    reset,
    startBattle,
    chooseCommand,
    lockTiming,
    step,
    advanceRung,
    spendCredit,
    accuracy,
    PHASE_CHOOSE,
    PHASE_TIMING,
    PHASE_RESOLVE,
    PHASE_CUTIN,
    PHASE_AFTERMATH,
  };
}

/** The command buttons the HUD offers right now (Special disabled without SP). */
export function availableCommands(battle) {
  return COMMANDS.map((c) => ({
    ...c,
    disabled: c.id === 'special' && battle !== null && battle.playerSp < SP_COST.special,
  }));
}
