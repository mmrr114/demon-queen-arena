// The game's rules and state, with no drawing and no browser in it: the ladder of champions,
// the turn-based command duel over a rock-paper-scissors core, the SP gauge, the timing bar,
// score, credits and the gallery, plus the polish systems — weapon traits, hidden-weapon
// tricks, the player's hidden-weapon pouch, Stagger/BREAK, Queen's Decrees, Crowd Favor,
// the Counter QTE and the Demon Queen's phase 2. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world knowing about screens
// or sound. Nothing here allocates after createWorld returns (except log strings and damage
// floats).
import { ARENA_ITEMS, CHAMPIONS, COMMANDS, CREDITS, DECREES, FIELD, PLAYER, POUCH_CHARGES, ARENA_ITEMS_PER_RUN, POUCH_ITEMS, RPS, SCORE, SP_COST, TIMING, rankFor } from './config.js';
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
export const EVENT_DECREE = 512;
export const EVENT_QTE = 1024;
export const EVENT_ITEM = 2048;
export const EVENT_PHASE2 = 4096;

/** How long a resolution animation plays, in seconds. */
const RESOLVE_SECONDS = 0.85;
/** How long a special-move cut-in banner stays up, in seconds. */
const CUTIN_SECONDS = 1.1;
/** How long the victory / submission beat plays before the screen changes. */
const AFTERMATH_SECONDS = 1.4;
/** Stagger gained by winning an exchange; Heavy champions build 50% more. */
const STAGGER_WIN = 25;
const STAGGER_TRADE = 12;
/** Crowd Favor gained by each crowd-pleasing event. */
const CROWD_CRIT = 20;
const CROWD_PROVOKE = 15;
const CROWD_BREAK = 25;

