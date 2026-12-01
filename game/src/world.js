// The game's rules and state, with no drawing and no browser in it: the ladder of champions,
// the turn-based command duel over a rock-paper-scissors core, the SP gauge, the timing bar,
// score, credits and the gallery. step() advances one fixed step and returns what happened as
// bit flags, so the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns (except log strings and damage floats).
import { CHAMPIONS, COMMANDS, CREDITS, CROWD, DECREES, FIELD, ITEMS, PLAYER, RANK, RPS, SCORE, SP_COST, STAGGER, TIMING } from './config.js';
import { weightedPick } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_CRIT = 2;
export const EVENT_GUARD = 4;
export const EVENT_SPECIAL = 8;
export const EVENT_PROVOKE = 16;
export const EVENT_WIN = 32;
export const EVENT_LOSE = 64;
export const EVENT_CUTIN = 128;
export const EVENT_BREAK = 256;
export const EVENT_BOON = 512;

/** How long a resolution animation plays, in seconds. */
const RESOLVE_SECONDS = 0.85;
/** How long a special-move cut-in banner stays up, in seconds. */
const CUTIN_SECONDS = 1.1;
/** How fast a ghost HP bar drains down to the real value, HP per second. */
const GHOST_DRAIN = 26;
/** The most hit particles alive at once; older ones are dropped. */
const MAX_PARTICLES = 90;
/** How long the victory / submission beat plays before the screen changes. */
const AFTERMATH_SECONDS = 1.4;

