// Mechanics suite for Arena of the Demon Queen v4+v5: old duel systems plus the
// roguelite loop — settlement maths, upgrade costs/caps, affinity stage rewards,
// intel effects on the finisher, merchant stock/prices, Colette's unlock and duel,
// the head maid, the three endings, the Revelation codex and the balance sims.
// Run with: node game/tests/mechanics.mjs
// Exit code 0 = all checks passed.
import { createRandom } from '../src/random.js';
import { CHAMPIONS, COLETTE, ENDINGS, HEADMAID, INTRO_LINES, LORE_CODEX, PRIZE, STEP } from '../src/config.js';
import { createWorld } from '../src/world.js';

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`  PASS ${name}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function section(name) {
  console.log(`\n${name}`);
}

/** Drive one duel with an autopilot: perfect timing, aimed QTE locks (a competent
 *  player aims at the gold zone with some error), items when low on HP.
 *  Returns 'win', 'lose' or 'timeout'. */
function playDuel(world, rng, opts = {}) {
  const qtePerfect = opts.qtePerfect === true;
  // Aimed lock: distance from the zone centre, concentrated near 0 (a player who
  // times the bar). P(success) ≈ 68% on a finisher (zone 0.08), ~99% on specials.
  const qteDistance = () => Math.abs(rng() + rng() + rng() - 1.5) * 0.16;
  let guard = 0;
  while (guard < 3000) {
    guard += 1;
    const battle = world.state.battle;
    if (!battle) return 'timeout';
    if (battle.result) return battle.result;
    if (battle.phase === 'choose') {
      // A telegraphed finisher fires when Ren commits to a command, so step
      // once (harmless) and let the command below trigger it — after any
      // preparation items have been used.
      world.step(STEP);
      const after = world.state.battle;
      if (!after || after.result) return after ? after.result : 'timeout';
      if (after.phase !== 'choose') continue;
      if (opts.useItems !== false) {
        if (after.playerHp < 35 && world.state.itemsUsedRun < world.state.arenaPerRun
          && !after.itemsUsedDuel.includes('drink')) {
          world.chooseCommand('items');
          world.useItem('drink');
          continue;
        }
        if (after.playerHp < 30 && world.state.pouchUsed < world.state.pouchCharges
          && after.weakened === 0) {
          world.chooseCommand('items');
          world.useItem('pellet');
          continue;
        }
      }
      const cmd = after.playerSp >= 35 && rng() < 0.5 ? 'special' : 'strike';
      world.chooseCommand(cmd);
      // Realistic human timing: the lock lands anywhere in [0, 0.35] from the
      // sweet spot — PERFECT 20%, GOOD ~31%, HIT the rest.
      if (world.state.battle.phase === 'timing') world.lockTiming(rng() * 0.35);
    } else if (battle.phase === 'timing') {
      world.lockTiming(rng() * 0.35);
    } else if (battle.phase === 'qte') {
      world.lockQte(qtePerfect ? 0 : qteDistance());
    } else {
      world.step(STEP);
    }
  }
  return 'timeout';
}

/** Climb the tower from floor 0 until defeat or a clear. Returns floors cleared. */
function climbTower(world, seed, opts = {}) {
  const rng = createRandom(seed);
  world.startRun();
  world.startBattle(0);
  while (true) {
    const result = playDuel(world, rng, opts);
    if (result !== 'win') return world.state.run.floorsCleared;
    if (world.state.rung >= CHAMPIONS.length - 1) return CHAMPIONS.length;
    world.advanceRung();
    world.startBattle(world.state.rung);
  }
}

/* ------------------------------------------------------------------ */
/* 1. Old duel systems                                                 */
/* ------------------------------------------------------------------ */
section('1. Old duel systems');
{
  const world = createWorld(createRandom(7));
  world.startBattle(0);
  const battle = world.state.battle;
  // RPS: strike beats provoke. Force the enemy to provoke by stubbing the pick:
  // drive a strike and check the outcome is a win or a trade when the enemy
  // happens to strike; instead verify the table directly via a scripted turn.
  check('battle opens at floor 1 with full HP', battle.playerHp === 100 && battle.enemyHp === 80);
  check('tower scaling leaves floor 1 untouched', battle.champ.hp === 80 && battle.champ.strike === 10);

  // Stagger BREAK: pre-fill the enemy gauge, land a winning strike.
  world.startBattle(0);
  const b2 = world.state.battle;
  b2.enemyStagger = 90;
  // Force the enemy to provoke: lastPlayerMove provoke nudges strike, so instead
  // play strike and retry until the outcome wins (bounded, seeded).
  let broke = false;
  for (let i = 0; i < 12 && !broke; i += 1) {
    world.startBattle(0);
    const b = world.state.battle;
    b.enemyStagger = 90;
    world.chooseCommand('strike');
    if (world.state.battle.phase === 'timing') world.lockTiming(0);
    for (let s = 0; s < 120; s += 1) world.step(STEP);
    if (world.state.battle.breakLine || world.state.battle.enemyKneel) broke = true;
    if (world.state.battle.result) break;
  }
  check('stagger BREAK kneels the champion', broke);

  // Decree: issued every 3rd turn.
  world.startBattle(0);
  const b3 = world.state.battle;
  b3.turn = 2;
  world.chooseCommand('guard');
  for (let s = 0; s < 120; s += 1) world.step(STEP);
  check('a decree is issued on turn 3', !!world.state.battle.decree);

  // Hidden trick: queued at 50% HP, fires a trick QTE after the turn settles.
  world.startBattle(1);
  const b4 = world.state.battle;
  b4.enemyHp = Math.floor(b4.champ.hp * 0.4);
  world.chooseCommand('strike');
  if (world.state.battle.phase === 'timing') world.lockTiming(0);
  let sawTrickQte = false;
  for (let s = 0; s < 400 && !sawTrickQte; s += 1) {
    world.step(STEP);
    const b = world.state.battle;
    if (b.phase === 'qte' && b.qte && b.qte.kind === 'trick') sawTrickQte = true;
    if (b.phase === 'qte' && b.qte) world.lockQte(0);
    if (b.result) break;
  }
  check('hidden-weapon trick fires a trick QTE', sawTrickQte);

  // Demon Queen phase 2 at 50% HP.
  world.startBattle(7);
  const b5 = world.state.battle;
  b5.enemyHp = Math.floor(b5.champ.hp * 0.4);
  world.chooseCommand('strike');
  if (world.state.battle.phase === 'timing') world.lockTiming(0);
  for (let s = 0; s < 200; s += 1) world.step(STEP);
  check('Mistress reveals phase 2 at half HP', world.state.battle.phase2 === true);
}

/* ------------------------------------------------------------------ */
/* 2. Finishers                                                        */
/* ------------------------------------------------------------------ */
section('2. Finishers');
{
  // No intel: narrow zone, full damage on a failed counter.
  const world = createWorld(createRandom(11));
  world.startBattle(2);
  const b = world.state.battle;
  b.enemyHp = Math.floor(b.champ.hp * 0.2);
  world.chooseCommand('strike');
  if (world.state.battle.phase === 'timing') world.lockTiming(0);
  // Step until the finisher QTE opens, countering any Special/trick QTE on the way
  // (the finisher QTE auto-resolves if left running, so never step past it).
  let steps = 0;
  while (steps < 600) {
    const bb = world.state.battle;
    if (bb.result) break;
    if (bb.phase === 'qte' && bb.qte) {
      if (bb.qte.kind === 'finisher') break;
      world.lockQte(0);
    }
    if (bb.phase === 'choose') { world.chooseCommand('guard'); continue; }
    world.step(STEP);
    steps += 1;
  }
  check('finisher telegraphs at 25% HP', world.state.battle.finisherFired === true || world.state.battle.finisherArmed === true);
  const q = world.state.battle.qte;
  check('finisher opens a finisher QTE', world.state.battle.phase === 'qte' && q && q.kind === 'finisher');
  check('finisher zone is narrow without intel', q && Math.abs(q.zone - 0.08) < 0.001, `zone=${q && q.zone}`);
  const hpBefore = world.state.battle.playerMaxHp;
  world.state.battle.playerHp = hpBefore;
  world.lockQte(1);
  const dmg = hpBefore - world.state.battle.playerHp;
  check('failed finisher deals massive damage', dmg >= 100, `dmg=${dmg}`);

  // With intel: wide zone, half damage on a failed counter.
  const world2 = createWorld(createRandom(11));
  world2.state.meta.intel.push('kaede');
  world2.startBattle(2);
  const b2 = world2.state.battle;
  check('intel is held on the battle', b2.intelHeld === true);
  b2.enemyHp = Math.floor(b2.champ.hp * 0.2);
  world2.chooseCommand('strike');
  if (world2.state.battle.phase === 'timing') world2.lockTiming(0);
  steps = 0;
  while (steps < 600) {
    const bb = world2.state.battle;
    if (bb.result) break;
    if (bb.phase === 'qte' && bb.qte) {
      if (bb.qte.kind === 'finisher') break;
      world2.lockQte(0);
    }
    if (bb.phase === 'choose') { world2.chooseCommand('guard'); continue; }
    world2.step(STEP);
    steps += 1;
  }
  const q2 = world2.state.battle.qte;
  check('intel widens the finisher zone', q2 && Math.abs(q2.zone - 0.20) < 0.001, `zone=${q2 && q2.zone}`);
  const hp2 = world2.state.battle.playerMaxHp;
  world2.state.battle.playerHp = hp2;
  world2.lockQte(1);
  const dmg2 = hp2 - world2.state.battle.playerHp;
  check('intel halves a failed finisher', dmg2 <= 90 && dmg2 >= 60, `dmg=${dmg2}`);

  // A successful counter evades the finisher entirely.
  const world3 = createWorld(createRandom(11));
  world3.startBattle(2);
  const b3 = world3.state.battle;
  b3.enemyHp = Math.floor(b3.champ.hp * 0.2);
  world3.chooseCommand('strike');
  if (world3.state.battle.phase === 'timing') world3.lockTiming(0);
  steps = 0;
  while (steps < 600) {
    const bb = world3.state.battle;
    if (bb.result) break;
    if (bb.phase === 'qte' && bb.qte) {
      if (bb.qte.kind === 'finisher') break;
      world3.lockQte(0);
    }
    if (bb.phase === 'choose') { world3.chooseCommand('guard'); continue; }
    world3.step(STEP);
    steps += 1;
  }
  const hp3 = world3.state.battle.playerHp;
  world3.lockQte(0);
  check('countered finisher deals no damage', world3.state.battle.playerHp === hp3);

  // The telegraph is a real turn: Ren gets a choose phase to prepare in, and
  // an armed Sleeve Needle guarantees the counter even on the worst lock.
  const world4 = createWorld(createRandom(11));
  world4.startBattle(2);
  const b4 = world4.state.battle;
  b4.enemyHp = Math.floor(b4.champ.hp * 0.2);
  world4.chooseCommand('strike');
  if (world4.state.battle.phase === 'timing') world4.lockTiming(0);
  steps = 0;
  let armed = false;
  while (steps < 600) {
    const bb = world4.state.battle;
    if (bb.result) break;
    if (bb.phase === 'qte' && bb.qte) {
      if (bb.qte.kind === 'finisher') break;
      world4.lockQte(0);
    }
    if (bb.phase === 'choose' && bb.finisherArmed && !armed) {
      world4.chooseCommand('items');
      world4.useItem('needle');
      armed = true;
      continue;
    }
    if (bb.phase === 'choose') { world4.chooseCommand('guard'); continue; }
    world4.step(STEP);
    steps += 1;
  }
  check('the telegraph gives Ren a choose phase to prepare', armed === true && world4.state.battle.phase === 'qte' && world4.state.battle.qte && world4.state.battle.qte.kind === 'finisher');
  const hp4 = world4.state.battle.playerHp;
  world4.lockQte(1); // worst possible lock — the armed needle still saves him
  check('an armed Sleeve Needle guarantees the finisher counter', world4.state.battle.playerHp === hp4);
}

/* ------------------------------------------------------------------ */
/* 3. Settlement maths                                                 */
/* ------------------------------------------------------------------ */
section('3. Settlement maths');
{
  const world = createWorld(createRandom(3));
  world.state.run = {
    damageDealt: 100, champHpFaced: 200, turns: 10, breaks: 1,
    crits: 2, qteCounters: 1, floorsCleared: 2,
  };
  const s = world.settleRun(false);
  // 2 floors * 75 + 100/4 + 10*2 + 1*25 + 2*10 + 1*15 + 75 = 150+25+20+25+20+15+75 = 330
  check('settlement totals match the formula', s.total === 330, `total=${s.total}`);
  check('settlement is itemised', s.lines.length === 7);
  check('valor is banked in meta', world.state.meta.valor === 330);
  check('clear bonus applies on a clear', world.settleRun(true).total >= 330 + 250);
  const world2 = createWorld(createRandom(3));
  world2.state.meta.equipment.push('charmValor');
  world2.state.run = {
    damageDealt: 100, champHpFaced: 200, turns: 10, breaks: 1,
    crits: 2, qteCounters: 1, floorsCleared: 2,
  };
  check('valor charm multiplies earnings', world2.settleRun(false).total === 363, `total=${world2.settleRun(false).total}`);
}

/* ------------------------------------------------------------------ */
/* 4. Upgrades and skills                                              */
/* ------------------------------------------------------------------ */
section('4. Upgrades and skills');
{
  const world = createWorld(createRandom(5));
  world.state.meta.valor = 10000;
  check('power level 0 costs 80', world.buyUpgrade('power') === true && world.state.meta.valor === 9920);
  check('power level 1 costs 140', world.buyUpgrade('power') === true && world.state.meta.valor === 9780);
  world.buyUpgrade('power');
  world.buyUpgrade('power');
  world.buyUpgrade('power');
  check('power caps at level 5', world.state.meta.upgrades.power === 5);
  check('buying past the cap fails', world.buyUpgrade('power') === false);
  check('technique level 0 costs 100', world.buyUpgrade('technique') === true);
  const world2 = createWorld(createRandom(5));
  world2.state.meta.valor = 50;
  check('buying without enough Valor fails', world2.buyUpgrade('power') === false);
  check('buying a skill works', world.state.meta.valor >= 200 && world.buySkill('secondWind') === true);
  check('buying the same skill twice fails', world.buySkill('secondWind') === false);
  check('goldenTongue cannot be bought', world.buySkill('goldenTongue') === false);
  // Effective stats reflect growth.
  const stats = world.effectiveStats();
  check('power 5 gives +50% damage', Math.abs(stats.damageMult - 1.5) < 0.001, `mult=${stats.damageMult}`);
  const world3 = createWorld(createRandom(5));
  world3.state.meta.upgrades.vitality = 2;
  world3.state.meta.equipment.push('charmVitality');
  check('vitality + charm raise max HP', world3.effectiveStats().maxHp === 100 + 24 + 15);
}

/* ------------------------------------------------------------------ */
/* 5. Affinity                                                         */
/* ------------------------------------------------------------------ */
section('5. Affinity');
{
  const world = createWorld(createRandom(9));
  world.state.meta.affinity.mira = 24;
  const r1 = world.recordAffinity('mira', true, 0, 0);
  check('affinity gain: fight + win = 12', r1.gained === 12, `gained=${r1.gained}`);
  check('stage 25 crossed grants the Moonpetal Tonic', r1.granted.some((g) => g.kind === 'item' && g.item === 'moonpetal'));
  check('moonpetal is unlocked for the pouch', world.state.meta.unlockedPouch.includes('moonpetal'));
  world.state.meta.affinity.mira = 49;
  const r2 = world.recordAffinity('mira', true, 0, 0);
  check('stage 50 crossed grants SP Surge', r2.granted.some((g) => g.kind === 'skill' && g.skill === 'spSurge'));
  check('SP Surge is learned', world.state.meta.skills.includes('spSurge'));
  world.state.meta.affinity.mira = 74;
  const r3 = world.recordAffinity('mira', true, 0, 0);
  check('stage 75 crossed grants intel on Kaede', r3.granted.some((g) => g.kind === 'intel' && g.target === 'kaede'));
  check('intel is held', world.state.meta.intel.includes('kaede'));
  world.state.meta.affinity.mira = 99;
  const r4 = world.recordAffinity('mira', true, 0, 0);
  check('stage 100 grants a Valor purse', r4.granted.some((g) => g.kind === 'valor' && g.amount === 150));
  check('affinity caps at 100', world.state.meta.affinity.mira === 100);
  const r5 = world.recordAffinity('selene', false, 1, 2);
  check('a lost spar still grants affinity', r5.gained === 4 + 3 + 2);
  check('per-duel affinity gain caps at 20', world.recordAffinity('selene', true, 10, 10).gained === 20);
}

/* ------------------------------------------------------------------ */
/* 6. Merchant                                                         */
/* ------------------------------------------------------------------ */
section('6. Merchant');
{
  const world = createWorld(createRandom(13));
  world.state.meta.valor = 1000;
  check('charmPower is shelved until floor 1', world.buyShop('charmPower').ok === false);
  world.state.meta.highestFloor = 1;
  const buy = world.buyShop('charmPower');
  check('charmPower buys for 180 Valor', buy.ok === true && buy.price === 180);
  check('charm is equipped', world.state.meta.equipment.includes('charmPower'));
  check('buying the same charm twice fails', world.buyShop('charmPower').ok === false);
  world.buyShop('charmVitality');
  world.buyShop('charmSpirit');
  check('charm slots cap at 3', world.buyShop('charmValor').ok === false);
  check('pouch stitching adds a run charge', world.buyShop('pouchPlus').ok === true);
  check('pouch stitching caps at 2', world.buyShop('pouchPlus').ok === true && world.buyShop('pouchPlus').ok === false);
  check('shop spending is tracked for Colette', world.state.meta.shopSpent >= 300);
  check('Colette unlocks after 300 lifetime spend', world.state.meta.coletteUnlocked === true);
  const world2 = createWorld(createRandom(13));
  check('Colette duel is locked before unlock', world2.startColetteDuel() === null);
  world2.state.meta.coletteUnlocked = true;
  const duel = world2.startColetteDuel();
  check('Colette duel opens after unlock', duel !== null && duel.champ.id === 'colette');
  check('Colette has the Merchant trait', duel.champ.trait === 'Merchant');
  // Golden Tongue discounts the shop.
  const world3 = createWorld(createRandom(13));
  world3.state.meta.skills.push('goldenTongue');
  world3.state.meta.valor = 1000;
  world3.state.meta.highestFloor = 1;
  const discounted = world3.buyShop('charmPower');
  check('Golden Tongue discounts prices 25%', discounted.ok === true && discounted.price === 135, `price=${discounted.price}`);
}

/* ------------------------------------------------------------------ */
/* 7. Sparring                                                         */
/* ------------------------------------------------------------------ */
section('7. Sparring');
{
  const world = createWorld(createRandom(17));
  const spar = world.startSpar('mira');
  check('sparring opens a duel at floor stats', spar !== null && spar.spar === true && spar.champ.hp === 80);
  const result = playDuel(world, createRandom(17), { qtePerfect: true });
  check('sparring duel resolves', result === 'win' || result === 'lose', `result=${result}`);
  const aff = world.recordAffinity('mira', result === 'win', world.state.battle.duelBreaks, world.state.battle.duelCrits);
  check('sparring raises affinity', aff.gained > 0);
  check('sparring does not advance the tower', world.state.rung === 0 && world.state.run.floorsCleared === 0);
}

/* ------------------------------------------------------------------ */
/* 8. Balance sims                                                     */
/* ------------------------------------------------------------------ */
section('8. Balance sims');
{
  // (1) A fresh Ren reliably loses by floor 3.
  let freshCaps = [];
  for (let seed = 1; seed <= 20; seed += 1) {
    const world = createWorld(createRandom(seed * 101));
    freshCaps.push(climbTower(world, seed * 101));
  }
  const freshMedian = freshCaps.slice().sort((a, b) => a - b)[Math.floor(freshCaps.length / 2)];
  console.log(`  fresh Ren floors cleared per run: ${freshCaps.join(',')}`);
  check('fresh Ren loses by floor 3 (median <= 2)', freshMedian <= 2, `median=${freshMedian}`);
  // Clearing floor 5 is a rare tail (at most 1 run in 20) — "realistically
  // beats floors 1–2 only" is a median claim, not a hard cap on a lucky run.
  const freshFive = freshCaps.filter((x) => x >= 5).length;
  check('fresh Ren almost never clears floor 5', freshFive <= 1, `runs>=5: ${freshFive}/20`);

  // (2) After ~3 failed runs' Valor, floors up to 5 are beatable.
  function spendValorGreedily(world) {
    // Balanced growth: always buy the lowest-level attribute first (ties in the
    // order power, vitality, guard, spirit, technique), then a skill.
    const order = ['power', 'vitality', 'guard', 'spirit', 'technique'];
    let bought = true;
    while (bought) {
      bought = false;
      const sorted = order.slice().sort((a, b) => world.state.meta.upgrades[a] - world.state.meta.upgrades[b]);
      for (const id of sorted) {
        if (world.buyUpgrade(id)) { bought = true; break; }
      }
    }
    world.buySkill('secondWind');
  }
  let grownCaps = [];
  for (let seed = 1; seed <= 12; seed += 1) {
    const world = createWorld(createRandom(seed * 733));
    // Three failed runs: climb, settle, spend.
    for (let run = 0; run < 3; run += 1) {
      climbTower(world, seed * 733 + run * 17);
      world.settleRun(false);
      spendValorGreedily(world);
    }
    grownCaps.push(climbTower(world, seed * 733 + 100));
  }
  const grownMedian = grownCaps.slice().sort((a, b) => a - b)[Math.floor(grownCaps.length / 2)];
  console.log(`  grown Ren floors cleared per run: ${grownCaps.join(',')}`);
  check('after ~3 failed runs, floors up to 5 are beatable (median >= 4)', grownMedian >= 4, `median=${grownMedian}`);

  // (3) A full clear is achievable with growth + at least one intel.
  const world = createWorld(createRandom(999));
  world.state.meta.upgrades = { power: 5, guard: 4, vitality: 5, spirit: 3, technique: 4 };
  world.state.meta.skills = ['secondWind', 'queensBane', 'roseStep', 'spSurge'];
  world.state.meta.intel = ['mistress', 'valeria'];
  world.state.meta.equipment = ['charmPower', 'charmVitality', 'charmValor'];
  let clears = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const w2 = createWorld(createRandom(seed * 55));
    w2.state.meta = JSON.parse(JSON.stringify(world.state.meta));
    if (climbTower(w2, seed * 55, { qtePerfect: false }) === CHAMPIONS.length) clears += 1;
  }
  console.log(`  full clears with growth + intel: ${clears}/12`);
  check('a full clear is achievable with growth + intel', clears >= 2, `clears=${clears}/12`);

  // (4) Colette's duel unlocks from shop spending (covered in section 6, re-checked).
  const world4 = createWorld(createRandom(21));
  world4.state.meta.valor = 500;
  world4.state.meta.highestFloor = 2;
  world4.buyShop('pouchPlus');
  world4.buyShop('arenaPlus');
  world4.buyShop('charmVitality');
  check('Colette unlocks from shop spending', world4.state.meta.coletteUnlocked === true);
}

/* ------------------------------------------------------------------ */
/* 9. Head maid                                                        */
/* ------------------------------------------------------------------ */
section('9. Head maid');
{
  const world = createWorld(createRandom(31));
  check('maid duel is locked with neither condition', world.startHeadMaidDuel() === null);
  world.state.meta.towerCleared = true;
  check('maid duel is locked without Colette beaten', world.startHeadMaidDuel() === null);
  world.state.meta.towerCleared = false;
  world.state.meta.coletteBeaten = true;
  check('maid duel is locked without a tower clear', world.startHeadMaidDuel() === null);
  world.state.meta.towerCleared = true;
  const duel = world.startHeadMaidDuel();
  check('maid duel opens when both conditions hold', duel !== null && duel.champ.id === 'maid');
  check('maid has the Impeccable trait', duel.champ.trait === 'Impeccable');
  check('maid fights with hair-stick darts', duel.champ.weapon === 'Hair-Stick Darts');
  check('maid trick is a thrown silver tray', duel.champ.trick === 'Silver Tray Toss' && duel.champ.trickEffect === 'tray');
  // She is the strongest duel in the game: above the Queen's floor-8 form.
  const queen = world.scaledChamp(CHAMPIONS[7], 7);
  const maid = world.scaledChamp(HEADMAID, CHAMPIONS.length);
  check('maid is stronger than the Queen (HP)', maid.hp > queen.hp, `maid=${maid.hp} queen=${queen.hp}`);
  check('maid is stronger than the Queen (strike)', maid.strike > queen.strike, `maid=${maid.strike} queen=${queen.strike}`);
  // Beating her grants the Blessing, the Revelation and her poster. The duel
  // is close, so run the same eight seeds section 13 proves winnable and
  // check the grants on the first winning run.
  let maidWins = 0;
  let maidWinWorld = null;
  for (let seed = 1; seed <= 8; seed += 1) {
    const w = createWorld(createRandom(seed * 91));
    w.state.meta.towerCleared = true;
    w.state.meta.coletteBeaten = true;
    w.state.meta.upgrades = { power: 5, guard: 4, vitality: 5, spirit: 3, technique: 4 };
    w.state.meta.skills = ['secondWind', 'queensBane', 'roseStep', 'spSurge'];
    w.state.meta.intel = ['mistress', 'valeria'];
    w.state.meta.equipment = ['charmPower', 'charmVitality', 'charmValor'];
    w.state.meta.shopOwned = { pouchPlus: 2 };
    w.startHeadMaidDuel();
    const r = playDuel(w, createRandom(seed * 91), { qtePerfect: true });
    if (r === 'win') {
      maidWins += 1;
      if (!maidWinWorld) maidWinWorld = w;
    }
  }
  console.log(`  maid wins with end-game growth, perfect counters: ${maidWins}/8`);
  check('maid duel resolves to a win in the majority', maidWins >= 5, `wins=${maidWins}/8`);
  if (maidWinWorld) {
    for (let s = 0; s < 120; s += 1) maidWinWorld.step(STEP);
    check('beating the maid grants her Blessing', maidWinWorld.state.meta.skills.includes('maidsBlessing'));
    check('beating the maid reveals the Revelation', maidWinWorld.state.meta.revelationSeen === true);
    check('beating the maid unveils her poster', maidWinWorld.state.gallery[9] === true);
  } else {
    check('beating the maid grants her Blessing', false, 'autopilot lost all three duels');
    check('beating the maid reveals the Revelation', false, 'autopilot lost all three duels');
    check('beating the maid unveils her poster', false, 'autopilot lost all three duels');
  }
  // Affinity for her too, once beaten — sparring rematches like the champions.
  const world3 = createWorld(createRandom(33));
  world3.state.meta.maidBeaten = true;
  const spar = world3.startSpar('maid');
  check('maid sparring opens at her floor stats', spar !== null && spar.spar === true && spar.champ.hp === maid.hp);
  world3.state.meta.affinity.maid = 24;
  const r = world3.recordAffinity('maid', true, 0, 0);
  check('maid affinity stage 25 grants the Silver Veil', r.granted.some((g) => g.kind === 'item' && g.item === 'veil'));
  world3.state.meta.affinity.maid = 74;
  const r2 = world3.recordAffinity('maid', true, 0, 0);
  check('maid affinity stage 75 grants intel on the Queen', r2.granted.some((g) => g.kind === 'intel' && g.target === 'mistress'));
  // Her Blessing stacks with Golden Tongue at the shop and boosts affinity.
  const world4 = createWorld(createRandom(35));
  world4.state.meta.skills.push('goldenTongue', 'maidsBlessing');
  world4.state.meta.valor = 1000;
  world4.state.meta.highestFloor = 1;
  const discounted = world4.buyShop('charmPower');
  check('Maid Blessing stacks with Golden Tongue', discounted.ok === true && discounted.price === 115, `price=${discounted.price}`);
  const world5 = createWorld(createRandom(37));
  world5.state.meta.skills.push('maidsBlessing');
  const aff = world5.recordAffinity('mira', true, 0, 0);
  check('Maid Blessing raises affinity gains 50%', aff.gained === 18, `gained=${aff.gained}`);
}

/* ------------------------------------------------------------------ */
/* 10. Endings                                                         */
/* ------------------------------------------------------------------ */
section('10. Endings');
{
  const world = createWorld(createRandom(41));
  world.state.meta.towerCleared = true;
  const normal = world.evaluateEnding();
  check('a plain clear earns the normal ending', normal.id === 'normal');
  world.state.meta.affinity.mira = 100;
  const romance = world.evaluateEnding();
  check('max affinity earns the romance ending', romance.id === 'romance' && romance.partner && romance.partner.id === 'mira');
  world.state.meta.affinity.selene = 100;
  const tie = world.evaluateEnding();
  check('romance ties go to the earliest unlocked', tie.partner && tie.partner.id === 'mira');
  world.state.meta.maidBeaten = true;
  world.state.meta.intel.push('mistress');
  const hidden = world.evaluateEnding();
  check('hidden ending beats romance', hidden.id === 'hidden');
  const hiddenText = world.endingText(hidden);
  check('hidden ending names the Fated One', hiddenText.title.includes('FATED ONE') && hiddenText.lines.join(' ').includes('Fated One'));
  check('hidden ending cures the sister', hiddenText.lines.join(' ').includes('sister') && hiddenText.lines.join(' ').includes('cured'));
  const romanceText = world.endingText(romance);
  check('romance ending names its partner', romanceText.lines.join(' ').includes('Mira') && !romanceText.lines.join(' ').includes('{partner}'));
  check('normal ending pays for the cure', world.endingText(normal).lines.join(' ').includes(PRIZE.amount));
  world.recordEnding('hidden');
  check('endings are recorded as seen', world.state.meta.endingsSeen.hidden === true);
  check('three endings are defined with hints', Object.keys(ENDINGS).length === 3
    && ENDINGS.hidden.hint.includes('head maid') && ENDINGS.hidden.hint.includes('intel'));
  // The hidden ending still needs both halves: maid beaten without Queen intel is not enough.
  const world2 = createWorld(createRandom(43));
  world2.state.meta.towerCleared = true;
  world2.state.meta.maidBeaten = true;
  check('no Queen intel, no hidden ending', world2.evaluateEnding().id === 'normal');
}

/* ------------------------------------------------------------------ */
/* 11. Lore, codex and the sister                                      */
/* ------------------------------------------------------------------ */
section('11. Lore, codex and the sister');
{
  const intro = INTRO_LINES.join(' ');
  check('intro names the sister and her sickness', intro.includes('sister') && intro.includes('sick'));
  check('intro names the concrete purse', intro.includes(PRIZE.amount), `purse=${PRIZE.amount}`);
  check('intro keeps the golden invitation', intro.includes('golden invitation'));
  const world = createWorld(createRandom(47));
  const codex = world.codexEntries();
  check('codex has six entries', codex.length === 6);
  check('salon and wish entries start unlocked', codex.find((e) => e.id === 'salon').unlocked && codex.find((e) => e.id === 'wish').unlocked);
  check('revelation is locked before the maid is beaten', codex.find((e) => e.id === 'revelation').unlocked === false);
  check('contracts unlock at affinity 25', codex.find((e) => e.id === 'contracts').unlocked === false);
  world.state.meta.affinity.mira = 25;
  check('contracts unlock once affinity reaches 25', world.codexEntries().find((e) => e.id === 'contracts').unlocked === true);
  world.state.meta.maidBeaten = true;
  world.state.meta.revelationSeen = true;
  check('revelation unlocks after the maid is beaten', world.codexEntries().find((e) => e.id === 'revelation').unlocked === true);
  check('fated entry stays locked until the hidden ending', world.codexEntries().find((e) => e.id === 'fated').unlocked === false);
  world.state.meta.endingsSeen.hidden = true;
  check('fated entry unlocks with the hidden ending', world.codexEntries().find((e) => e.id === 'fated').unlocked === true);
  check('codex tells the Revelation', LORE_CODEX.find((e) => e.id === 'revelation').text.includes('Revelation')
    && LORE_CODEX.find((e) => e.id === 'revelation').text.includes('Fated One'));
}

/* ------------------------------------------------------------------ */
/* 12. Waver beat and colour identity                                  */
/* ------------------------------------------------------------------ */
section('12. Waver beat and colour identity');
{
  // The expression arc: dropping below 50% HP plays a portrait close-up beat.
  const world = createWorld(createRandom(53));
  world.startBattle(0);
  const b = world.state.battle;
  b.enemySp = 0; // no Special, so no QTE can pre-empt the beat
  b.enemyHp = Math.floor(b.champ.hp * 0.4);
  world.chooseCommand('strike');
  if (world.state.battle.phase === 'timing') world.lockTiming(0);
  check('dropping below half HP arms the waver beat', world.state.battle.midShown === true);
  check('waver beat is a portrait close-up', world.state.battle.phase === 'cutin' && world.state.battle.cutin && world.state.battle.cutin.waver === true);
  check('waver beat uses the strained expression', world.state.battle.cutin && world.state.battle.cutin.expression === 'strained');
  for (let s = 0; s < 70; s += 1) world.step(STEP);
  check('waver beat ends and the fight continues', world.state.battle.cutin === null && world.state.battle.phase === 'resolve');
  // One signature colour per character, all distinct.
  const roster = [...CHAMPIONS, COLETTE, HEADMAID];
  const sigs = roster.map((c) => c.signature);
  check('every character has a signature colour', sigs.every((s) => typeof s === 'string' && s.startsWith('#')));
  check('signature colours are all distinct', new Set(sigs).size === sigs.length, `sigs=${sigs.join(',')}`);
}

/* ------------------------------------------------------------------ */
/* 13. Maid winnability (balance)                                      */
/* ------------------------------------------------------------------ */
section('13. Maid winnability (balance)');
{
  // End-game growth (full attributes, the earned skills, Queen intel) vs the maid.
  function endGameMeta() {
    return {
      valor: 0,
      upgrades: { power: 5, guard: 4, vitality: 5, spirit: 3, technique: 4 },
      skills: ['secondWind', 'queensBane', 'roseStep', 'spSurge'],
      affinity: {},
      intel: ['mistress', 'valeria'],
      unlockedPouch: ['moonpetal'],
      equipment: ['charmPower', 'charmVitality', 'charmValor'],
      shopOwned: { pouchPlus: 2 },
      shopSpent: 0,
      coletteUnlocked: true,
      coletteBeaten: true,
      highestFloor: 8,
      runs: 9,
      towerCleared: true,
      maidBeaten: false,
      revelationSeen: false,
      endingsSeen: {},
    };
  }
  let wins = 0;
  for (let seed = 1; seed <= 8; seed += 1) {
    const world = createWorld(createRandom(seed * 91));
    world.state.meta = JSON.parse(JSON.stringify(endGameMeta()));
    world.startHeadMaidDuel();
    if (playDuel(world, createRandom(seed * 91), { qtePerfect: true }) === 'win') wins += 1;
  }
  console.log(`  maid wins with end-game growth, perfect counters: ${wins}/8`);
  check('maid is winnable with end-game growth', wins >= 5, `wins=${wins}/8`);
}

/* ------------------------------------------------------------------ */
/* 14. Colette sparring and romance                                     */
/* ------------------------------------------------------------------ */
section('14. Colette sparring and romance');
{
  // Sparring is locked until her hidden duel is beaten, then opens at her floor stats.
  const world = createWorld(createRandom(51));
  check('Colette sparring is locked before she is beaten', world.startSpar('colette') === null);
  world.state.meta.coletteBeaten = true;
  const spar = world.startSpar('colette');
  const coletteScaled = world.scaledChamp(COLETTE, CHAMPIONS.length);
  check('Colette sparring opens once beaten', spar !== null && spar.spar === true && spar.champ.id === 'colette');
  check('Colette spars at her floor stats', spar !== null && spar.champ.hp === coletteScaled.hp);
  // Affinity for her too, with the same stage-reward rotation as the champions.
  const world2 = createWorld(createRandom(53));
  world2.state.meta.affinity.colette = 24;
  const r1 = world2.recordAffinity('colette', true, 0, 0);
  check('Colette affinity stage 25 grants the Silver Veil', r1.granted.some((g) => g.kind === 'item' && g.item === 'veil'));
  world2.state.meta.affinity.colette = 74;
  const r2 = world2.recordAffinity('colette', true, 0, 0);
  check('Colette affinity stage 75 grants intel on the Queen', r2.granted.some((g) => g.kind === 'intel' && g.target === 'mistress'));
  world2.state.meta.affinity.colette = 99;
  const r3 = world2.recordAffinity('colette', true, 0, 0);
  check('Colette affinity stage 100 grants Valor', r3.granted.some((g) => g.kind === 'valor' && g.amount === 250));
  // She can be the romance partner — and roster order settles ties.
  const world3 = createWorld(createRandom(55));
  world3.state.meta.towerCleared = true;
  world3.state.meta.affinity.colette = 100;
  const romance = world3.evaluateEnding();
  check('Colette at max affinity earns the romance ending', romance.id === 'romance' && romance.partner && romance.partner.id === 'colette');
  const text = world3.endingText(romance);
  check('romance ending names Colette', text.lines.join(' ').includes('Colette'));
  world3.state.meta.affinity.mira = 100;
  const tie = world3.evaluateEnding();
  check('a champion at max affinity wins the tie over Colette', tie.partner && tie.partner.id === 'mira');
  world3.state.meta.affinity.mira = 0;
  world3.state.meta.affinity.maid = 100;
  const tie2 = world3.evaluateEnding();
  check('Colette wins the tie over the head maid', tie2.partner && tie2.partner.id === 'colette');
}

/* ------------------------------------------------------------------ */
/* 15. Battle juice (v7): hit-stop and the BREAK shatter flash are      */
/* visual-only — they freeze or flash the frame, never the rules.       */
/* ------------------------------------------------------------------ */
section('15. Battle juice (v7)');
{
  const world = createWorld(createRandom(71));
  world.startBattle(0);
  const battle = world.state.battle;
  check('hit-stop starts at zero', battle.hitstop === 0);
  check('BREAK flash starts at zero', battle.breakFlash === 0);
  // A landed strike sets a hit-stop and a damage float; the freeze is then
  // consumed by step() without advancing the timing bar or the animation.
  world.chooseCommand('strike');
  world.lockTiming(0);
  if (world.state.battle.phase === 'qte') world.lockQte(0);
  check('a landed hit sets a hit-stop', battle.hitstop > 0);
  check('a landed hit leaves a damage float', battle.floats.length > 0);
  const hpBefore = battle.enemyHp;
  const hitstop = battle.hitstop;
  world.step(STEP);
  check('hit-stop freezes the duel for a beat', battle.enemyHp === hpBefore && battle.hitstop < hitstop);
  // A turn still resolves quickly: the resolve beat turns over within 60 steps.
  let n = 0;
  while (battle.phase !== 'choose' && n < 60) {
    world.step(STEP);
    n += 1;
  }
  check('a duel turn resolves within 60 steps', battle.phase === 'choose', `phase=${battle.phase} after ${n}`);
  // A BREAK, forced deterministically with the Golden Rose at 99 stagger,
  // sets the long hit-stop and the shatter flash, and both decay.
  battle.enemyStagger = 99;
  world.chooseCommand('items');
  world.useItem('rose');
  check('a BREAK kneels the champion', battle.enemyKneel === true);
  check('a BREAK sets the shatter flash', battle.breakFlash > 0);
  check('a BREAK sets the long hit-stop', battle.hitstop > 0.1);
  const flash = battle.breakFlash;
  world.step(STEP);
  check('the shatter flash decays through the freeze', battle.breakFlash < flash);
}

/* ------------------------------------------------------------------ */
console.log(`\n${passed} passed, ${failed} failed.`);
if (failed > 0) {
  console.log(`Failures: ${failures.join(', ')}`);
  process.exitCode = 1;
}
console.log(`Colette record sanity: ${COLETTE.name} — ${COLETTE.title}`);
console.log(`Head maid record sanity: ${HEADMAID.name} — ${HEADMAID.title}`);