const PHASE_CHOOSE = 'choose';
const PHASE_TIMING = 'timing';
const PHASE_QTE = 'qte';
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
    // Arena items used this run (3 max) and pouch charges used (3 max).
    itemsUsedRun: 0,
    pouchUsed: 0,
    // Battle state (null outside a battle).
    battle: null,
  };

  function newBattle(champ) {
    return {
      champ,
      playerHp: PLAYER.maxHp,
      enemyHp: champ.hp,
      playerHpGhost: PLAYER.maxHp,
      enemyHpGhost: champ.hp,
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
      rank: null,
      lastPlayerMove: null,
      // Polish systems.
      playerStagger: 0,
      enemyStagger: 0,
      playerKneel: false,
      enemyKneel: false,
      decree: null,
      decreeBanner: null,
      crowd: 0,
      crowdBoonNext: 'heal',
      crowdBoon: null,
      qte: null,
      trickFired: false,
      trickQueued: null,
      phase2: false,
      phase2Shown: false,
      weakened: 0,
      enemySkipsTurn: false,
      playerDrowsy: false,
      playerEvade: false,
      dazzled: 0,
      blind: 0,
      needleArmed: false,
      itemsUsedDuel: [],
      itemMenu: false,
      elusiveUsed: false,
      firstCritPending: false,
      breakLine: null,
    };
  }

  function reset() {
    state.rung = 0;
    state.score = 0;
    state.credits = CREDITS;
    state.timingTotal = 0;
    state.timingGood = 0;
    state.timingPerfect = 0;
    state.itemsUsedRun = 0;
    state.pouchUsed = 0;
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

  /** The enemy's special costs less SP while the Royal trait rules. */
  function enemySpecialCost(battle) {
    return battle.champ.trait === 'Royal' ? 20 : SP_COST.special;
  }

  /** This turn's special cost for the player (a Decree can halve it). */
  function playerSpecialCost(battle) {
    return battle.decree && battle.decree.id === 'halfcost' ? SP_COST.specialHalf : SP_COST.special;
  }

  /** How fast the timing bar sweeps this turn: Swift champions, Haste, dazzle, phase 2. */
  function sweepSeconds(battle) {
    let seconds = TIMING.sweepSeconds;
    if (battle.champ.trait === 'Swift') seconds *= 0.72;
    if (battle.decree && battle.decree.id === 'haste') seconds *= 0.62;
    if (battle.dazzled > 0) seconds *= 0.67;
    if (battle.phase2) seconds *= 0.8;
    return seconds;
  }

  function playerAttackDamage(battle) {
    const base = battle.playerMove === 'special' ? PLAYER.special : PLAYER.strike;
    let mult = battle.timing.mult;
    if (battle.firstCritPending) {
      mult = 1.6;
      battle.firstCritPending = false;
      battle.timing.quality = 'PERFECT';
    }
    let dmg = Math.round(base * mult);
    if (battle.enemyKneel) dmg = Math.round(dmg * 1.5);
    if (!battle.elusiveUsed && battle.champ.trait === 'Elusive') {
      dmg = Math.max(1, Math.round(dmg / 2));
      battle.elusiveUsed = true;
    }
    return dmg;
  }

  function enemyAttackDamage(battle) {
    const isSpecial = battle.enemyMove === 'special';
    let dmg = isSpecial
      ? (battle.phase2 && battle.champ.special2 ? battle.champ.special2 : battle.champ.special)
      : battle.champ.strike;
    if (battle.weakened > 0) dmg = Math.max(1, Math.round(dmg / 2));
    if (battle.playerKneel) dmg = Math.round(dmg * 1.5);
    return dmg;
  }

  /** The enemy's move: its weighted pattern, nudged by the last turn (a provoked champion strikes). */
  function pickEnemyMove(battle) {
    const weights = { ...battle.champ.ai };
    if (battle.lastPlayerMove === 'provoke') weights.strike = (weights.strike ?? 0) + 0.25;
    if (battle.enemySp < enemySpecialCost(battle)) weights.special = 0;
    if (battle.enemyHp < battle.champ.hp * 0.3) weights.special = (weights.special ?? 0) + 0.1;
    return weightedPick(random, weights);
  }

  function timingQuality(distance, blind) {
    const perfect = blind ? TIMING.perfect / 2 : TIMING.perfect;
    const good = blind ? TIMING.good / 2 : TIMING.good;
    if (distance <= perfect) return { name: 'PERFECT', mult: 1.6 };
    if (distance <= good) return { name: 'GOOD', mult: 1.25 };
    return { name: 'HIT', mult: 1 };
  }

  function spGain(battle, amount) {
    const mult = battle.decree && battle.decree.id === 'doublesp' ? 2 : 1;
    return amount * mult;
  }

  /** Fill a duelist's Stagger gauge; at 100 they BREAK and kneel a turn. Returns event flags. */
  function addStagger(battle, target, amount) {
    let events = 0;
    // A Heavy champion's hits build 50% more stagger on her opponent.
    if (target === 'player' && battle.champ.trait === 'Heavy') amount = Math.round(amount * 1.5);
    if (target === 'enemy') {
      battle.enemyStagger = clamp(battle.enemyStagger + amount, 0, 100);
      if (battle.enemyStagger >= 100 && !battle.enemyKneel) {
        battle.enemyStagger = 0;
        battle.enemyKneel = true;
        battle.breakLine = `${battle.champ.name} BREAKS — she kneels, and takes +50% damage!`;
        battle.log.push(battle.breakLine);
        addCrowd(battle, CROWD_BREAK);
        events |= EVENT_BREAK;
      }
    } else {
      battle.playerStagger = clamp(battle.playerStagger + amount, 0, 100);
      if (battle.playerStagger >= 100 && !battle.playerKneel) {
        battle.playerStagger = 0;
        battle.playerKneel = true;
        battle.breakLine = 'Ren BREAKS — he kneels, and takes +50% damage!';
        battle.log.push(battle.breakLine);
        events |= EVENT_BREAK;
      }
    }
    return events;
  }

  function addCrowd(battle, amount) {
    battle.crowd = clamp(battle.crowd + amount, 0, 100);
    if (battle.crowd >= 100) {
      battle.crowd = 0;
      if (battle.crowdBoonNext === 'heal') {
        battle.playerHp = clamp(battle.playerHp + 25, 0, PLAYER.maxHp);
        battle.crowdBoon = 'CROWD FAVOR — the crowd roars: Ren recovers +25 HP!';
        battle.crowdBoonNext = 'sp';
      } else {
        battle.playerSp = PLAYER.spMax;
        battle.crowdBoon = 'CROWD FAVOR — the crowd roars: Ren\'s SP is full!';
        battle.crowdBoonNext = 'heal';
      }
      battle.log.push(battle.crowdBoon);
    }
  }

  /** Open the Counter QTE against an incoming special or hidden trick. */
  function openQte(battle, kind, damage, name, sub) {
    const hard = kind === 'trick';
    battle.qte = {
      kind, damage, name, sub,
      pos: 0, locked: false,
      zone: hard ? 0.12 : 0.18,
      sweep: hard ? 0.55 : 0.8,
      result: null,
    };
    battle.phase = PHASE_QTE;
    battle.anim = 0;
    battle.cutin = { name, sub, t: 0, dur: CUTIN_SECONDS, player: false };
    return EVENT_QTE;
  }

  /** Fire the champion's hidden-weapon trick: cut-in flash, then a hard Counter QTE. */
  function fireTrick(battle) {
    const champ = battle.champ;
    battle.trickFired = true;
    battle.trickQueued = null;
    const dmgByEffect = { dazzle: 8, dart: 10, beads: 12, sleep: 0, blind: 6, flare: 14, beam: 16 };
    const damage = dmgByEffect[champ.trickEffect] ?? 10;
    battle.log.push(`${champ.name} reaches for a hidden weapon — ${champ.trick}!`);
    return openQte(battle, 'trick', damage, `${champ.name} — ${champ.trick}`, champ.trickDesc);
  }

  /** Apply a failed trick's effect to the player. */
  function applyTrickEffect(battle) {
    const champ = battle.champ;
    const effect = champ.trickEffect;
    if (effect === 'dazzle') {
      battle.dazzled = 1;
      battle.log.push('The flash-stone dazzles Ren — his timing bar will sweep faster next turn!');
    } else if (effect === 'sleep') {
      battle.playerDrowsy = true;
      battle.log.push('Sleep-dust drifts over Ren... he sways, drowsy. He will lose his next turn!');
    } else if (effect === 'blind') {
      battle.blind = 1;
      battle.log.push('Blinding powder fills the air — Ren can barely see the timing bar!');
    }
  }

  /**
   * Resolve the player's locked-in command against the enemy's move. Returns event flags;
   * the renderer's animation timers are driven by step().
   */
  function resolveTurn(battle) {
    let events = 0;
    const champ = battle.champ;
    // One-turn banners from the previous turn are spent.
    battle.crowdBoon = null;
    battle.breakLine = null;
    const enemyX = FIELD.width * 0.72;
    const playerX = FIELD.width * 0.28;
    const midY = 300;

    // The First-hit-crit decree arms at the start of the turn it applies to.
    if (battle.decree && battle.decree.id === 'firstcrit') battle.firstCritPending = true;

    // Enemy skips a turn (Sweet Incense): she stands drowsy while Ren acts.
    let enemyMove;
    if (battle.enemySkipsTurn) {
      battle.enemySkipsTurn = false;
      enemyMove = 'drowsy';
      battle.log.push(`${champ.name} sways, drowsy from the Sweet Incense...`);
    } else if (battle.enemyKneel) {
      enemyMove = 'kneel';
      battle.enemyKneel = false;
      battle.log.push(`${champ.name} kneels, staggered — wide open!`);
    } else {
      enemyMove = pickEnemyMove(battle);
    }
    battle.enemyMove = enemyMove;

    // A kneeling or drowsy Ren loses the turn: the enemy strikes unopposed.
    let outcome;
    if (battle.playerMove === 'kneel' || battle.playerMove === 'drowsy') {
      outcome = 'lose';
    } else if (enemyMove === 'drowsy' || enemyMove === 'kneel') {
      outcome = (battle.playerMove === 'strike' || battle.playerMove === 'special') ? 'win' : 'standoff';
    } else {
      outcome = RPS[battle.playerMove][enemyMove];
    }
    // No Guard decree: Guard gives no counter and no shelter this turn.
    if (battle.decree && battle.decree.id === 'noguard' && battle.playerMove === 'guard') {
      outcome = 'standoff';
      battle.log.push('The Queen\'s Decree: NO GUARD — Ren\'s guard fails!');
    }
    battle.outcome = outcome;
    battle.turn += 1;

    const dealToEnemy = (dmg, label) => {
      battle.enemyHp = Math.max(0, battle.enemyHp - dmg);
      battle.playerSp = clamp(battle.playerSp + spGain(battle, PLAYER.spPerHit), 0, PLAYER.spMax);
      addFloat(battle, enemyX, midY - 40, `-${dmg}${label ? ` ${label}` : ''}`, '#f2c94c');
      events |= EVENT_HIT;
    };
    const dealToPlayer = (dmg, opts = {}) => {
      if (battle.playerEvade && !opts.ignoreEvade) {
        battle.playerEvade = false;
        battle.log.push('The Smoke Pellet hides Ren — the attack whiffs through smoke!');
        return 0;
      }
      battle.playerHp = Math.max(0, battle.playerHp - dmg);
      battle.playerSp = clamp(battle.playerSp + spGain(battle, PLAYER.spPerTaken), 0, PLAYER.spMax);
      battle.enemySp = clamp(battle.enemySp + PLAYER.spPerHit, 0, PLAYER.spMax);
      addFloat(battle, playerX, midY - 40, `-${dmg}`, '#e5534b');
      battle.shake = 0.35;
      events |= EVENT_HIT;
      return dmg;
    };

    // A Special or trick from the enemy opens the Counter QTE instead of landing at once.
    const enemySpecialLands = enemyMove === 'special'
      && (battle.playerMove === 'strike' || battle.playerMove === 'provoke');
    const enemySpecialBlocked = enemyMove === 'special'
      && (battle.playerMove === 'guard' || battle.playerMove === 'special');

    if (battle.playerMove === 'kneel' || battle.playerMove === 'drowsy') {
      const dmg = enemyAttackDamage(battle);
      dealToPlayer(dmg);
      battle.log.push(battle.playerMove === 'drowsy'
        ? `${champ.name} strikes while Ren sways, drowsy — ${dmg} damage!`
        : `${champ.name} strikes the kneeling challenger — ${dmg} damage!`);
      events |= addStagger(battle, 'player', STAGGER_WIN);
    } else if (battle.playerMove === 'strike' || battle.playerMove === 'special') {
      const isSpecial = battle.playerMove === 'special';
      if (isSpecial) {
        battle.playerSp = clamp(battle.playerSp - playerSpecialCost(battle), 0, PLAYER.spMax);
        battle.cutin = { name: 'Ren — RISING VERDICT', sub: 'The challenger answers in steel.', t: 0, dur: CUTIN_SECONDS, player: true };
        battle.phase = PHASE_CUTIN;
        battle.anim = 0;
        events |= EVENT_CUTIN | EVENT_SPECIAL;
      }
      if (outcome === 'win' || outcome === 'trade') {
        const dmg = playerAttackDamage(battle);
        const label = battle.timing.quality === 'PERFECT' ? 'CRIT!' : battle.timing.quality === 'GOOD' ? 'GOOD' : '';
        dealToEnemy(dmg, label);
        if (battle.timing.quality === 'PERFECT') {
          events |= EVENT_CRIT;
          addCrowd(battle, CROWD_CRIT);
        }
        battle.log.push(`Ren's ${isSpecial ? 'special' : 'strike'} lands for ${dmg}.`);
        events |= addStagger(battle, 'enemy', STAGGER_WIN);
        if (battle.weakened > 0) battle.weakened -= 1;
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
        events |= addStagger(battle, 'enemy', STAGGER_TRADE);
        events |= addStagger(battle, 'player', STAGGER_TRADE);
      } else if (outcome === 'lose') {
        // The enemy's blow lands first and interrupts the attack — unless it is a Special,
        // which opens the Counter QTE instead.
        if (enemySpecialLands) {
          events |= openQte(battle, 'special', champ.special, `${champ.name} — ${champ.specialName}`, champ.specialDesc);
          battle.log.push(`${champ.name} unleashes ${champ.specialName} — COUNTER IT!`);
        } else {
          const dmg = enemyAttackDamage(battle);
          dealToPlayer(dmg);
          battle.log.push(`${champ.name}'s ${enemyMove} interrupts Ren's attack!`);
          events |= addStagger(battle, 'player', STAGGER_WIN);
        }
        if (battle.weakened > 0) battle.weakened -= 1;
      }
      if (outcome === 'trade') {
        if (enemyMove === 'special') {
          events |= openQte(battle, 'special', Math.round(enemyAttackDamage(battle) / 2), `${champ.name} — ${champ.specialName}`, champ.specialDesc);
          battle.log.push('They trade blows — and her Special follows!');
        } else {
          const dmg = enemyAttackDamage(battle);
          dealToPlayer(dmg);
          battle.log.push(`They trade blows — ${champ.name} answers for ${dmg}.`);
          events |= addStagger(battle, 'player', STAGGER_TRADE);
        }
      }
    } else if (battle.playerMove === 'guard') {
      if (outcome === 'counter') {
        let dmg = PLAYER.counter + (enemyMove === 'special' ? 3 : 0);
        if (champ.trait === 'Pierce' && enemyMove === 'strike') {
          // Her Strike ignores half of Guard's reduction: half her strike slips through.
          dealToPlayer(Math.max(1, Math.round(champ.strike / 2)));
          battle.log.push(`Ophelia's daggers pierce Ren's guard — ${Math.max(1, Math.round(champ.strike / 2))} slips through!`);
        }
        dealToEnemy(dmg, 'COUNTER');
        battle.playerSp = clamp(battle.playerSp + spGain(battle, 8), 0, PLAYER.spMax);
        battle.log.push(`Ren guards ${enemyMove === 'special' ? champ.specialName : 'the strike'} and ripostes for ${dmg}.`);
        events |= EVENT_GUARD;
        events |= addStagger(battle, 'enemy', STAGGER_WIN);
      } else if (outcome === 'broken') {
        battle.playerHp = Math.max(0, battle.playerHp - 4);
        battle.playerSp = clamp(battle.playerSp - 10, 0, PLAYER.spMax);
        battle.enemySp = clamp(battle.enemySp + 10, 0, PLAYER.spMax);
        addFloat(battle, playerX, midY - 40, '-4 GUARD BROKEN', '#e5534b');
        battle.shake = 0.25;
        battle.log.push(`${champ.name}'s provoke shatters Ren's guard!`);
        events |= EVENT_PROVOKE;
      } else {
        battle.playerSp = clamp(battle.playerSp + spGain(battle, 10), 0, PLAYER.spMax);
        battle.enemySp = clamp(battle.enemySp + 10, 0, PLAYER.spMax);
        battle.log.push('Both duelists hold their ground. The crowd murmurs.');
      }
      if (battle.weakened > 0) battle.weakened -= 1;
    } else if (battle.playerMove === 'provoke') {
      if (outcome === 'win') {
        let dmg = 6;
        if (champ.trait === 'Reach') {
          dmg += 3;
          battle.log.push(`${champ.name}'s whip snaps from range — her Provoke chips 3 HP!`);
        }
        dealToEnemy(dmg, 'TAUNTED');
        battle.playerSp = clamp(battle.playerSp + spGain(battle, PLAYER.spProvoke), 0, PLAYER.spMax);
        battle.enemySp = clamp(battle.enemySp - 10, 0, PLAYER.spMax);
        battle.log.push(`Ren's taunt rattles ${champ.name} — she loses her poise.`);
        events |= EVENT_PROVOKE;
        addCrowd(battle, CROWD_PROVOKE);
        events |= addStagger(battle, 'enemy', STAGGER_WIN);
        if (battle.weakened > 0) battle.weakened -= 1;
      } else if (outcome === 'lose') {
        if (enemySpecialLands) {
          events |= openQte(battle, 'special', champ.special, `${champ.name} — ${champ.specialName}`, champ.specialDesc);
          battle.log.push(`${champ.name} answers the taunt with ${champ.specialName} — COUNTER IT!`);
        } else {
          const dmg = Math.round(enemyAttackDamage(battle) * 1.25);
          dealToPlayer(dmg);
          battle.log.push(`${champ.name} answers the taunt with steel — ${dmg} damage!`);
          events |= addStagger(battle, 'player', STAGGER_WIN);
        }
        if (battle.weakened > 0) battle.weakened -= 1;
      } else {
        battle.playerSp = clamp(battle.playerSp + spGain(battle, 10), 0, PLAYER.spMax);
        battle.enemySp = clamp(battle.enemySp + 10, 0, PLAYER.spMax);
        battle.log.push('Taunt meets taunt. The arena laughs.');
        events |= EVENT_PROVOKE;
      }
    }

    // An enemy Special that was blocked by Guard or clashed still opens its QTE window.
    if (enemySpecialBlocked && battle.phase !== PHASE_QTE && battle.phase !== PHASE_CUTIN) {
      events |= openQte(battle, 'special', Math.round(enemyAttackDamage(battle) / 2), `${champ.name} — ${champ.specialName}`, champ.specialDesc);
    }

    if (battle.phase !== PHASE_CUTIN && battle.phase !== PHASE_QTE) {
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
    // Demon Queen phase 2: at 50% HP the Mistress reveals her true form.
    if (champ.id === 'mistress' && !battle.phase2 && battle.enemyHp > 0 && battle.enemyHp <= champ.hp / 2) {
      battle.phase2 = true;
      battle.phase2Shown = true;
      battle.cutin = { name: 'THE DEMON QUEEN — TRUE FORM', sub: champ.special2Desc, t: 0, dur: CUTIN_SECONDS, player: false };
      battle.phase = PHASE_CUTIN;
      battle.anim = 0;
      battle.log.push('The Mistress sheds her mask — the Demon Queen stands revealed in crimson and gold!');
      events |= EVENT_PHASE2 | EVENT_CUTIN;
    }
    // Queue the hidden-weapon trick: once per duel, at ≤50% HP, or in answer to Ren's Special.
    if (!battle.trickFired && !battle.trickQueued && battle.enemyHp > 0) {
      const atHalf = battle.enemyHp <= champ.hp / 2;
      const answeredSpecial = battle.playerMove === 'special'
        && (battle.outcome === 'win' || battle.outcome === 'trade' || battle.outcome === 'clash');
      if (atHalf || answeredSpecial) battle.trickQueued = { effect: champ.trickEffect };
    }
    // The decree that applied this turn is spent; a new one is issued every 3rd turn.
    if (battle.decree) {
      battle.decree = null;
      battle.decreeBanner = null;
    }
    if (battle.turn > 0 && battle.turn % 3 === 0) {
      const decree = DECREES[Math.floor(random() * DECREES.length)];
      battle.decree = decree;
      battle.decreeBanner = decree;
      battle.log.push(`The Queen's Decree — ${decree.name}: ${decree.desc}`);
      events |= EVENT_DECREE;
    }
    if (battle.dazzled > 0) battle.dazzled -= 1;
    if (battle.blind > 0) battle.blind -= 1;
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
      battle.rank = rankFor(battle.scoreGain);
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
   * resolve at once; Items opens the item menu. Returns event flags (0 when not accepted).
   */
  function chooseCommand(command) {
    const battle = state.battle;
    if (!battle || battle.phase !== PHASE_CHOOSE) return 0;
    if (command === 'items') {
      battle.itemMenu = true;
      return 0;
    }
    if (command === 'special' && battle.playerSp < playerSpecialCost(battle)) return 0;
    battle.playerMove = command;
    if (command === 'strike' || command === 'special') {
      battle.phase = PHASE_TIMING;
      battle.timing.pos = 0;
      battle.timing.locked = false;
      return 0;
    }
    return resolveTurn(battle);
  }

  /** Close the item menu without using anything. */
  function closeItemMenu() {
    const battle = state.battle;
    if (battle) battle.itemMenu = false;
  }

  /**
   * Use an item from the item menu (or the Sleeve Needle during a Counter QTE).
   * Arena items: one of each per duel, three per run. Pouch: 3 charges per run.
   * Using an item does not consume the turn. Returns event flags (0 when not accepted).
   */
  function useItem(itemId) {
    const battle = state.battle;
    if (!battle) return 0;
    const champ = battle.champ;
    const pouch = POUCH_ITEMS.find((p) => p.id === itemId);
    const arena = ARENA_ITEMS.find((a) => a.id === itemId);
    if (!pouch && !arena) return 0;

    if (pouch) {
      if (state.pouchUsed >= POUCH_CHARGES) return 0;
      if (itemId === 'needle') {
        // Only meaningful while an enemy Special or trick is coming at Ren.
        if (battle.phase === PHASE_QTE && battle.qte) {
          state.pouchUsed += 1;
          battle.needleArmed = false;
          battle.itemMenu = false;
          battle.log.push('The Sleeve Needle flashes — the counter is guaranteed!');
          return resolveQte(battle, 0, true);
        }
        if (battle.phase !== PHASE_CHOOSE) return 0;
        state.pouchUsed += 1;
        battle.needleArmed = true;
        battle.itemMenu = false;
        battle.log.push('Ren palms a Sleeve Needle — the next counter is guaranteed.');
        return EVENT_ITEM;
      }
      if (battle.phase !== PHASE_CHOOSE) return 0;
      if (itemId === 'pellet') {
        state.pouchUsed += 1;
        battle.weakened = 2;
        battle.itemMenu = false;
        battle.log.push('A Flash Pellet bursts — her next two attacks are halved!');
        return EVENT_ITEM;
      }
      if (itemId === 'incense') {
        state.pouchUsed += 1;
        battle.enemySkipsTurn = true;
        battle.itemMenu = false;
        battle.log.push('Sweet Incense drifts over the arena... she sways, drowsy. She will skip a turn!');
        return EVENT_ITEM;
      }
      return 0;
    }

    // Arena items.
    if (battle.phase !== PHASE_CHOOSE) return 0;
    if (state.itemsUsedRun >= ARENA_ITEMS_PER_RUN) return 0;
    if (battle.itemsUsedDuel.includes(itemId)) return 0;
    state.itemsUsedRun += 1;
    battle.itemsUsedDuel.push(itemId);
    battle.itemMenu = false;
    if (itemId === 'drink') {
      battle.playerHp = clamp(battle.playerHp + 30, 0, PLAYER.maxHp);
      battle.log.push('Cheer Drink — Ren recovers +30 HP, courtesy of the house!');
    } else if (itemId === 'smoke') {
      battle.playerEvade = true;
      battle.log.push('Smoke Pellet readied — Ren will evade the next attack!');
    } else if (itemId === 'rose') {
      battle.log.push('A Golden Rose is tossed into the ring — the crowd gasps!');
      const ev = addStagger(battle, 'enemy', 50);
      if (!(ev & EVENT_BREAK)) battle.log.push(`${champ.name}'s stagger surges!`);
      return EVENT_ITEM | ev;
    }
    return EVENT_ITEM;
  }

  /**
   * Lock the timing bar at its current position (interactive play), or at a forced distance
   * from the sweet spot (autopilot: 0 = perfect, 1 = a whiff). Returns event flags.
   */
  function lockTiming(forcedDistance) {
    const battle = state.battle;
    if (!battle || battle.phase !== PHASE_TIMING) return 0;
    const distance = forcedDistance === undefined ? Math.abs(battle.timing.pos - 0.5) : forcedDistance;
    const quality = timingQuality(distance, battle.blind > 0);
    battle.timing.quality = quality.name;
    battle.timing.mult = quality.mult;
    battle.timing.locked = true;
    state.timingTotal += 1;
    if (quality.name === 'PERFECT') state.timingPerfect += 1;
    else if (quality.name === 'GOOD') state.timingGood += 1;
    return resolveTurn(battle);
  }

  /**
   * Resolve the Counter QTE: lock at `forcedDistance` from the gold zone's centre (0 =
   * dead centre), or at the live position. A guaranteed counter (Sleeve Needle) always
   * succeeds. Success halves a Special's damage and grants SP, or negates a trick outright.
   */
  function resolveQte(battle, forcedDistance, guaranteed) {
    const qte = battle.qte;
    if (!qte) return 0;
    const distance = forcedDistance === undefined ? Math.abs(qte.pos - 0.5) : forcedDistance;
    const success = guaranteed || battle.needleArmed || distance <= qte.zone;
    battle.needleArmed = false;
    qte.locked = true;
    qte.result = success ? 'COUNTERED!' : 'TOO LATE';
    let events = 0;
    const enemyX = FIELD.width * 0.72;
    const playerX = FIELD.width * 0.28;
    const midY = 300;
    if (success) {
      if (qte.kind === 'special') {
        const dmg = Math.round(qte.damage / 2);
        battle.playerHp = Math.max(0, battle.playerHp - dmg);
        battle.playerSp = clamp(battle.playerSp + 15, 0, PLAYER.spMax);
        addFloat(battle, playerX, midY - 40, `-${dmg} COUNTERED`, '#4fc3f7');
        battle.log.push(`Ren counters ${battle.champ.name}'s special — half damage, +15 SP!`);
      } else {
        battle.playerSp = clamp(battle.playerSp + 20, 0, PLAYER.spMax);
        battle.log.push(`Ren counters the hidden weapon — negated! +20 SP.`);
      }
      events |= EVENT_HIT;
    } else {
      const dmg = qte.damage;
      if (dmg > 0) {
        battle.playerHp = Math.max(0, battle.playerHp - dmg);
        addFloat(battle, playerX, midY - 40, `-${dmg}`, '#e5534b');
        battle.shake = 0.35;
      }
      if (qte.kind === 'trick') applyTrickEffect(battle);
      battle.log.push(`The ${qte.kind === 'trick' ? battle.champ.trick : battle.champ.specialName} lands full — ${dmg} damage!`);
      events |= EVENT_HIT;
    }
    battle.qte = null;
    battle.phase = PHASE_RESOLVE;
    battle.anim = 0;
    return events;
  }

  /** Lock the Counter QTE from play (interactive or autopilot). */
  function lockQte(forcedDistance) {
    const battle = state.battle;
    if (!battle || battle.phase !== PHASE_QTE) return 0;
    return resolveQte(battle, forcedDistance, false);
  }

  /** One fixed step: advance the timing sweep, animations, floats and shake. */
  function step(dt) {
    const battle = state.battle;
    if (!battle) return 0;
    let events = 0;
    // Ghost HP drains toward the real value, for the ghost-drain bars.
    const drain = (ghost, real) => (ghost > real ? Math.max(real, ghost - dt * 60) : real);
    battle.playerHpGhost = drain(battle.playerHpGhost, battle.playerHp);
    battle.enemyHpGhost = drain(battle.enemyHpGhost, battle.enemyHp);
    if (battle.phase === PHASE_CHOOSE) {
      // A drowsy or kneeling Ren loses the turn automatically.
      if (battle.playerDrowsy) {
        battle.playerDrowsy = false;
        battle.playerMove = 'drowsy';
        battle.itemMenu = false;
        events |= resolveTurn(battle);
      } else if (battle.playerKneel) {
        battle.playerKneel = false;
        battle.playerMove = 'kneel';
        battle.itemMenu = false;
        events |= resolveTurn(battle);
      }
    } else if (battle.phase === PHASE_TIMING) {
      battle.timing.pos += dt / sweepSeconds(battle);
      if (battle.timing.pos >= 1) {
        // The bar ran out: a late, weak hit.
        battle.timing.quality = 'LATE';
        battle.timing.mult = 0.7;
        battle.timing.locked = true;
        state.timingTotal += 1;
        events |= resolveTurn(battle);
      }
    } else if (battle.phase === PHASE_QTE) {
      const qte = battle.qte;
      if (battle.cutin) battle.cutin.t += dt;
      if (qte) {
        qte.pos += dt / qte.sweep;
        if (qte.pos >= 1) events |= resolveQte(battle, 1, false);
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
        if (battle.phase === PHASE_RESOLVE) {
          // The hidden-weapon trick fires once the dust settles.
          if (battle.trickQueued && battle.enemyHp > 0) {
            events |= fireTrick(battle);
          } else {
            battle.phase = PHASE_CHOOSE;
          }
        }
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
    closeItemMenu,
    useItem,
    lockTiming,
    lockQte,
    step,
    advanceRung,
    spendCredit,
    accuracy,
    PHASE_CHOOSE,
    PHASE_TIMING,
    PHASE_QTE,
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

/** The item menu entries the HUD offers right now, with their disabled reasons. */
export function availableItems(worldState) {
  const battle = worldState.battle;
  const out = [];
  for (const item of ARENA_ITEMS) {
    const used = battle ? battle.itemsUsedDuel.includes(item.id) : false;
    out.push({
      ...item,
      kind: 'arena',
      disabled: !battle || used || worldState.itemsUsedRun >= ARENA_ITEMS_PER_RUN,
      reason: used ? 'used this duel' : worldState.itemsUsedRun >= ARENA_ITEMS_PER_RUN ? 'run limit reached' : '',
    });
  }
  for (const item of POUCH_ITEMS) {
    const inQte = battle && battle.phase === 'qte';
    out.push({
      ...item,
      kind: 'pouch',
      chargesLeft: Math.max(0, POUCH_CHARGES - worldState.pouchUsed),
      disabled: worldState.pouchUsed >= POUCH_CHARGES
        || (item.id === 'needle' && battle && battle.phase !== 'choose' && !inQte)
        || (item.id !== 'needle' && battle && battle.phase !== 'choose'),
      reason: worldState.pouchUsed >= POUCH_CHARGES ? 'pouch empty' : '',
    });
  }
  return out;
}
