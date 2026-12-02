// The game's rules and state, with no drawing and no browser in it: the Queen's Tower
// of eight champions, the turn-based command duel over a rock-paper-scissors core, the
// SP gauge, the timing bar, score and the gallery, plus the polish systems — weapon
// traits, hidden-weapon tricks, the player's hidden-weapon pouch, Stagger/BREAK,
// Queen's Decrees, Crowd Favor, the Counter QTE and the Demon Queen's phase 2 — and
// the roguelite loop (v4): finishers, Valor settlement, permanent growth and skills,
// affinity sparring with intel, and Colette's shop with her hidden duel — and the v5
// layer: the head maid Seraphine, the Revelation lore and codex, and the three endings.
// step() advances one fixed step and returns what happened as bit flags, so the caller
// can react without the world knowing about screens or sound. Nothing here allocates
// after createWorld returns (except log strings and damage floats).
import { AFFINITY_GAIN, AFFINITY_POUCH_ITEMS, AFFINITY_REWARDS, ARENA_ITEMS, CHAMPIONS, CHARM_SLOTS, COLETTE, COLETTE_UNLOCK_SPEND, COMMANDS, DECREES, ENDINGS, FIELD, FINISHERS, FINISHER_BASE, FINISHER_PER_FLOOR, FINISHER_ZONE, FINISHER_ZONE_INTEL, HEADMAID, LORE_CODEX, PLAYER, POUCH_CHARGES, ARENA_ITEMS_PER_RUN, POUCH_ITEMS, RPS, SCORE, SHOP_ITEMS, SKILLS, SP_COST, TIMING, TOWER_SCALE, UPGRADES, VALOR, rankFor, upgradeCost } from './config.js';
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
export const EVENT_FINISHER = 8192;