const PHASE_CHOOSE = 'choose';
const PHASE_TIMING = 'timing';
const PHASE_RESOLVE = 'resolve';
const PHASE_CUTIN = 'cutin';
const PHASE_QTE = 'qte';
const PHASE_AFTERMATH = 'aftermath';
/** How long the counter-QTE bar takes to sweep, in seconds. */
const QTE_SECONDS = 0.85;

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
    // Total turns taken across the run, for the arcade rank.
    turns: 0,
    // Crowd favour meter (0..CROWD.max) and how many boons it has granted this run.
    crowd: 0,
    crowdBoons: 0,
    // One-use arena items carried this run, by ITEMS id.
    items: { drink: 1, smoke: 1, rose: 1 },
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
      // Ghost HP: lags behind the real value so a lost chunk visibly drains away.
      playerGhost: PLAYER.maxHp,
      enemyGhost: champ.hp,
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
      particles: [],
      shake: 0,
      // Hit-stop: while this runs down, step() holds the action frozen.
      freeze: 0,
      // A brief full-screen flash on special moves.
      flash: 0,
      midShown: false,
      midLine: null,
      despShown: false,
      despLine: null,
      // Stagger gauges and BREAK state (a broken duelist kneels for one turn).
      playerStagger: 0,
      enemyStagger: 0,
      playerBroken: 0,
      enemyBroken: 0,
      // The Queen's Decree: `decree` rules the turn being resolved, `decreeNext` is
      // announced and rules the turn now being chosen.
      decree: null,
      decreeNext: null,
      // Counter-QTE state, live while the enemy's special hangs in the air.
      qte: { pos: 0 },
      needsQte: false,
      qteDone: false,
      qteResult: null,
      // The Mistress's second phase (Demon Queen true form), once per that duel.
      phase2: false,
      phase2Shown: false,
      // Arena items: one use per duel; a smoke pellet waits to eat the next hit.
      itemUsed: false,
      itemMenu: false,
      evadeNext: false,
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
    state.turns = 0;
    state.crowd = 0;
    state.crowdBoons = 0;
    state.items = { drink: 1, smoke: 1, rose: 1 };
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

  /** A burst of hit sparks at (x, y); the count scales with the blow that caused it. */
  function burst(battle, x, y, count, color) {
    for (let i = 0; i < count; i += 1) {
      if (battle.particles.length >= MAX_PARTICLES) battle.particles.shift();
      const angle = random() * Math.PI * 2;
      const speed = 60 + random() * 190;
      battle.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        t: 0,
        life: 0.35 + random() * 0.4,
        color,
        size: 2 + Math.floor(random() * 3),
      });
    }
  }

  /** The decree ruling the turn being chosen or resolved, whichever stage we are at. */
  function effDecree(battle) {
    return battle.decree || battle.decreeNext;
  }

  /** What a Special costs under the current decree. */
  function effSpecialCost(battle) {
    const decree = effDecree(battle);
    return decree && decree.id === 'halfspecial' ? Math.ceil(SP_COST.special / 2) : SP_COST.special;
  }

  /** SP gains double under the Generosity decree. */
  function spGain(battle, amount) {
    const decree = effDecree(battle);
    return decree && decree.id === 'doublesp' ? amount * 2 : amount;
  }

  /**
   * Fill a duelist's stagger gauge; at full she (or he) BREAKs — kneeling, helpless for
   * one turn, taking +50% damage. Returns EVENT_BREAK when a break triggers.
   */
  function addStagger(battle, side, amount) {
    if (side === 'enemy') {
      if (battle.enemyBroken > 0) return 0;
      battle.enemyStagger = Math.min(STAGGER.max, battle.enemyStagger + amount);
      if (battle.enemyStagger >= STAGGER.max) {
        battle.enemyStagger = 0;
        battle.enemyBroken = 1;
        battle.log.push(battle.champ.breakLine);
        addFloat(battle, FIELD.width * 0.72, 210, 'BREAK!', '#e5534b');
        return EVENT_BREAK;
      }
    } else {
      if (battle.playerBroken > 0) return 0;
      battle.playerStagger = Math.min(STAGGER.max, battle.playerStagger + amount);
      if (battle.playerStagger >= STAGGER.max) {
        battle.playerStagger = 0;
        battle.playerBroken = 1;
        battle.log.push('Ren staggers — his knees hit the marble. The arena gasps.');
        addFloat(battle, FIELD.width * 0.28, 210, 'BREAK!', '#e5534b');
        return EVENT_BREAK;
      }
    }
    return 0;
  }

  /**
   * Feed the crowd meter; at full, the crowd grants a boon (heal, then SP, alternating).
   * Returns EVENT_BOON when a boon lands.
   */
  function gainCrowd(battle, amount) {
    state.crowd = Math.min(CROWD.max, state.crowd + amount);
    if (state.crowd < CROWD.max || battle.result) return 0;
    state.crowd = 0;
    state.crowdBoons += 1;
    if (state.crowdBoons % 2 === 1) {
      battle.playerHp = Math.min(PLAYER.maxHp, battle.playerHp + CROWD.heal);
      addFloat(battle, FIELD.width * 0.28, 210, `+${CROWD.heal} CROWD'S GIFT`, '#7be495');
      battle.log.push(`The crowd roars and tosses down a tonic — Ren recovers ${CROWD.heal} HP!`);
    } else {
      battle.playerSp = PLAYER.spMax;
      addFloat(battle, FIELD.width * 0.28, 210, 'SP REFILL!', '#b06fd8');
      battle.log.push("The crowd's chanting fills Ren with fire — SP fully restored!");
    }
    return EVENT_BOON;
  }

  function playerAttackDamage(battle) {
    const base = battle.playerMove === 'special' ? PLAYER.special : PLAYER.strike;
    return Math.round(base * battle.timing.mult);
  }

  function enemyAttackDamage(battle) {
    if (battle.enemyMove === 'special') {
      // The Demon Queen's true form strikes with the Crownfall — a heavier special.
      if (battle.phase2 && battle.champ.id === 'mistress') return 38;
      return battle.champ.special;
    }
    if (battle.phase2 && battle.champ.id === 'mistress') return battle.champ.strike + 4;
    return battle.champ.strike;
  }

  /** The enemy's move: its weighted pattern, nudged by the last turn (a provoked champion strikes). */
  function pickEnemyMove(battle) {
    const weights = { ...battle.champ.ai };
    if (battle.lastPlayerMove === 'provoke') weights.strike = (weights.strike ?? 0) + 0.25;
    if (battle.enemySp < effSpecialCost(battle)) weights.special = 0;
    if (battle.enemyHp < battle.champ.hp * 0.3) weights.special = (weights.special ?? 0) + 0.1;
    // Desperation: below a quarter health she abandons caution and comes in swinging.
    if (battle.enemyHp > 0 && battle.enemyHp < battle.champ.hp * 0.25) {
      weights.strike = (weights.strike ?? 0) + 0.2;
      weights.special = (weights.special ?? 0) + 0.15;
      weights.guard = (weights.guard ?? 0) * 0.5;
      weights.provoke = (weights.provoke ?? 0) * 0.6;
    }
    // The No Guard decree binds the champion as tightly as the challenger.
    const decree = effDecree(battle);
    if (decree && decree.id === 'noguard') weights.guard = 0;
    return weightedPick(random, weights);
  }

  function timingQuality(distance) {
    if (distance <= TIMING.perfect) return { name: 'PERFECT', mult: 1.6 };
    if (distance <= TIMING.good) return { name: 'GOOD', mult: 1.25 };
    return { name: 'HIT', mult: 1 };
  }

  /** Damage to the champion, with sparks; a crit also stops the world for a beat. */
  function dealToEnemy(battle, dmg, label) {
    const enemyX = FIELD.width * 0.72;
    const midY = 300;
    battle.enemyHp = Math.max(0, battle.enemyHp - dmg);
    battle.playerSp = clamp(battle.playerSp + spGain(battle, PLAYER.spPerHit), 0, PLAYER.spMax);
    addFloat(battle, enemyX, midY - 40, `-${dmg}${label ? ` ${label}` : ''}`, '#f2c94c');
    burst(battle, enemyX, midY, Math.min(18, 5 + Math.round(dmg / 2)), label === 'CRIT!' ? '#f2c94c' : '#e8b4c8');
    if (label === 'CRIT!') {
      battle.shake = Math.max(battle.shake, 0.3);
      battle.freeze = Math.max(battle.freeze, 0.06);
    }
    return EVENT_HIT;
  }

  /** Damage to the challenger, with sparks — unless a smoke pellet eats the blow. */
  function dealToPlayer(battle, dmg) {
    const playerX = FIELD.width * 0.28;
    const midY = 300;
    if (battle.evadeNext && dmg > 0) {
      battle.evadeNext = false;
      addFloat(battle, playerX, midY - 40, 'EVADED!', '#7be495');
      battle.log.push('Smoke bursts — Ren is simply not where her blow lands.');
      return EVENT_GUARD;
    }
    battle.playerHp = Math.max(0, battle.playerHp - dmg);
    battle.playerSp = clamp(battle.playerSp + spGain(battle, PLAYER.spPerTaken), 0, PLAYER.spMax);
    battle.enemySp = clamp(battle.enemySp + PLAYER.spPerHit, 0, PLAYER.spMax);
    addFloat(battle, playerX, midY - 40, `-${dmg}`, '#e5534b');
    burst(battle, playerX, midY, Math.min(18, 5 + Math.round(dmg / 2)), '#e5534b');
    battle.shake = 0.35;
    return EVENT_HIT;
  }

  /**
   * The one-sided turn when a duelist is BROKEN: the kneeling side cannot act, and the
   * standing side's attacks land at +50%. Returns event flags.
   */
  function applyBrokenTurn(battle) {
    let events = 0;
    const champ = battle.champ;
    const enemyX = FIELD.width * 0.72;
    battle.turn += 1;
    state.turns += 1;
    if (battle.enemyBroken > 0) {
      battle.enemyBroken -= 1;
      battle.enemyMove = 'broken';
      battle.outcome = 'broken-turn';
      if (battle.playerMove === 'strike' || battle.playerMove === 'special') {
        if (battle.playerMove === 'special') {
          battle.playerSp = clamp(battle.playerSp - effSpecialCost(battle), 0, PLAYER.spMax);
          battle.flash = 0.22;
        }
        const dmg = Math.round(playerAttackDamage(battle) * 1.5);
        battle.enemyHp = Math.max(0, battle.enemyHp - dmg);
        battle.playerSp = clamp(battle.playerSp + spGain(battle, PLAYER.spPerHit), 0, PLAYER.spMax);
        addFloat(battle, enemyX, 260, `-${dmg} BREAK BONUS`, '#f2c94c');
        burst(battle, enemyX, 300, 16, '#f2c94c');
        battle.shake = 0.3;
        battle.log.push(`Ren strikes the kneeling ${champ.name} for ${dmg} — the arena howls.`);
        events |= EVENT_HIT;
        if (battle.timing.quality === 'PERFECT') {
          events |= EVENT_CRIT;
          events |= gainCrowd(battle, CROWD.crit);
        }
      } else if (battle.playerMove === 'guard') {
        battle.playerSp = clamp(battle.playerSp + spGain(battle, 12), 0, PLAYER.spMax);
        battle.log.push(`Ren breathes behind his guard while ${champ.name} kneels.`);
        events |= EVENT_GUARD;
      } else {
        battle.playerSp = clamp(battle.playerSp + spGain(battle, PLAYER.spProvoke), 0, PLAYER.spMax);
        battle.log.push(`Ren mocks the kneeling ${champ.name} — her ears burn crimson.`);
        events |= EVENT_PROVOKE;
        events |= gainCrowd(battle, CROWD.provoke);
      }
    } else {
      battle.playerBroken -= 1;
      battle.enemyMove = pickEnemyMove(battle);
      battle.outcome = 'broken-turn';
      const dmg = Math.round(enemyAttackDamage(battle) * 1.5);
      battle.log.push(`Ren is BROKEN — ${champ.name} does not waste the opening.`);
      events |= dealToPlayer(battle, dmg);
      if (battle.enemyMove === 'special') events |= EVENT_SPECIAL;
    }
    battle.lastPlayerMove = battle.playerMove;
    if (battle.log.length > 6) battle.log.splice(0, battle.log.length - 6);
    return events;
  }

  /**
   * Apply the locked-in exchange: damage, SP, stagger, crowd, lines, decrees. Called
   * directly when nothing interrupts, after the cut-in when a special fires, or after
   * the counter-QTE when the champion's special hangs in the air. Returns event flags.
   */
  function applyResolution(battle) {
    let events = 0;
    const enemyMove = battle.enemyMove;
    const outcome = battle.outcome;
    const champ = battle.champ;

    if (battle.playerMove === 'strike' || battle.playerMove === 'special') {
      const isSpecial = battle.playerMove === 'special';
      if (isSpecial) {
        battle.playerSp = clamp(battle.playerSp - effSpecialCost(battle), 0, PLAYER.spMax);
        battle.flash = 0.22;
        battle.freeze = Math.max(battle.freeze, 0.05);
        battle.shake = Math.max(battle.shake, 0.22);
        events |= EVENT_SPECIAL;
      }
      if (outcome === 'win' || outcome === 'trade') {
        const dmg = playerAttackDamage(battle);
        const label = battle.timing.quality === 'PERFECT' ? 'CRIT!' : battle.timing.quality === 'GOOD' ? 'GOOD' : '';
        events |= dealToEnemy(battle, dmg, label);
        if (battle.timing.quality === 'PERFECT') events |= EVENT_CRIT;
        battle.log.push(`Ren's ${isSpecial ? 'special' : 'strike'} lands for ${dmg}.`);
      } else if (outcome === 'blocked') {
        events |= dealToEnemy(battle, PLAYER.chip, 'BLOCKED');
        battle.enemySp = clamp(battle.enemySp + 10, 0, PLAYER.spMax);
        battle.log.push(`${champ.name} guards — only a chip gets through.`);
        events |= EVENT_GUARD;
      } else if (outcome === 'clash') {
        const dmg = Math.round(playerAttackDamage(battle) / 2);
        let edmg = Math.round(enemyAttackDamage(battle) / 2);
        if (battle.qteResult === 'counter') {
          edmg = Math.ceil(edmg / 2);
          battle.playerSp = clamp(battle.playerSp + 20, 0, PLAYER.spMax);
          battle.log.push('Ren turns her special aside mid-clash — the crowd erupts!');
          events |= EVENT_GUARD;
        }
        events |= dealToEnemy(battle, dmg, 'CLASH');
        events |= dealToPlayer(battle, edmg);
        battle.log.push('Specials clash — sparks fly, both duelists reel.');
      } else if (outcome === 'lose') {
        // Her special (or strike) lands first and interrupts the attack.
        let dmg = enemyAttackDamage(battle);
        if (enemyMove === 'special' && battle.qteResult === 'counter') {
          dmg = Math.ceil(dmg / 2);
          battle.playerSp = clamp(battle.playerSp + 20, 0, PLAYER.spMax);
          battle.log.push(`Ren COUNTERS ${champ.specialName} — half the force, none of the fear!`);
          events |= EVENT_GUARD;
        }
        events |= dealToPlayer(battle, dmg);
        battle.log.push(`${champ.name}'s ${enemyMove} interrupts Ren's attack!`);
      }
      if (outcome === 'trade') {
        const dmg = enemyAttackDamage(battle);
        events |= dealToPlayer(battle, dmg);
        battle.log.push(`They trade blows — ${champ.name} answers for ${dmg}.`);
      }
    } else if (battle.playerMove === 'guard') {
      if (outcome === 'counter') {
        const dmg = PLAYER.counter + (enemyMove === 'special' ? 3 : 0);
        events |= dealToEnemy(battle, dmg, 'COUNTER');
        battle.playerSp = clamp(battle.playerSp + spGain(battle, 8), 0, PLAYER.spMax);
        battle.log.push(`Ren guards ${enemyMove === 'special' ? champ.specialName : 'the strike'} and ripostes for ${dmg}.`);
        events |= EVENT_GUARD;
      } else if (outcome === 'broken') {
        battle.playerHp = Math.max(0, battle.playerHp - 4);
        battle.playerSp = clamp(battle.playerSp - 10, 0, PLAYER.spMax);
        battle.enemySp = clamp(battle.enemySp + 10, 0, PLAYER.spMax);
        addFloat(battle, FIELD.width * 0.28, 260, '-4 GUARD BROKEN', '#e5534b');
        burst(battle, FIELD.width * 0.28, 300, 8, '#e5534b');
        battle.shake = 0.25;
        battle.log.push(`${champ.name}'s provoke shatters Ren's guard!`);
        events |= EVENT_PROVOKE;
      } else {
        battle.playerSp = clamp(battle.playerSp + spGain(battle, 10), 0, PLAYER.spMax);
        battle.enemySp = clamp(battle.enemySp + 10, 0, PLAYER.spMax);
        battle.log.push('Both duelists hold their ground. The crowd murmurs.');
      }
    } else if (battle.playerMove === 'provoke') {
      if (outcome === 'win') {
        events |= dealToEnemy(battle, 6, 'TAUNTED');
        battle.playerSp = clamp(battle.playerSp + spGain(battle, PLAYER.spProvoke), 0, PLAYER.spMax);
        battle.enemySp = clamp(battle.enemySp - 10, 0, PLAYER.spMax);
        battle.log.push(`Ren's taunt rattles ${champ.name} — she loses her poise.`);
        events |= EVENT_PROVOKE;
      } else if (outcome === 'lose') {
        const dmg = Math.round(enemyAttackDamage(battle) * 1.25);
        events |= dealToPlayer(battle, dmg);
        battle.log.push(`${champ.name} answers the taunt with steel — ${dmg} damage!`);
      } else {
        battle.playerSp = clamp(battle.playerSp + spGain(battle, 10), 0, PLAYER.spMax);
        battle.enemySp = clamp(battle.enemySp + 10, 0, PLAYER.spMax);
        battle.log.push('Taunt meets taunt. The arena laughs.');
        events |= EVENT_PROVOKE;
      }
    }

    // Stagger: beating her command fills her gauge; losing the exchange fills his.
    if (outcome === 'win') {
      events |= addStagger(battle, 'enemy', STAGGER.win + (battle.timing.quality === 'PERFECT' ? STAGGER.critBonus : 0));
    } else if (outcome === 'counter') {
      events |= addStagger(battle, 'enemy', STAGGER.counter);
    } else if (outcome === 'clash') {
      events |= addStagger(battle, 'enemy', STAGGER.clash);
      events |= addStagger(battle, 'player', STAGGER.clash);
    } else if (outcome === 'blocked') {
      events |= addStagger(battle, 'enemy', STAGGER.chip);
    } else if (outcome === 'trade') {
      // Blows traded poise for poise: her gauge fills faster than his.
      events |= addStagger(battle, 'enemy', STAGGER.trade);
      events |= addStagger(battle, 'player', STAGGER.tradeSelf);
    } else if (outcome === 'lose') {
      events |= addStagger(battle, 'player', STAGGER.lose);
    } else if (outcome === 'broken') {
      events |= addStagger(battle, 'player', STAGGER.broken);
    }
    // The crowd loves crits, winning taunts and a queen on her knees.
    if (battle.timing.quality === 'PERFECT' && (outcome === 'win' || outcome === 'clash')) {
      events |= gainCrowd(battle, CROWD.crit);
    }
    if (outcome === 'win' && battle.playerMove === 'provoke') {
      events |= gainCrowd(battle, CROWD.provoke);
    }
    if (battle.enemyBroken > 0) events |= gainCrowd(battle, CROWD.break);

    battle.lastPlayerMove = battle.playerMove;

    // Mid-fight line, once, when the champion drops below half health.
    if (!battle.midShown && battle.enemyHp > 0 && battle.enemyHp <= champ.hp / 2) {
      battle.midShown = true;
      battle.midLine = champ.mid;
      battle.log.push(champ.mid);
    }
    // Desperation line, once, below a quarter health.
    if (!battle.despShown && battle.enemyHp > 0 && battle.enemyHp <= champ.hp * 0.25) {
      battle.despShown = true;
      battle.despLine = champ.desperate;
      battle.log.push(champ.desperate);
    }
    // The Mistress at half health drops the mask: the Demon Queen's true form.
    if (champ.id === 'mistress' && !battle.phase2 && battle.enemyHp > 0 && battle.enemyHp <= champ.hp / 2) {
      battle.phase2 = true;
      battle.flash = 0.35;
      battle.shake = 0.45;
      addFloat(battle, FIELD.width * 0.72, 200, 'TRUE FORM!', '#e5534b');
      battle.log.push('The Mistress rises, horns unfurling through her hair: "The mask was mercy. This is not."');
      events |= EVENT_SPECIAL;
    }
    // The decree is spent; every third turn the Mistress announces the next one.
    battle.decree = null;
    if ((battle.turn + 1) % 3 === 0) {
      battle.decreeNext = DECREES[Math.floor(random() * DECREES.length)];
      battle.log.push(`The Mistress announces: ${battle.decreeNext.name} — ${battle.decreeNext.text}`);
    }
    if (battle.log.length > 6) battle.log.splice(0, battle.log.length - 6);
    return events;
  }

  /**
   * Begin resolving the locked-in command: the champion's move is drawn, the turn is
   * counted, and the exchange is routed — a broken duelist's one-sided turn, a special's
   * cut-in, the counter-QTE when her special will land, or straight to the resolution.
   * Returns event flags.
   */
  function beginResolve(battle) {
    battle.decree = battle.decreeNext;
    battle.decreeNext = null;
    battle.qteDone = false;
    battle.qteResult = null;
    battle.needsQte = false;
    if (battle.enemyBroken > 0 || battle.playerBroken > 0) {
      const events = applyBrokenTurn(battle);
      battle.phase = PHASE_RESOLVE;
      battle.anim = 0;
      return events;
    }
    battle.enemyMove = pickEnemyMove(battle);
    battle.outcome = RPS[battle.playerMove][battle.enemyMove];
    battle.turn += 1;
    state.turns += 1;
    battle.needsQte = battle.enemyMove === 'special'
      && (battle.outcome === 'lose' || battle.outcome === 'clash');
    let cutin = null;
    if (battle.playerMove === 'special') {
      cutin = { name: 'Ren — RISING VERDICT', sub: 'The challenger answers in steel.', t: 0, dur: CUTIN_SECONDS, player: true };
    } else if (battle.enemyMove === 'special' && battle.outcome === 'lose') {
      cutin = { name: `${battle.champ.name} — ${battle.champ.specialName}`, sub: battle.champ.specialDesc, t: 0, dur: CUTIN_SECONDS, player: false };
    }
    if (battle.phase2 && battle.enemyMove === 'special' && battle.outcome === 'lose') {
      cutin = { name: `${battle.champ.name} — Crownfall Verdict`, sub: 'The true crown falls. There is no floor beneath it.', t: 0, dur: CUTIN_SECONDS, player: false };
    }
    if (cutin) {
      battle.cutin = cutin;
      battle.phase = PHASE_CUTIN;
      battle.anim = 0;
      return EVENT_CUTIN | EVENT_SPECIAL;
    }
    if (battle.needsQte) {
      battle.phase = PHASE_QTE;
      battle.qte.pos = 0;
      battle.anim = 0;
      return EVENT_SPECIAL;
    }
    const events = applyResolution(battle);
    battle.phase = PHASE_RESOLVE;
    battle.anim = 0;
    return events;
  }

  /**
   * Settle the counter-QTE: locked by the player (true) or run out (false). A lock inside
   * the gold band counters her special — half damage, bonus SP. Returns event flags.
   */
  function settleQte(battle, locked) {
    const distance = Math.abs(battle.qte.pos - 0.5);
    battle.qteResult = locked && distance <= TIMING.good ? 'counter' : 'fail';
    battle.qteDone = true;
    const events = applyResolution(battle);
    battle.phase = PHASE_RESOLVE;
    battle.anim = 0;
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
   * resolve at once. The No Guard decree and the Special's SP cost are enforced here.
   * Returns event flags (0 when the command was not accepted).
   */
  function chooseCommand(command) {
    const battle = state.battle;
    if (!battle || battle.phase !== PHASE_CHOOSE || battle.itemMenu) return 0;
    const decree = effDecree(battle);
    if (command === 'guard' && decree && decree.id === 'noguard') return 0;
    if (command === 'special' && battle.playerSp < effSpecialCost(battle)) return 0;
    battle.playerMove = command;
    if (command === 'strike' || command === 'special') {
      battle.phase = PHASE_TIMING;
      battle.timing.pos = 0;
      battle.timing.locked = false;
      return 0;
    }
    return beginResolve(battle);
  }

  /**
   * Lock the timing bar at its current position (interactive play), or at a forced distance
   * from the sweet spot (autopilot: 0 = perfect, 1 = a whiff). Under the Favour decree the
   * lock always counts as a critical. Returns event flags.
   */
  function lockTiming(forcedDistance) {
    const battle = state.battle;
    if (!battle || battle.phase !== PHASE_TIMING) return 0;
    const decree = effDecree(battle);
    let distance = forcedDistance === undefined ? Math.abs(battle.timing.pos - 0.5) : forcedDistance;
    if (decree && decree.id === 'firstcrit') distance = 0;
    const quality = timingQuality(distance);
    battle.timing.quality = quality.name;
    battle.timing.mult = quality.mult;
    battle.timing.locked = true;
    state.timingTotal += 1;
    if (quality.name === 'PERFECT') state.timingPerfect += 1;
    else if (quality.name === 'GOOD') state.timingGood += 1;
    return beginResolve(battle);
  }

  /** Lock the counter-QTE bar where it stands. Returns event flags. */
  function lockQte() {
    const battle = state.battle;
    if (!battle || battle.phase !== PHASE_QTE) return 0;
    return settleQte(battle, true);
  }

  /** Open or close the arena-item menu (choose phase only). */
  function toggleItemMenu(force) {
    const battle = state.battle;
    if (!battle || battle.phase !== PHASE_CHOOSE) return;
    battle.itemMenu = force === undefined ? !battle.itemMenu : force;
  }

  /**
   * Use one of the run's arena items (by ITEMS index). A free action, once per duel,
   * while choosing a command. Returns false when the item cannot be used.
   */
  function useItem(index) {
    const battle = state.battle;
    if (!battle || battle.phase !== PHASE_CHOOSE || battle.itemUsed) return false;
    const item = ITEMS[index];
    if (!item || state.items[item.id] <= 0) return false;
    state.items[item.id] -= 1;
    battle.itemUsed = true;
    battle.itemMenu = false;
    const playerX = FIELD.width * 0.28;
    if (item.id === 'drink') {
      battle.playerHp = Math.min(PLAYER.maxHp, battle.playerHp + 30);
      battle.playerGhost = Math.max(battle.playerGhost, battle.playerHp);
      addFloat(battle, playerX, 230, '+30 HP', '#7be495');
      battle.log.push('Ren drains the Cheer Drink — colour floods back into his face.');
    } else if (item.id === 'smoke') {
      battle.evadeNext = true;
      addFloat(battle, playerX, 230, 'SMOKE SET', '#b39db8');
      battle.log.push('A Smoke Pellet rolls at his feet. The next blow will find only mist.');
    } else {
      addFloat(battle, FIELD.width * 0.72, 230, 'STAGGER +50', '#f2c94c');
      battle.log.push('Ren tosses the Golden Rose at her feet — her poise cracks, visibly.');
      addStagger(battle, 'enemy', STAGGER.rose);
      if (battle.enemyBroken > 0) gainCrowd(battle, CROWD.break);
    }
    if (battle.log.length > 6) battle.log.splice(0, battle.log.length - 6);
    return true;
  }

  /** One fixed step: advance the timing sweep, animations, floats, particles and shake. */
  function step(dt) {
    const battle = state.battle;
    if (!battle) return 0;
    let events = 0;
    // Hit-stop: the world holds its breath for a few frames on a heavy blow.
    if (battle.freeze > 0) {
      battle.freeze = Math.max(0, battle.freeze - dt);
      return events;
    }
    // Ghost HP drains toward the real value; particles fly and fall; the flash fades.
    if (battle.playerGhost > battle.playerHp) {
      battle.playerGhost = Math.max(battle.playerHp, battle.playerGhost - GHOST_DRAIN * dt);
    } else battle.playerGhost = battle.playerHp;
    if (battle.enemyGhost > battle.enemyHp) {
      battle.enemyGhost = Math.max(battle.enemyHp, battle.enemyGhost - GHOST_DRAIN * dt);
    } else battle.enemyGhost = battle.enemyHp;
    if (battle.flash > 0) battle.flash = Math.max(0, battle.flash - dt);
    for (let i = battle.particles.length - 1; i >= 0; i -= 1) {
      const p = battle.particles[i];
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
      if (p.t >= p.life) battle.particles.splice(i, 1);
    }
    if (battle.phase === PHASE_TIMING) {
      // The Haste decree and the Demon Queen's true form both quicken the bar.
      let sweep = TIMING.sweepSeconds;
      const decree = effDecree(battle);
      if (decree && decree.id === 'haste') sweep *= 0.65;
      if (battle.phase2) sweep /= 1.35;
      battle.timing.pos += dt / sweep;
      if (battle.timing.pos >= 1) {
        // The bar ran out: a late, weak hit.
        battle.timing.quality = 'LATE';
        battle.timing.mult = 0.7;
        battle.timing.locked = true;
        state.timingTotal += 1;
        events |= beginResolve(battle);
      }
    } else if (battle.phase === PHASE_CUTIN) {
      battle.anim += dt;
      if (battle.cutin) battle.cutin.t += dt;
      if (battle.anim >= CUTIN_SECONDS) {
        battle.anim = 0;
        if (battle.needsQte && !battle.qteDone) {
          battle.phase = PHASE_QTE;
          battle.qte.pos = 0;
        } else {
          events |= applyResolution(battle);
          battle.phase = PHASE_RESOLVE;
        }
      }
    } else if (battle.phase === PHASE_QTE) {
      battle.qte.pos += dt / QTE_SECONDS;
      if (battle.qte.pos >= 1) {
        battle.qte.pos = 1;
        events |= settleQte(battle, false);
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
    lockQte,
    toggleItemMenu,
    useItem,
    effDecree: (battle) => effDecree(battle),
    effSpecialCost: (battle) => effSpecialCost(battle),
    step,
    advanceRung,
    spendCredit,
    accuracy,
    PHASE_CHOOSE,
    PHASE_TIMING,
    PHASE_RESOLVE,
    PHASE_CUTIN,
    PHASE_QTE,
    PHASE_AFTERMATH,
  };
}

/** The command buttons the HUD offers right now (Special needs SP; a decree can ban Guard). */
export function availableCommands(battle) {
  return COMMANDS.map((c) => {
    let disabled = false;
    if (battle) {
      if (c.id === 'special') {
        const decree = battle.decree || battle.decreeNext;
        const cost = decree && decree.id === 'halfspecial' ? Math.ceil(SP_COST.special / 2) : SP_COST.special;
        disabled = battle.playerSp < cost;
      }
      if (c.id === 'guard') {
        const decree = battle.decree || battle.decreeNext;
        if (decree && decree.id === 'noguard') disabled = true;
      }
    }
    return { ...c, disabled };
  });
}

/**
 * The arcade rank for a finished run: the score, judged with every credit spent and
 * every turn past the free allowance held against the challenger.
 */
export function computeRank(state) {
  const creditsUsed = CREDITS - state.credits;
  const adjusted = state.score
    - creditsUsed * RANK.creditPenalty
    - Math.max(0, state.turns - RANK.freeTurns) * RANK.turnPenalty;
  if (adjusted >= RANK.sScore) return 'S';
  if (adjusted >= RANK.aScore) return 'A';
  if (adjusted >= RANK.bScore) return 'B';
  if (adjusted >= RANK.cScore) return 'C';
  return 'D';
}