/** How long a resolution animation plays, in seconds. */
const RESOLVE_SECONDS = 0.7;
/** How long a special-move cut-in banner stays up, in seconds. */
const CUTIN_SECONDS = 0.95;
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
    // Run state: the tower floor reached (0-based), the score, and the run's
    // performance totals for the Valor settlement.
    rung: 0,
    score: 0,
    // Timing accuracy across the run, for the score bonus.
    timingTotal: 0,
    timingGood: 0,
    timingPerfect: 0,
    // Gallery unlocks: one per tower champion, plus Colette at index 8 and the
    // head maid Seraphine at index 9.
    gallery: [...CHAMPIONS, COLETTE, HEADMAID].map(() => false),
    // Arena items used this run and pouch charges used (limits grow with shop stock).
    itemsUsedRun: 0,
    pouchUsed: 0,
    pouchCharges: POUCH_CHARGES,
    arenaPerRun: ARENA_ITEMS_PER_RUN,
    // Per-run performance totals, settled into Valor when the run ends.
    run: freshRunStats(),
    // Second Wind, once per run.
    secondWindUsed: false,
    // The last settlement (null until a run settles).
    settlement: null,
    // Meta-progression: persists across runs for the whole session. reset() never
    // touches it — a new run keeps everything Ren has earned.
    meta: freshMeta(),
    // Battle state (null outside a battle).
    battle: null,
  };

  /** A fresh per-run performance record. */
  function freshRunStats() {
    return {
      damageDealt: 0,
      champHpFaced: 0,
      turns: 0,
      breaks: 0,
      crits: 0,
      qteCounters: 0,
      floorsCleared: 0,
    };
  }

  /** A fresh meta-progression record. */
  function freshMeta() {
    return {
      valor: 0,
      upgrades: { power: 0, guard: 0, vitality: 0, spirit: 0, technique: 0 },
      skills: [],
      affinity: {},
      intel: [],
      unlockedPouch: [],
      equipment: [],
      shopOwned: {},
      shopSpent: 0,
      coletteUnlocked: false,
      coletteBeaten: false,
      highestFloor: 0,
      runs: 0,
      // v5: the tower cleared at least once, the head maid beaten (which reveals
      // the Revelation), and the endings seen so far.
      towerCleared: false,
      maidBeaten: false,
      revelationSeen: false,
      endingsSeen: {},
    };
  }

  /** Ren's effective stats from permanent growth, skills and equipment. */
  function effectiveStats() {
    const meta = state.meta;
    const up = meta.upgrades;
    const has = (id) => meta.equipment.includes(id);
    const skill = (id) => meta.skills.includes(id);
    return {
      maxHp: PLAYER.maxHp + 12 * up.vitality + (has('charmVitality') ? 15 : 0),
      damageMult: 1 + 0.10 * up.power + (has('charmPower') ? 0.08 : 0),
      guardReduction: 0.04 * up.guard,
      spGainMult: 1 + 0.12 * up.spirit,
      critChance: 0.05 * up.technique + (has('charmTechnique') ? 0.05 : 0),
      timingBonus: 0.008 * up.technique,
      startSp: 40 + (skill('spSurge') ? 30 : 0) + (has('charmSpirit') ? 15 : 0),
      valorMult: 1 + (has('charmValor') ? 0.10 : 0) + (skill('goldenTongue') ? 0.15 : 0),
      // Golden Tongue and the Head Maid's Blessing both cut shop prices, and stack.
      shopDiscount: (skill('goldenTongue') ? 0.75 : 1) * (skill('maidsBlessing') ? 0.85 : 1),
    };
  }

  /** A champion's tower-scaled stats for a floor: floors 3+ out-stat a fresh Ren. */
  function scaledChamp(champ, floorIndex) {
    const hpScale = 1 + TOWER_SCALE.hpPerFloor * floorIndex;
    const dmgScale = 1 + TOWER_SCALE.dmgPerFloor * floorIndex;
    return {
      ...champ,
      hp: Math.round(champ.hp * hpScale),
      strike: Math.round(champ.strike * dmgScale),
      special: Math.round(champ.special * dmgScale),
      special2: champ.special2 ? Math.round(champ.special2 * dmgScale) : undefined,
      counter: champ.counter,
    };
  }

  function newBattle(champ, floorIndex, opts = {}) {
    const stats = effectiveStats();
    const scaled = scaledChamp(champ, floorIndex);
    return {
      champ: scaled,
      floorIndex,
      spar: !!opts.spar,
      colette: !!opts.colette,
      maid: !!opts.maid,
      playerMaxHp: stats.maxHp,
      damageMult: stats.damageMult,
      guardReduction: stats.guardReduction,
      spGainMult: stats.spGainMult,
      critChance: stats.critChance,
      timingBonus: stats.timingBonus,
      intelHeld: state.meta.intel.includes(champ.id),
      playerHp: stats.maxHp,
      enemyHp: scaled.hp,
      playerHpGhost: stats.maxHp,
      enemyHpGhost: scaled.hp,
      playerSp: stats.startSp,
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
      // Battle juice, visual only: a hit-stop freeze after solid hits, and a
      // shatter flash when a BREAK lands. Neither touches any rule or number.
      hitstop: 0,
      breakFlash: 0,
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
      evadeCount: 0,
      dazzled: 0,
      blind: 0,
      needleArmed: false,
      itemsUsedDuel: [],
      itemMenu: false,
      elusiveUsed: false,
      firstCritPending: false,
      breakLine: null,
      // The finisher: armed at 25% HP, telegraphed one turn, then fired.
      finisherArmed: false,
      finisherFired: false,
      finisherLine: null,
      // Per-duel affinity counters (sparring).
      duelBreaks: 0,
      duelCrits: 0,
    };
  }

  function reset() {
    state.rung = 0;
    state.score = 0;
    state.timingTotal = 0;
    state.timingGood = 0;
    state.timingPerfect = 0;
    state.itemsUsedRun = 0;
    state.pouchUsed = 0;
    state.pouchCharges = POUCH_CHARGES + (state.meta.shopOwned.pouchPlus || 0);
    state.arenaPerRun = ARENA_ITEMS_PER_RUN + (state.meta.shopOwned.arenaPlus || 0);
    state.run = freshRunStats();
    state.secondWindUsed = false;
    state.settlement = null;
    for (let i = 0; i < state.gallery.length; i += 1) state.gallery[i] = false;
    state.battle = null;
  }

  /** Start a fresh tower run: run stats and per-run limits reset, meta kept. */
  function startRun() {
    state.rung = 0;
    state.score = 0;
    state.timingTotal = 0;
    state.timingGood = 0;
    state.timingPerfect = 0;
    state.itemsUsedRun = 0;
    state.pouchUsed = 0;
    state.pouchCharges = POUCH_CHARGES + (state.meta.shopOwned.pouchPlus || 0);
    state.arenaPerRun = ARENA_ITEMS_PER_RUN + (state.meta.shopOwned.arenaPlus || 0);
    state.run = freshRunStats();
    state.secondWindUsed = false;
    state.settlement = null;
    state.battle = null;
  }

  function startBattle(rung) {
    state.battle = newBattle(CHAMPIONS[rung], rung);
    state.run.champHpFaced += state.battle.champ.hp;
    state.battle.log.push(`${CHAMPIONS[rung].name} — ${CHAMPIONS[rung].title} — takes the stage.`);
    return state.battle;
  }

  /** A sparring duel in the Salon against a defeated champion — or, once beaten,
   *  the head maid or Colette — at her floor stats. */
  function startSpar(champId) {
    if (champId === 'colette') {
      if (!state.meta.coletteBeaten) return null;
      state.battle = newBattle(COLETTE, CHAMPIONS.length, { spar: true });
      state.battle.log.push('Sparring with Colette — no tower at stake, only pride.');
      return state.battle;
    }
    const roster = [...CHAMPIONS, HEADMAID];
    const index = roster.findIndex((c) => c.id === champId);
    if (index < 0) return null;
    state.battle = newBattle(roster[index], index, { spar: true });
    state.battle.log.push(`Sparring with ${roster[index].name} — no tower at stake, only pride.`);
    return state.battle;
  }

  /** The hidden 9th duel: Colette, the shopkeeper, at the counter. */
  function startColetteDuel() {
    if (!state.meta.coletteUnlocked) return null;
    state.battle = newBattle(COLETTE, CHAMPIONS.length, { colette: true });
    state.battle.log.push('Colette closes the ledger, rolls her shoulders, and takes the stage.');
    return state.battle;
  }

  /**
   * The second hidden duel: the head maid Seraphine, granted only after Ren has
   * both cleared the tower once AND beaten Colette. She is the strongest duel in
   * the game — her floor stats sit above the Queen's floor-8 form.
   */
  function startHeadMaidDuel() {
    if (!state.meta.towerCleared || !state.meta.coletteBeaten) return null;
    state.battle = newBattle(HEADMAID, CHAMPIONS.length, { maid: true });
    state.battle.log.push('Seraphine sets down her silver tray, straightens her apron, and takes the stage.');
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

  /** How fast the timing bar sweeps this turn: Swift champions, Haste, dazzle, phase 2 —
   *  and the head maid's Impeccable trait, the fastest bar in the game. */
  function sweepSeconds(battle) {
    let seconds = TIMING.sweepSeconds;
    if (battle.champ.trait === 'Swift') seconds *= 0.72;
    if (battle.champ.trait === 'Impeccable') seconds *= 0.6;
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
    let dmg = Math.round(base * mult * battle.damageMult);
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
    dmg = Math.max(1, Math.round(dmg * (1 - battle.guardReduction)));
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

  function timingQuality(distance, blind, bonus) {
    const perfect = (blind ? TIMING.perfect / 2 : TIMING.perfect) + (bonus || 0);
    const good = (blind ? TIMING.good / 2 : TIMING.good) + (bonus || 0);
    if (distance <= perfect) return { name: 'PERFECT', mult: 1.6 };
    if (distance <= good) return { name: 'GOOD', mult: 1.25 };
    return { name: 'HIT', mult: 1 };
  }

  function spGain(battle, amount) {
    const mult = battle.decree && battle.decree.id === 'doublesp' ? 2 : 1;
    return Math.round(amount * mult * battle.spGainMult);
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
        if (!battle.spar) state.run.breaks += 1;
        battle.duelBreaks += 1;
        // The BREAK lands with a beat: a longer hit-stop and a shatter flash.
        battle.hitstop = Math.max(battle.hitstop, 0.18);
        battle.breakFlash = 0.6;
        events |= EVENT_BREAK;
      }
    } else {
      battle.playerStagger = clamp(battle.playerStagger + amount, 0, 100);
      if (battle.playerStagger >= 100 && !battle.playerKneel) {
        battle.playerStagger = 0;
        battle.playerKneel = true;
        battle.breakLine = 'Ren BREAKS — he kneels, and takes +50% damage!';
        battle.log.push(battle.breakLine);
        battle.hitstop = Math.max(battle.hitstop, 0.18);
        battle.breakFlash = 0.6;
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
        battle.playerHp = clamp(battle.playerHp + 25, 0, battle.playerMaxHp);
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

  /** Open the Counter QTE against an incoming special, hidden trick or finisher. */
  function openQte(battle, kind, damage, name, sub) {
    const hard = kind === 'trick';
    const rose = state.meta.skills.includes('roseStep') ? 0.04 : 0;
    let zone = hard ? 0.12 : 0.18;
    let sweep = hard ? 0.55 : 0.8;
    if (kind === 'finisher') {
      // The finisher's window is brutally narrow — unless Ren holds intel on her,
      // or has learned the Rose Step.
      zone = battle.intelHeld ? FINISHER_ZONE_INTEL : FINISHER_ZONE;
      zone += rose;
      sweep = 0.5;
    } else {
      zone += rose;
      if (hard && battle.intelHeld) zone = 0.20 + rose;
    }
    battle.qte = {
      kind, damage, name, sub,
      pos: 0, locked: false,
      zone,
      sweep,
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
    const dmgByEffect = { dazzle: 8, dart: 10, beads: 12, sleep: 0, blind: 6, flare: 14, beam: 16, coins: 12, tray: 14 };
    const damage = dmgByEffect[champ.trickEffect] ?? 10;
    battle.log.push(`${champ.name} reaches for a hidden weapon — ${champ.trick}!`);
    return openQte(battle, 'trick', damage, `${champ.name} — ${champ.trick}`, champ.trickDesc);
  }

  /**
   * Fire the champion's finisher: telegraphed a turn ahead, it opens a hard Counter
   * QTE. Success evades it entirely; failure is massive damage. Imported from
   * config so the numbers stay in one place.
   */
  function fireFinisher(battle) {
    const champ = battle.champ;
    battle.finisherFired = true;
    battle.finisherArmed = false;
    battle.itemMenu = false;
    const damage = FINISHER_BASE + FINISHER_PER_FLOOR * battle.floorIndex;
    battle.log.push(`${champ.name} unleashes her finisher — COUNTER IT OR FALL!`);
    return openQte(battle, 'finisher', damage, `${champ.name} — ${FINISHERS[champ.id]?.name ?? 'Finisher'}`, FINISHERS[champ.id]?.desc ?? 'A certain-kill strike.');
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
    } else if (effect === 'coins') {
      battle.playerSp = Math.max(0, battle.playerSp - 10);
      battle.log.push('Colette\'s coins scatter Ren\'s focus — he loses 10 SP!');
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
    if (!battle.spar) state.run.turns += 1;

    const dealToEnemy = (dmg, label) => {
      battle.enemyHp = Math.max(0, battle.enemyHp - dmg);
      battle.playerSp = clamp(battle.playerSp + spGain(battle, PLAYER.spPerHit), 0, PLAYER.spMax);
      if (!battle.spar) state.run.damageDealt += dmg;
      addFloat(battle, enemyX, midY - 40, `-${dmg}${label ? ` ${label}` : ''}`, '#d8b56a');
      // Hit-stop: a solid hit freezes the frame briefly, a crit longer.
      battle.hitstop = Math.max(battle.hitstop, label && label.includes('CRIT') ? 0.12 : 0.05);
      events |= EVENT_HIT;
    };
    const dealToPlayer = (dmg, opts = {}) => {
      if (battle.evadeCount > 0 && !opts.ignoreEvade) {
        battle.evadeCount -= 1;
        battle.log.push('Ren slips away — the attack whiffs through smoke and silver!');
        return 0;
      }
      battle.playerHp = Math.max(0, battle.playerHp - dmg);
      battle.playerSp = clamp(battle.playerSp + spGain(battle, PLAYER.spPerTaken), 0, PLAYER.spMax);
      battle.enemySp = clamp(battle.enemySp + PLAYER.spPerHit, 0, PLAYER.spMax);
      // The Merchant's trait: her strikes drain Ren's SP.
      if (battle.champ.trait === 'Merchant') {
        battle.playerSp = Math.max(0, battle.playerSp - 5);
      }
      addFloat(battle, playerX, midY - 40, `-${dmg}`, '#c96a5e');
      battle.shake = 0.35;
      battle.hitstop = Math.max(battle.hitstop, 0.06);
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
        // Guard Counter: the riposte reflects half the incoming blow as well.
        if (state.meta.skills.includes('guardCounter')) {
          const reflect = Math.max(1, Math.round(enemyAttackDamage(battle) * 0.5));
          dealToEnemy(reflect, 'REFLECT');
          battle.log.push(`Guard Counter — Ren reflects ${reflect} damage back!`);
        }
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
        battle.hitstop = Math.max(battle.hitstop, 0.06);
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

    // Mid-fight line, once, when the champion drops below half health: the expression
    // arc — the moment the strong realise they are the weaker one. A brief portrait
    // close-up beat (wavering expression + a shaken line) plays before the fight
    // continues; the Queen and the head maid get the most dramatic version. If a
    // special cut-in or a QTE is already playing, the line still lands in the log.
    if (!battle.midShown && battle.enemyHp > 0 && battle.enemyHp <= champ.hp / 2) {
      battle.midShown = true;
      battle.midLine = champ.mid;
      battle.log.push(champ.mid);
      if (battle.phase === PHASE_RESOLVE) {
        const dramatic = champ.id === 'mistress' || champ.id === 'maid';
        battle.cutin = {
          name: champ.name, sub: champ.mid, t: 0, dur: CUTIN_SECONDS, player: false,
          waver: true, expression: dramatic ? 'desperate' : 'strained',
        };
        battle.phase = PHASE_CUTIN;
        battle.anim = 0;
      }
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
    // The finisher: at 25% HP she telegraphs it one turn ahead — the wall that
    // pushes Ren into the growth loop. It fires at the start of the next turn.
    if (!battle.finisherArmed && !battle.finisherFired && battle.enemyHp > 0
      && battle.enemyHp <= champ.hp * 0.25) {
      battle.finisherArmed = true;
      const fin = FINISHERS[champ.id];
      battle.finisherLine = `${champ.name} is gathering her finishing strike — ${fin ? fin.name : 'Finisher'}!`;
      battle.log.push(battle.finisherLine);
      events |= EVENT_FINISHER;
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
      if (battle.colette) {
        // The hidden duel: Colette yields Golden Tongue and her gallery poster.
        battle.scoreGain = 0;
        battle.scoreLines = ['Colette yields — Golden Tongue learned!'];
        battle.rank = 'S';
        state.gallery[8] = true;
        state.meta.coletteBeaten = true;
        if (!state.meta.skills.includes('goldenTongue')) state.meta.skills.push('goldenTongue');
        battle.log.push('Colette yields the counter — and her best secret.');
      } else if (battle.maid) {
        // The second hidden duel: Seraphine yields the Head Maid's Blessing, her
        // gallery poster, and the Revelation — told to Ren directly.
        battle.scoreGain = 0;
        battle.scoreLines = ['The head maid yields — the Revelation is yours!'];
        battle.rank = 'S';
        state.gallery[9] = true;
        state.meta.maidBeaten = true;
        state.meta.revelationSeen = true;
        if (!state.meta.skills.includes('maidsBlessing')) state.meta.skills.push('maidsBlessing');
        battle.log.push('Seraphine yields — and tells Ren the truth about the Queen.');
      } else if (battle.spar) {
        battle.scoreGain = 0;
        battle.scoreLines = ['Sparring — no score, only pride and affinity.'];
        battle.rank = null;
      } else {
        battle.scoreGain = scoreWin(battle);
        state.score += battle.scoreGain;
        battle.rank = rankFor(battle.scoreGain);
        state.gallery[state.rung] = true;
        state.run.floorsCleared += 1;
        if (state.rung >= CHAMPIONS.length - 1) state.meta.towerCleared = true;
      }
      battle.log.push(`${battle.champ.name} yields the rung.`);
      battle.phase = PHASE_AFTERMATH;
      battle.anim = 0;
      return EVENT_WIN;
    }
    if (battle.playerHp <= 0) {
      // Second Wind: revive once per run at 30% HP.
      if (!battle.spar && state.meta.skills.includes('secondWind') && !state.secondWindUsed) {
        state.secondWindUsed = true;
        battle.playerHp = Math.max(1, Math.round(battle.playerMaxHp * 0.3));
        battle.playerHpGhost = battle.playerHp;
        battle.result = null;
        battle.phase = PHASE_CHOOSE;
        battle.anim = 0;
        battle.log.push('SECOND WIND — Ren rises again at 30% HP!');
        return 0;
      }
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
    // The finisher fires at the start of the turn after it was telegraphed —
    // but only once Ren commits to a command, so the telegraph turn is his to
    // prepare with (items, the Sleeve Needle). It interrupts whatever he picks.
    if (battle.finisherArmed && !battle.finisherFired) return fireFinisher(battle);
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
   * Arena items: one of each per duel, up to the run's allowance. Pouch: charges per
   * run (grown by shop stock). Affinity unlocks extra pouch item types, sharing the
   * same charges. Using an item does not consume the turn. Returns event flags
   * (0 when not accepted).
   */
  function useItem(itemId) {
    const battle = state.battle;
    if (!battle) return 0;
    const champ = battle.champ;
    const pouch = POUCH_ITEMS.find((p) => p.id === itemId)
      || AFFINITY_POUCH_ITEMS.find((p) => p.id === itemId);
    const arena = ARENA_ITEMS.find((a) => a.id === itemId);
    if (!pouch && !arena) return 0;

    if (pouch) {
      if (state.pouchUsed >= state.pouchCharges) return 0;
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
      if (itemId === 'moonpetal') {
        state.pouchUsed += 1;
        battle.playerHp = clamp(battle.playerHp + 40, 0, battle.playerMaxHp);
        battle.itemMenu = false;
        battle.log.push('Moonpetal Tonic — Ren recovers +40 HP, sweet as moonlight!');
        return EVENT_ITEM;
      }
      if (itemId === 'thorn') {
        state.pouchUsed += 1;
        battle.enemyHp = Math.max(0, battle.enemyHp - 25);
        if (!battle.spar) state.run.damageDealt += 25;
        battle.itemMenu = false;
        battle.log.push('A Thorn Charm bursts — 25 damage and her stagger surges!');
        const ev = addStagger(battle, 'enemy', 50);
        if (battle.enemyHp <= 0) return EVENT_ITEM | ev | finishBattle(battle);
        return EVENT_ITEM | ev;
      }
      if (itemId === 'veil') {
        state.pouchUsed += 1;
        battle.evadeCount = 2;
        battle.itemMenu = false;
        battle.log.push('A Silver Veil settles over Ren — he will evade the next two attacks!');
        return EVENT_ITEM;
      }
      return 0;
    }

    // Arena items.
    if (battle.phase !== PHASE_CHOOSE) return 0;
    if (state.itemsUsedRun >= state.arenaPerRun) return 0;
    if (battle.itemsUsedDuel.includes(itemId)) return 0;
    state.itemsUsedRun += 1;
    battle.itemsUsedDuel.push(itemId);
    battle.itemMenu = false;
    if (itemId === 'drink') {
      battle.playerHp = clamp(battle.playerHp + 30, 0, battle.playerMaxHp);
      battle.log.push('Cheer Drink — Ren recovers +30 HP, courtesy of the house!');
    } else if (itemId === 'smoke') {
      battle.evadeCount = 1;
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
    const quality = timingQuality(distance, battle.blind > 0, battle.timingBonus);
    // Technique: a flat crit chance on any landed attack, on top of the timing bar.
    if (quality.name !== 'PERFECT' && random() < battle.critChance) {
      quality.name = 'PERFECT';
      quality.mult = 1.6;
    }
    battle.timing.quality = quality.name;
    battle.timing.mult = quality.mult;
    battle.timing.locked = true;
    state.timingTotal += 1;
    if (quality.name === 'PERFECT') {
      state.timingPerfect += 1;
      if (!battle.spar) state.run.crits += 1;
      battle.duelCrits += 1;
    } else if (quality.name === 'GOOD') state.timingGood += 1;
    return resolveTurn(battle);
  }

  /** Finisher damage after Intel, Queen's Bane and Guard reductions. */
  function finisherDamage(battle, raw) {
    let dmg = raw;
    if (battle.intelHeld) dmg = Math.round(dmg * 0.5);
    if (state.meta.skills.includes('queensBane')) dmg = Math.round(dmg * 0.7);
    dmg = Math.max(1, Math.round(dmg * (1 - battle.guardReduction)));
    return dmg;
  }

  /**
   * Resolve the Counter QTE: lock at `forcedDistance` from the gold zone's centre (0 =
   * dead centre), or at the live position. A guaranteed counter (Sleeve Needle) always
   * succeeds. Success halves a Special's damage and grants SP, negates a trick outright,
   * or evades a finisher entirely. A failed finisher is massive damage (halved with
   * intel, reduced by Queen's Bane and Guard).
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
      if (qte.kind === 'finisher') {
        battle.playerSp = clamp(battle.playerSp + 20, 0, PLAYER.spMax);
        battle.log.push(`Ren slips past ${battle.champ.name}'s finisher — untouched! +20 SP.`);
      } else if (qte.kind === 'special') {
        const dmg = Math.round(qte.damage / 2);
        battle.playerHp = Math.max(0, battle.playerHp - dmg);
        battle.playerSp = clamp(battle.playerSp + 15, 0, PLAYER.spMax);
        addFloat(battle, playerX, midY - 40, `-${dmg} COUNTERED`, '#4fc3f7');
        battle.hitstop = Math.max(battle.hitstop, 0.06);
        battle.log.push(`Ren counters ${battle.champ.name}'s special — half damage, +15 SP!`);
      } else {
        battle.playerSp = clamp(battle.playerSp + 20, 0, PLAYER.spMax);
        battle.log.push(`Ren counters the hidden weapon — negated! +20 SP.`);
      }
      if (!battle.spar) state.run.qteCounters += 1;
      events |= EVENT_HIT;
    } else {
      const dmg = qte.kind === 'finisher' ? finisherDamage(battle, qte.damage) : qte.damage;
      if (dmg > 0) {
        battle.playerHp = Math.max(0, battle.playerHp - dmg);
        addFloat(battle, playerX, midY - 40, `-${dmg}`, '#c96a5e');
        battle.shake = 0.35;
        battle.hitstop = Math.max(battle.hitstop, 0.06);
      }
      if (qte.kind === 'trick') applyTrickEffect(battle);
      if (qte.kind === 'finisher') {
        battle.log.push(`The finisher lands full — ${dmg} damage!${battle.intelHeld ? ' (Intel held — halved.)' : ''}`);
      } else {
        battle.log.push(`The ${qte.kind === 'trick' ? battle.champ.trick : battle.champ.specialName} lands full — ${dmg} damage!`);
      }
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
    // Hit-stop: while it runs the whole duel freezes for a beat — timing bar,
    // animations and floats alike. It is visual only; no rule reads it. The
    // shatter flash still fades in real time through the freeze.
    if (battle.breakFlash > 0) battle.breakFlash = Math.max(0, battle.breakFlash - dt * 1.5);
    if (battle.hitstop > 0) {
      battle.hitstop = Math.max(0, battle.hitstop - dt);
      return 0;
    }
    // Ghost HP drains toward the real value, for the ghost-drain bars.
    const drain = (ghost, real) => (ghost > real ? Math.max(real, ghost - dt * 60) : real);
    battle.playerHpGhost = drain(battle.playerHpGhost, battle.playerHp);
    battle.enemyHpGhost = drain(battle.enemyHpGhost, battle.enemyHp);
    if (battle.phase === PHASE_CHOOSE) {
      // The finisher fires when Ren commits to a command (see chooseCommand),
      // so the telegraph turn is his to prepare with. If he cannot act at all
      // (drowsy or kneeling), it fires at once instead.
      if (battle.finisherArmed && !battle.finisherFired
        && (battle.playerDrowsy || battle.playerKneel)) {
        events |= fireFinisher(battle);
      } else if (battle.playerDrowsy) {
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
        // A waver close-up ends here, so the shaken line can show in the log row after.
        if (battle.cutin && battle.cutin.waver) battle.cutin = null;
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

  /** The run advances after a won duel: climb one floor. */
  function advanceRung() {
    state.rung += 1;
  }

  /**
   * Settle a run into Valor: itemised earnings from performance, multiplied by the
   * Valor bonus from charms and Golden Tongue. The settlement is stored on the state
   * for the settlement screen. `clear` is true when the tower was cleared.
   */
  function settleRun(clear) {
    const run = state.run;
    const stats = effectiveStats();
    const lines = [];
    const floors = clear ? CHAMPIONS.length : run.floorsCleared;
    lines.push({ label: `Floors cleared (${floors})`, amount: floors * VALOR.perFloor });
    const damageValor = Math.round(run.damageDealt / VALOR.perDamage);
    lines.push({ label: `Damage dealt (${run.damageDealt})`, amount: damageValor });
    lines.push({ label: `Turns survived (${run.turns})`, amount: run.turns * VALOR.perTurn });
    lines.push({ label: `Stagger BREAKs (${run.breaks})`, amount: run.breaks * VALOR.perBreak });
    lines.push({ label: `Critical hits (${run.crits})`, amount: run.crits * VALOR.perCrit });
    lines.push({ label: `QTE counters (${run.qteCounters})`, amount: run.qteCounters * VALOR.perQte });
    if (clear) lines.push({ label: 'Tower cleared — the Wish is won', amount: VALOR.clearBonus });
    lines.push({ label: 'The house pays for the show', amount: VALOR.participation });
    const raw = lines.reduce((sum, line) => sum + line.amount, 0);
    const total = Math.round(raw * stats.valorMult);
    if (stats.valorMult > 1) {
      lines.push({ label: `Valor bonus (×${stats.valorMult.toFixed(2)})`, amount: total - raw });
    }
    const settlement = { lines, total, clear, floors };
    state.settlement = settlement;
    state.meta.valor += total;
    state.meta.highestFloor = Math.max(state.meta.highestFloor, floors);
    state.meta.runs += 1;
    if (clear) state.meta.towerCleared = true;
    return settlement;
  }

  /** Buy one level of a permanent attribute with Valor. Returns true when bought. */
  function buyUpgrade(id) {
    const upgrade = UPGRADES.find((u) => u.id === id);
    if (!upgrade) return false;
    const level = state.meta.upgrades[id] ?? 0;
    if (level >= upgrade.cap) return false;
    const cost = upgradeCost(upgrade, level);
    if (state.meta.valor < cost) return false;
    state.meta.valor -= cost;
    state.meta.upgrades[id] = level + 1;
    return true;
  }

  /** Buy a skill with Valor. Returns true when bought. */
  function buySkill(id) {
    const skill = SKILLS.find((s) => s.id === id);
    if (!skill || skill.cost <= 0) return false;
    if (state.meta.skills.includes(id)) return false;
    if (state.meta.valor < skill.cost) return false;
    state.meta.valor -= skill.cost;
    state.meta.skills.push(id);
    return true;
  }

  /**
   * Buy from Colette's shop. Consumables add a permanent +1 to a per-run allowance;
   * charms are equipment (at most CHARM_SLOTS owned). Golden Tongue discounts the
   * price. Every purchase counts toward Colette's duel unlock.
   */
  function buyShop(id) {
    const item = SHOP_ITEMS.find((s) => s.id === id);
    if (!item) return { ok: false, reason: 'no such stock' };
    if (state.meta.highestFloor < item.minFloor) return { ok: false, reason: 'not yet on the shelf' };
    const stats = effectiveStats();
    const price = Math.round(item.cost * stats.shopDiscount);
    if (state.meta.valor < price) return { ok: false, reason: 'not enough Valor' };
    if (item.kind === 'consumable') {
      const owned = state.meta.shopOwned[id] || 0;
      if (owned >= item.cap) return { ok: false, reason: 'already fully stocked' };
      state.meta.shopOwned[id] = owned + 1;
    } else {
      if (state.meta.equipment.includes(id)) return { ok: false, reason: 'already owned' };
      if (state.meta.equipment.length >= CHARM_SLOTS) return { ok: false, reason: 'no charm slot free' };
      state.meta.equipment.push(id);
    }
    state.meta.valor -= price;
    state.meta.shopSpent += price;
    if (state.meta.shopSpent >= COLETTE_UNLOCK_SPEND) state.meta.coletteUnlocked = true;
    return { ok: true, price };
  }

  /**
   * Record a sparring duel's affinity gains and grant any stage rewards crossed.
   * Returns what was gained and granted, for the Salon to show.
   */
  function recordAffinity(champId, won, duelBreaks, duelCrits) {
    const old = state.meta.affinity[champId] || 0;
    // The Head Maid's Blessing raises all affinity gains by 50%.
    const gainMult = state.meta.skills.includes('maidsBlessing') ? 1.5 : 1;
    const gained = Math.min(
      AFFINITY_GAIN.capPerDuel,
      Math.round((AFFINITY_GAIN.fight + (won ? AFFINITY_GAIN.win : 0)
        + duelBreaks * AFFINITY_GAIN.perBreak + duelCrits * AFFINITY_GAIN.perCrit) * gainMult),
    );
    const total = Math.min(100, old + gained);
    state.meta.affinity[champId] = total;
    const granted = [];
    for (const reward of AFFINITY_REWARDS[champId] || []) {
      if (old >= reward.stage || total < reward.stage) continue;
      if (reward.kind === 'item') {
        if (!state.meta.unlockedPouch.includes(reward.item)) {
          state.meta.unlockedPouch.push(reward.item);
        }
        granted.push({ ...reward, label: `${itemName(reward.item)} unlocked for the pouch` });
      } else if (reward.kind === 'skill') {
        if (!state.meta.skills.includes(reward.skill)) state.meta.skills.push(reward.skill);
        granted.push({ ...reward, label: `Skill learned: ${skillName(reward.skill)}` });
      } else if (reward.kind === 'intel') {
        if (!state.meta.intel.includes(reward.target)) state.meta.intel.push(reward.target);
        const target = CHAMPIONS.find((c) => c.id === reward.target) || COLETTE;
        granted.push({ ...reward, label: `Intel held on ${target.name} — her finisher is exposed` });
      } else if (reward.kind === 'valor') {
        state.meta.valor += reward.amount;
        granted.push({ ...reward, label: `A purse of ${reward.amount} Valor` });
      }
    }
    return { gained, total, granted };
  }

  function itemName(id) {
    const found = AFFINITY_POUCH_ITEMS.find((p) => p.id === id);
    return found ? found.name : id;
  }

  function skillName(id) {
    const found = SKILLS.find((s) => s.id === id);
    return found ? found.name : id;
  }

  /**
   * The romance partner for the ending: the first champion (in roster order — the
   * earliest unlocked wins ties) at max affinity (100), counting Colette and the
   * head maid. Null when nobody is at 100.
   */
  function romancePartner() {
    const roster = [...CHAMPIONS, COLETTE, HEADMAID];
    for (const c of roster) {
      if ((state.meta.affinity[c.id] || 0) >= 100) return c;
    }
    return null;
  }

  /**
   * Which ending a tower clear earns. Priority: hidden > romance > normal. The
   * hidden ending needs the tower cleared (this run), the head maid beaten, and
   * intel held on the Queen.
   */
  function evaluateEnding() {
    const meta = state.meta;
    if (meta.maidBeaten && meta.intel.includes('mistress')) return { id: 'hidden', partner: null };
    const partner = romancePartner();
    if (partner) return { id: 'romance', partner };
    return { id: 'normal', partner: null };
  }

  /** Record an ending as seen, for the gallery's endings page. */
  function recordEnding(id) {
    state.meta.endingsSeen[id] = true;
  }

  /** The ending's display text, with the romance partner's name filled in. */
  function endingText(ending) {
    const def = ENDINGS[ending.id];
    const partnerName = ending.partner ? ending.partner.name : '';
    const fill = (line) => line.split('{partner}').join(partnerName);
    return { id: ending.id, title: def.title, quote: fill(def.quote), lines: def.lines.map(fill), partner: ending.partner || null };
  }

  /** The codex, each entry marked with whether Ren has unlocked it yet. */
  function codexEntries() {
    const meta = state.meta;
    const anyAffinity25 = Object.values(meta.affinity).some((v) => v >= 25);
    const anyEnding = Object.keys(meta.endingsSeen).length > 0;
    return LORE_CODEX.map((entry) => {
      let unlocked = false;
      if (entry.unlock === 'always') unlocked = true;
      else if (entry.unlock === 'affinity25') unlocked = anyAffinity25;
      else if (entry.unlock === 'maid') unlocked = meta.revelationSeen;
      else if (entry.unlock === 'hidden') unlocked = !!meta.endingsSeen.hidden;
      else if (entry.unlock === 'ending') unlocked = anyEnding;
      return { ...entry, unlocked };
    });
  }

  function accuracy() {
    if (state.timingTotal === 0) return 0;
    return (state.timingPerfect + state.timingGood * 0.6) / state.timingTotal;
  }

  reset();
  return {
    state,
    reset,
    startRun,
    startBattle,
    startSpar,
    startColetteDuel,
    startHeadMaidDuel,
    chooseCommand,
    closeItemMenu,
    useItem,
    lockTiming,
    lockQte,
    step,
    advanceRung,
    settleRun,
    buyUpgrade,
    buySkill,
    buyShop,
    recordAffinity,
    evaluateEnding,
    recordEnding,
    endingText,
    codexEntries,
    effectiveStats,
    scaledChamp,
    accuracy,
    PHASE_CHOOSE,
    PHASE_TIMING,
    PHASE_QTE,
    PHASE_RESOLVE,
    PHASE_CUTIN,
    PHASE_AFTERMATH,
  };
}

/** The head maid grants an audience only after the tower has been cleared once
 *  AND Colette has been beaten. */
export function maidAudienceAvailable(meta) {
  return !!(meta && meta.towerCleared && meta.coletteBeaten && !meta.maidBeaten);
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
      disabled: !battle || used || worldState.itemsUsedRun >= worldState.arenaPerRun,
      reason: used ? 'used this duel' : worldState.itemsUsedRun >= worldState.arenaPerRun ? 'run limit reached' : '',
    });
  }
  const pouchItems = [...POUCH_ITEMS];
  for (const unlocked of worldState.meta.unlockedPouch) {
    const extra = AFFINITY_POUCH_ITEMS.find((p) => p.id === unlocked);
    if (extra) pouchItems.push(extra);
  }
  for (const item of pouchItems) {
    const inQte = battle && battle.phase === 'qte';
    out.push({
      ...item,
      kind: 'pouch',
      chargesLeft: Math.max(0, worldState.pouchCharges - worldState.pouchUsed),
      disabled: worldState.pouchUsed >= worldState.pouchCharges
        || (item.id === 'needle' && battle && battle.phase !== 'choose' && !inQte)
        || (item.id !== 'needle' && battle && battle.phase !== 'choose'),
      reason: worldState.pouchUsed >= worldState.pouchCharges ? 'pouch empty' : '',
    });
  }
  return out;
}
