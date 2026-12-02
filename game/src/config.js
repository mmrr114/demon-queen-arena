// Every tuning number, colour and line of dialogue in one place. The playfield is a fixed
// 960x540 logical area; the renderer scales it to the window, so no rule below depends on the
// screen size. All characters are adults. Every line is written to be safe on a public
// screenshot: dominance here is posture, dialogue, hierarchy and ritual, never explicitness.

export const FIELD = { width: 960, height: 540 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The arena's advertised prize: a concrete purse, named everywhere it matters. */
export const PRIZE = { amount: '10,000 gold crowns', name: "the champion's purse" };

/** The player's duelist: Ren, a cute otokonoko who slipped in on a golden invitation. */
export const PLAYER = {
  name: 'Ren',
  title: 'the Lone Challenger',
  maxHp: 100,
  strike: 12,
  special: 22,
  counter: 5,
  chip: 2,
  spMax: 100,
  spPerHit: 14,
  spPerTaken: 10,
  spProvoke: 18,
};

/** What a command costs, in SP. */
export const SP_COST = { special: 35, specialHalf: 17 };

/** Timing-bar quality bands: distance from the sweet spot, as a fraction of the bar. */
export const TIMING = { perfect: 0.07, good: 0.18, sweepSeconds: 0.9 };

/** Rung clear bonus pieces. */
export const SCORE = {
  base: 500,
  perRung: 200,
  perHp: 8,
  perFastTurn: 30,
  fastTurns: 12,
  perAccuracy: 5,
};

/** The intro sequence: how Ren got in, and what the ladder promises. */
export const INTRO_LINES = [
  'Above the city, the Mistress keeps a high-class salon — chandeliers, tea, and smiles that never reach her eyes.',
  'Below it, hidden behind a velvet curtain, lies her true business: an underground arena, an absolute matriarchy, officially women-only.',
  'Ren is not here for glory. His little sister lies ill with a strange sickness no healer in the city can cure — and the only treatment costs a fortune.',
  `The prize is a single Wish — and the champion's purse beside it: ${PRIZE.amount}, enough to pay the healers of the capital, with coin to spare.`,
  'Tonight a golden invitation was delivered to the wrong address — and Ren, a cute young man with ribboned hair and a frilly arena outfit, slipped in with it.',
  'The Mistress found him. She laughed. And, amused, she let him fight.',
  'Ren: "One Wish. Eight duels. For her. I did not sneak in here to lose."',
];

/**
 * The ladder: eight rungs. Every champion is an adult with a race, a signature weapon with a
 * mechanical trait, and one hidden-weapon trick that fires once per duel.
 */
export const CHAMPIONS = [
  {
    id: 'mira',
    name: 'Mira',
    title: 'Gatekeeper of the Pit',
    epithet: 'First Rung',
    race: 'Human',
    weapon: 'Longsword',
    trait: 'Balanced',
    traitDesc: 'No modifier — an honest blade.',
    trick: 'Pommel Flash-Stone',
    trickDesc: 'A dazzling flash from her pommel.',
    trickEffect: 'dazzle',
    lore: 'A former palace guard who wished for a door she could never lose. She guards the first rung like a gate.',
    hp: 80,
    strike: 10,
    special: 18,
    counter: 4,
    specialName: 'Iron Heel Drop',
    specialDesc: 'A boot comes down like a gavel.',
    ai: { strike: 0.55, special: 0.1, guard: 0.2, provoke: 0.15 },
    colors: { skin: '#f2c9a4', hair: '#c23b2e', dress: '#8e1f1f', accent: '#f2c94c', trim: '#2a1214', prop: '#d8d8e0' },
    signature: '#d84a3a',
    pose: 'longsword',
    intro: [
      'Mira: "Halt, little challenger. The Pit does not open for boys who wander in by mistake."',
      'Ren: "I did not wander. I came to climb."',
      'Mira: "Then climb over me. Kneel first, if you would like a head start."',
      'Mira: "Wait — are you... a boy? You are prettier than half my regiment. Focus, Mira. Focus."',
    ],
    mid: 'Mira: "Hmph. You have better footing than I gave you credit for. Do not let it go to your head."',
    win: 'Mira: "Take the rung. The Duchess will not be as polite as I was."',
    lose: 'Mira: "Down you go. The floor suits you — stay there and think about your manners."',
    submit: 'You kneel, bow your head, and polish Mira\'s boot with your sleeve while the crowd cheers her name.',
  },
  {
    id: 'selene',
    name: 'Selene',
    title: 'Duchess of the Moonlit Court',
    epithet: 'Second Rung',
    race: 'Moon-Elf',
    weapon: 'Rapier',
    trait: 'Swift',
    traitDesc: 'The timing bar sweeps faster against her.',
    trick: 'Moonpetal Dart',
    trickDesc: 'A dart flicked from her hairpin.',
    trickEffect: 'dart',
    lore: 'A moon-elf duelist who wished to dance under a moon that never sets. Her rapier never misses a beat.',
    hp: 100,
    strike: 12,
    special: 22,
    counter: 5,
    specialName: 'Curtsey of Thorns',
    specialDesc: 'The rapier snaps — a lesson in posture.',
    ai: { strike: 0.4, special: 0.2, guard: 0.2, provoke: 0.2 },
    colors: { skin: '#f6d3b8', hair: '#8e6cc8', dress: '#3d1a5e', accent: '#c9a227', trim: '#1c0b2e', prop: '#dfe6ea' },
    signature: '#9a7bd8',
    pose: 'rapier',
    intro: [
      'Selene: "Oh, how charming. A challenger with mud on his boots and hope in his eyes."',
      'Selene: "And such lovely hair. Tell me, little one — do you braid it yourself, or does it simply obey you?"',
      'Selene: "The Wish is not what you think it is, little one. Ask me again when you have earned my trust — if the Queen permits it."',
      'Ren: "I listen better with a sword in my hand."',
      'Selene: "Then we shall see how well you listen on your knees."',
    ],
    mid: 'Selene: "You dare strike back? Delightful. Most boys simply apologise and stay down."',
    win: 'Selene: "Well struck. Take my ribbon as your prize — and do not lose it to the oni."',
    lose: 'Selene: "There. Chin up, shoulders back. Even a loser can have good posture."',
    submit: 'You carry Selene\'s cloak to her seat, bow, and pour her tea while she inspects your manners.',
  },
  {
    id: 'kaede',
    name: 'Kaede',
    title: 'the Oni Brawler',
    epithet: 'Third Rung',
    race: 'Oni',
    weapon: 'Kanabo',
    trait: 'Heavy',
    traitDesc: 'Her hits build 50% more stagger.',
    trick: 'Iron Bead Volley',
    trickDesc: 'A fan of thrown iron beads.',
    trickEffect: 'beads',
    lore: 'An oni brawler who wished for a worthy brawl. Her kanabo has ended more arguments than words ever did.',
    hp: 118,
    strike: 15,
    special: 25,
    counter: 5,
    specialName: 'Thousand Petal Cut',
    specialDesc: 'A kanabo swing like a landslide.',
    ai: { strike: 0.5, special: 0.15, guard: 0.15, provoke: 0.2 },
    colors: { skin: '#e8a87c', hair: '#1f6f6b', dress: '#0f4c5c', accent: '#e3646e', trim: '#0a2e33', prop: '#8a6d4b' },
    signature: '#e3646e',
    pose: 'kanabo',
    intro: [
      'Kaede: "The arena sings when steel is drawn. Do you hear it, challenger?"',
      'Ren: "I hear it. I intend to be the last one standing when it stops."',
      'Kaede: "Bold. And small. And — ha! — cuter than my little sister. The dance only ends when one of us bows. I never bow."',
    ],
    mid: 'Kaede: "Your footwork is honest. I will remember it — after I knock it from under you."',
    win: 'Kaede: "A clean bout. You brawl well, challenger. The lamia will not give you a fair tempo."',
    lose: 'Kaede: "The dance is over. Bow, challenger — even a defeated dancer bows."',
    submit: 'You bow low, set down your pride, and carry Kaede\'s kanabo to the rack as the crowd applauds her form.',
  },
  {
    id: 'vespera',
    name: 'Vespera',
    title: 'the Coiled Duchess',
    epithet: 'Fourth Rung',
    race: 'Lamia',
    weapon: 'Whip',
    trait: 'Reach',
    traitDesc: 'Her Provoke also chips 3 HP.',
    trick: 'Tail-Tip Dart',
    trickDesc: 'A dart flicked from the tip of her tail.',
    trickEffect: 'dart',
    lore: 'A lamia who wished for legs she never had — then decided her coil was better. Her whip reaches where swords cannot.',
    hp: 126,
    strike: 14,
    special: 26,
    counter: 6,
    specialName: 'Serpent\'s Embrace',
    specialDesc: 'The whip coils like a serpent around its prey.',
    ai: { strike: 0.4, special: 0.25, guard: 0.2, provoke: 0.15 },
    colors: { skin: '#f2d3a0', hair: '#2e7d5b', dress: '#123f2e', accent: '#e8c94c', trim: '#081f16', prop: '#c9a227' },
    signature: '#4caf7d',
    pose: 'whip',
    intro: [
      'Vespera: "Sss. A little challenger, all ribbons and nerve. Come closer, sweet thing — I do not bite."',
      'Ren: "Your contract — what did you wish for?"',
      'Vespera: "Legs, once. Now I wish for a challenger who does not flinch. You flinch, but you stay. Interesting."',
      'Vespera: "Some of us fight for the Wish. Some of us fight because we suspect what the Wish truly is. Which are you, sweet thing?"',
      'Vespera: "Do not worry. My coil is only for show... mostly."',
    ],
    mid: 'Vespera: "You broke my embrace? How rude. And how interesting."',
    win: 'Vespera: "The cards lied to me, just this once. Go on, challenger — the dark-elf is waiting."',
    lose: 'Vespera: "Shh. The coil is only for show. Kneel, and the show is over."',
    submit: 'Her coil settles around you like a velvet rope as you kneel and present Vespera\'s fan.',
  },
  {
    id: 'ophelia',
    name: 'Ophelia',
    title: 'the Velvet Alchemist',
    epithet: 'Fifth Rung',
    race: 'Dark-Elf',
    weapon: 'Twin Daggers',
    trait: 'Pierce',
    traitDesc: 'Her Strike ignores half of Guard\'s reduction.',
    trick: 'Sleep-Dust Vial',
    trickDesc: 'A vial of sparkling sleep-dust.',
    trickEffect: 'sleep',
    lore: 'A dark-elf alchemist who wished for a potion that could bottle a perfect evening. Her daggers are dipped in moonlight.',
    hp: 130,
    strike: 14,
    special: 27,
    counter: 6,
    specialName: 'Velvet Binding',
    specialDesc: 'Twin daggers flash — silk ribbons of light coil around the challenger.',
    ai: { strike: 0.35, special: 0.3, guard: 0.2, provoke: 0.15 },
    colors: { skin: '#c9a0c8', hair: '#e8b4c8', dress: '#4a1445', accent: '#e364a8', trim: '#22061f', prop: '#dfe6ea' },
    signature: '#e364a8',
    pose: 'daggers',
    intro: [
      'Ophelia: "Oh, a boy who climbed this far? The Mistress must find you... amusing."',
      'Ophelia: "Let me read your fortune, challenger. I see velvet, and you, wrapped in it."',
      'Ren: "Save the fortune. I came for the top of the ladder."',
      'Ophelia: "The top is a throne, dear. Thrones are not for boys who cannot sit still."',
    ],
    mid: 'Ophelia: "You slipped my binding? How rude. And how interesting."',
    win: 'Ophelia: "The vials lied to me, just this once. Go on, challenger — the kunoichi is waiting."',
    lose: 'Ophelia: "Shh. The ribbons are only for show. Kneel, and the show is over."',
    submit: 'Velvet ribbons drape over your shoulders like a servant\'s sash as you kneel and present Ophelia\'s fan.',
  },
  {
    id: 'suzune',
    name: 'Suzune',
    title: 'the Fox-Eared Kunoichi',
    epithet: 'Sixth Rung',
    race: 'Fox Demi-Human',
    weapon: 'Twin War Fans',
    trait: 'Elusive',
    traitDesc: 'The first attack against her each duel is halved.',
    trick: 'Blinding Powder',
    trickDesc: 'A puff of glittering powder.',
    trickEffect: 'blind',
    lore: 'A fox-eared kunoichi who wished to be seen — truly seen — just once. Her war fans hide a hundred tricks.',
    hp: 124,
    strike: 15,
    special: 26,
    counter: 6,
    specialName: 'Nine-Tail Flourish',
    specialDesc: 'The war fans snap open — a storm of petals and steel.',
    ai: { strike: 0.45, special: 0.2, guard: 0.15, provoke: 0.2 },
    colors: { skin: '#f6d3b8', hair: '#e8a34c', dress: '#7a1f2e', accent: '#f2c94c', trim: '#2e0a12', prop: '#dfe6ea' },
    signature: '#e8a34c',
    pose: 'fans',
    intro: [
      'Suzune: "Hee hee! The little challenger! I heard about you from the lamia — she said you were cute. She undersold you."',
      'Ren: "I am not cute. I am a challenger."',
      'Suzune: "You can be both, you know. Watch my fans, little one — blink and the duel is over."',
    ],
    mid: 'Suzune: "Ooh, you caught my fan! Nobody catches my fan. You are full of surprises, little challenger."',
    win: 'Suzune: "Fine, fine — take the rung! The dragonborn will not be as fun as me, though. She never laughs."',
    lose: 'Suzune: "Down you go! Do not pout — it only makes you cuter."',
    submit: 'You kneel and fold Suzune\'s war fans with great ceremony while her tail swishes in triumph.',
  },
  {
    id: 'valeria',
    name: 'Valeria',
    title: 'the Dragonborn Knight',
    epithet: 'Seventh Rung',
    race: 'Dragonborn',
    weapon: 'Greatsword',
    trait: 'Heavy',
    traitDesc: 'Her hits build 50% more stagger.',
    trick: 'Dragonbreath Flare',
    trickDesc: 'A flare from a wrist vial, hot as dragonbreath.',
    trickEffect: 'flare',
    lore: 'A dragonborn knight who wished for a hoard worth guarding. She guards the seventh rung with a greatsword and a code of honour.',
    hp: 148,
    strike: 16,
    special: 29,
    counter: 7,
    specialName: 'Judgement of the Throne',
    specialDesc: 'A greatsword falls like a verdict.',
    ai: { strike: 0.5, special: 0.2, guard: 0.2, provoke: 0.1 },
    colors: { skin: '#e8b98f', hair: '#d8d8e0', dress: '#5c6470', accent: '#c9a227', trim: '#1c1e24', prop: '#b8c0cc' },
    signature: '#7fb2d9',
    pose: 'greatsword',
    intro: [
      'Valeria: "Seven rungs. Seven women sent to the floor. You have my attention, challenger."',
      'Valeria: "I am the last wall before the Mistress. Walls do not move, boy. They break what hits them."',
      'Valeria: "I guard the throne room because the Queen asked me to. What she waits for up there is not a challenger. It is a sign."',
      'Ren: "Then I will be the first thing to climb over you."',
      'Valeria: "Climb, then. The throne room is behind me — and I do not kneel."',
    ],
    mid: 'Valeria: "You cracked my guard. No one has done that in three seasons."',
    win: 'Valeria: "Take the final rung. The Mistress has waited a long time for someone worth her time."',
    lose: 'Valeria: "The wall stands. Kneel, challenger — it is the only honest place left for you."',
    submit: 'You kneel before Valeria\'s greatsword, bow your head, and hold her helm while she takes her seat.',
  },
  {
    id: 'mistress',
    name: 'The Mistress',
    title: 'Demon Queen of the Hollow Arena',
    epithet: 'Final Rung',
    race: 'Demon Queen',
    weapon: 'Sceptre',
    trait: 'Royal',
    traitDesc: 'Her Special costs less SP.',
    trick: 'Crown-Beam Flare',
    trickDesc: 'A beam of light from her crown.',
    trickEffect: 'beam',
    lore: 'The elegant proprietor of the salon above — and the Demon Queen of the arena below. Her Wish is the arena itself.',
    hp: 180,
    strike: 18,
    special: 32,
    special2: 40,
    counter: 8,
    specialName: 'Crown of the Hollow',
    specialDesc: 'The Queen rises from her throne. The arena holds its breath.',
    special2Name: 'Throne of Ruin',
    special2Desc: 'Her true form answers in fire and gold.',
    ai: { strike: 0.4, special: 0.3, guard: 0.15, provoke: 0.15 },
    colors: { skin: '#f6d3b8', hair: '#1a1a22', dress: '#12060f', accent: '#c9a227', trim: '#000000', prop: '#c9a227' },
    signature: '#c9a227',
    queenColors: { skin: '#f2c9a4', hair: '#3d0a14', dress: '#3d0a14', accent: '#e5534b', trim: '#12060f', prop: '#e5534b' },
    pose: 'sceptre',
    intro: [
      'The Mistress: "So. The little challenger reaches my throne at last."',
      'The Mistress: "You climbed my ladder, bowed to my champions, and still you stand. How... entertaining."',
      'The Mistress: "Every champion here fights for a Wish. And every Wish is a thread in a design older than this city. Climb, little challenger — and see what the design wants with you."',
      'Ren: "You run this arena from the shadows. Why hide behind a mistress\'s mask?"',
      'The Mistress: "Hide? Oh, little challenger. The mask IS the mercy. Now — kneel, or be crowned in defeat."',
      'The Mistress: "I am the Demon Queen of this hollow. And you, my dear, are the finest toy to walk in here in years."',
    ],
    mid: 'The Mistress: "You cut the Queen?! Oh, bravo. I have not bled in a century — I almost forgot the colour."',
    win: 'The Mistress: "Take the crown, challenger. You have earned the only thing in this arena I could not give: my respect."',
    lose: 'The Mistress: "Kneel, my little champion. The throne was never the prize. You were."',
    submit: 'You kneel at the foot of the throne and present the Queen\'s crown on a velvet cushion. The arena roars.',
  },
];

/** The five commands, in the order they appear on the command bar. */
export const COMMANDS = [
  { id: 'strike', name: 'Strike', key: '1', hint: 'Beat Provoke · loses to Guard & Special' },
  { id: 'special', name: 'Special', key: '2', hint: 'Costs 35 SP · beats Strike, loses to Provoke' },
  { id: 'guard', name: 'Guard', key: '3', hint: 'Beats Strike & Special · loses to Provoke' },
  { id: 'provoke', name: 'Provoke', key: '4', hint: 'Beats Guard & Special · loses to Strike' },
  { id: 'items', name: 'Items', key: '5', hint: 'Arena items & hidden weapons' },
];

/** Rock-paper-scissors table: outcome of the player's command against the enemy's. */
export const RPS = {
  strike: { strike: 'trade', special: 'lose', guard: 'blocked', provoke: 'win' },
  special: { strike: 'win', special: 'clash', guard: 'blocked', provoke: 'lose' },
  guard: { strike: 'counter', special: 'counter', guard: 'standoff', provoke: 'broken' },
  provoke: { strike: 'lose', special: 'win', guard: 'win', provoke: 'standoff' },
};

/** Queen's Decrees: every 3rd turn, one applies to the next turn, bannered and enforced. */
export const DECREES = [
  { id: 'noguard', name: 'NO GUARD', desc: 'Guard fails this turn — no counter, no shelter.' },
  { id: 'doublesp', name: 'DOUBLE SP', desc: 'All SP gained this turn is doubled.' },
  { id: 'haste', name: 'HASTE', desc: 'The timing bar sweeps much faster this turn.' },
  { id: 'halfcost', name: 'HALF-COST SPECIALS', desc: 'Specials cost half SP this turn.' },
  { id: 'firstcrit', name: 'FIRST-HIT CRIT', desc: 'The first hit landed this turn is a critical.' },
];

/** Arena items: one per duel, three per run, from the Items command. */
export const ARENA_ITEMS = [
  { id: 'drink', name: 'Cheer Drink', desc: '+30 HP, on the house.', perDuel: 1 },
  { id: 'smoke', name: 'Smoke Pellet', desc: 'Evade the next attack.', perDuel: 1 },
  { id: 'rose', name: 'Golden Rose', desc: '+50 enemy stagger.', perDuel: 1 },
];

/** The player's hidden-weapon pouch: 3 charges per run, shared with the item menu. */
export const POUCH_ITEMS = [
  { id: 'needle', name: 'Sleeve Needle', desc: 'During an enemy Special or trick: guarantees the counter.' },
  { id: 'pellet', name: 'Flash Pellet', desc: 'Enemy weakened: her next two attacks halved.' },
  { id: 'incense', name: 'Sweet Incense', desc: 'Enemy skips a turn, drowsy. Comedy ensues.' },
];

export const POUCH_CHARGES = 3;
export const ARENA_ITEMS_PER_RUN = 3;

/** Arcade ranks, from one duel's score gain (rung bonus, HP, speed, timing). */
export function rankFor(scoreGain) {
  if (scoreGain >= 2200) return 'S';
  if (scoreGain >= 1800) return 'A';
  if (scoreGain >= 1400) return 'B';
  if (scoreGain >= 1000) return 'C';
  return 'D';
}

export const PALETTE = {
  backdrop: '#0d0710',
  arena: '#1c0f22',
  floor: '#2a1830',
  floorLine: '#3d2346',
  panel: '#241428',
  panelEdge: '#c9a227',
  text: '#f0e6cf',
  muted: '#b39db8',
  gold: '#c9a227',
  goldHi: '#d8b56a',
  goldLo: '#a87f3f',
  crimson: '#b04038',
  hpPlayer: '#4fc3f7',
  hpEnemy: '#c96a5e',
  sp: '#b06fd8',
  timingGood: '#4fc3f7',
  timingPerfect: '#d8b56a',
  shadow: 'rgba(0,0,0,0.55)',
};

/** Elegant serif for headings and titles; warm sans for body and dialogue. */
export const FONT_SERIF = '"Hiragino Mincho ProN", "Hiragino Mincho Pro", "Yu Mincho", "YuMincho", "Noto Serif JP", "Songti SC", Georgia, serif';
export const FONT_BODY = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif';

export const FONT = FONT_BODY;

/**
 * The strict layout grid every screen is drawn from. The 960x540 field is split into
 * fixed zones, so nothing is ever drawn at an ad-hoc coordinate: a top HUD bar, a
 * reserved decree slot, a centre stage zone with a fixed ground line, and a fixed-height
 * bottom deck (a 3-line log over an even command grid).
 */
export const LAYOUT = {
  margin: 20,
  hud: { y: 6, h: 68 },
  decree: { y: 78, h: 22 },
  stage: { y: 104, h: 292, groundY: 380 },
  deck: { y: 404, h: 128 },
  log: { y: 416, lines: 3, lineHeight: 17 },
  cmds: { y: 464, h: 60 },
  colGap: 24,
  rowHeight: 30,
};

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'demon-queen-arena.best';
/** Where the unlocked gallery is kept between visits (this browser only). */
export const GALLERY_KEY = 'demon-queen-arena.gallery';

/* ------------------------------------------------------------------ */
/* The Queen's Tower: the roguelite loop (v4).                         */
/*                                                                    */
/* A run climbs the tower's 8 floors and ends on defeat or a clear.   */
/* Defeat settles into VALOR, spent in the Salon on permanent growth, */
/* skills, affinity sparring and Colette's shop. Meta-progression     */
/* persists for the whole session (in memory).                        */
/* ------------------------------------------------------------------ */

/** Tower stat scaling: a fresh Ren can beat floors 1-2; floors 3+ out-stat him. */
export const TOWER_SCALE = { hpPerFloor: 0.18, dmgPerFloor: 0.08 };

/** A champion's finisher: at 25% HP she telegraphs it one turn ahead, then fires a
 *  hard Counter QTE on the next turn. Success evades it entirely; failure is massive
 *  damage — enough to end a fresh Ren. */
export const FINISHERS = {
  mira: { name: 'Gavel of the Pit', desc: 'Her longsword falls like a sentence.' },
  selene: { name: 'Moonlit Guillotine', desc: 'The rapier descends with the moon.' },
  kaede: { name: 'Thousand Petal Crash', desc: 'The kanabo comes down like a landslide.' },
  vespera: { name: 'Coil of the Deep', desc: 'The whip coils — and does not let go.' },
  ophelia: { name: 'Velvet Guillotine', desc: 'Twin daggers close like a curtain.' },
  suzune: { name: 'Nine-Tail Tempest', desc: 'The war fans open into a storm.' },
  valeria: { name: 'Judgement of the Throne', desc: 'The greatsword falls like a verdict.' },
  mistress: { name: 'Throne of Ruin', desc: 'The Queen rises, and the arena kneels.' },
  colette: { name: 'The Final Sale', desc: 'Every coin in the house, thrown at once.' },
  maid: { name: 'The Perfect Service', desc: 'Every dart, every tray — at once, and perfectly on time.' },
};

/** Finisher damage: 105 + 8 per floor, before Guard / Queen's Bane / Intel reduction.
 *  Lethal to a fresh Ren (100 HP) on every floor; a grown Ren — more max HP, Guard
 *  reduction — can survive one, which is the point of the growth loop. */
export const FINISHER_BASE = 105;
export const FINISHER_PER_FLOOR = 8;
/** The finisher's Counter QTE half-width (fraction of the bar); intel widens it. */
export const FINISHER_ZONE = 0.08;
export const FINISHER_ZONE_INTEL = 0.20;

/** Valor earned when a run settles: one line per performance measure. */
export const VALOR = {
  perFloor: 75,
  perDamage: 4,
  perTurn: 2,
  perBreak: 25,
  perCrit: 10,
  perQte: 15,
  clearBonus: 250,
  /** The house pays for the show: every settled run earns this, win or lose. */
  participation: 75,
};

/** Permanent attributes, bought with Valor in the Salon. Cost of level n (1-based)
 *  is baseCost + costStep * (n - 1); each caps at `cap` levels. */
export const UPGRADES = [
  { id: 'power', name: 'Power', desc: '+10% damage dealt', baseCost: 80, costStep: 60, cap: 5 },
  { id: 'guard', name: 'Guard', desc: '−4% damage taken', baseCost: 80, costStep: 60, cap: 5 },
  { id: 'vitality', name: 'Vitality', desc: '+12 max HP', baseCost: 80, costStep: 60, cap: 5 },
  { id: 'spirit', name: 'Spirit', desc: '+12% SP gained', baseCost: 80, costStep: 60, cap: 5 },
  { id: 'technique', name: 'Technique', desc: '+5% crit chance, wider gold zone', baseCost: 100, costStep: 70, cap: 5 },
];

export function upgradeCost(upgrade, level) {
  return upgrade.baseCost + upgrade.costStep * level;
}

/** The skill tree: bought with Valor, or granted free by affinity stages and by
 *  beating Colette. `cost: 0` means it cannot be bought — it must be earned. */
export const SKILLS = [
  { id: 'secondWind', name: 'Second Wind', desc: 'Revive once per run at 30% HP.', cost: 200 },
  { id: 'guardCounter', name: 'Guard Counter', desc: 'Guard wins also reflect 50% damage.', cost: 180 },
  { id: 'spSurge', name: 'SP Surge', desc: 'Start each duel with +30 SP.', cost: 150 },
  { id: 'roseStep', name: 'Rose Step', desc: 'Counter QTE gold zones wider.', cost: 160 },
  { id: 'queensBane', name: "Queen's Bane", desc: 'Finisher damage taken −30%.', cost: 220 },
  { id: 'goldenTongue', name: 'Golden Tongue', desc: 'Shop prices −25%, +15% Valor. (Beat Colette.)', cost: 0 },
  { id: 'maidsBlessing', name: "Head Maid's Blessing", desc: 'Affinity gains +50%, shop prices −15%. (Beat the head maid.)', cost: 0 },
];

/** Extra pouch items, unlocked by affinity stages. They share the pouch's charges. */
export const AFFINITY_POUCH_ITEMS = [
  { id: 'moonpetal', name: 'Moonpetal Tonic', desc: 'Heal 40 HP, mid-duel.' },
  { id: 'thorn', name: 'Thorn Charm', desc: 'Deal 25 damage and +50 enemy stagger.' },
  { id: 'veil', name: 'Silver Veil', desc: 'Evade the next two attacks.' },
];

/**
 * Affinity stage rewards, per champion: at 25 / 50 / 75 / 100 she grants an item, a
 * skill, intel on another champion, or a purse of Valor. Intel on champion X widens
 * her Finisher's counter window and halves the blow on a failed counter, and widens
 * her hidden-trick window too.
 */
export const AFFINITY_REWARDS = {
  mira: [
    { stage: 25, kind: 'item', item: 'moonpetal' },
    { stage: 50, kind: 'skill', skill: 'spSurge' },
    { stage: 75, kind: 'intel', target: 'kaede' },
    { stage: 100, kind: 'valor', amount: 150 },
  ],
  selene: [
    { stage: 25, kind: 'skill', skill: 'roseStep' },
    { stage: 50, kind: 'intel', target: 'vespera' },
    { stage: 75, kind: 'item', item: 'thorn' },
    { stage: 100, kind: 'valor', amount: 150 },
  ],
  kaede: [
    { stage: 25, kind: 'intel', target: 'ophelia' },
    { stage: 50, kind: 'item', item: 'veil' },
    { stage: 75, kind: 'skill', skill: 'guardCounter' },
    { stage: 100, kind: 'valor', amount: 200 },
  ],
  vespera: [
    { stage: 25, kind: 'item', item: 'thorn' },
    { stage: 50, kind: 'skill', skill: 'queensBane' },
    { stage: 75, kind: 'intel', target: 'suzune' },
    { stage: 100, kind: 'valor', amount: 150 },
  ],
  ophelia: [
    { stage: 25, kind: 'skill', skill: 'secondWind' },
    { stage: 50, kind: 'intel', target: 'valeria' },
    { stage: 75, kind: 'item', item: 'moonpetal' },
    { stage: 100, kind: 'valor', amount: 200 },
  ],
  suzune: [
    { stage: 25, kind: 'intel', target: 'mistress' },
    { stage: 50, kind: 'item', item: 'veil' },
    { stage: 75, kind: 'skill', skill: 'spSurge' },
    { stage: 100, kind: 'valor', amount: 150 },
  ],
  valeria: [
    { stage: 25, kind: 'item', item: 'moonpetal' },
    { stage: 50, kind: 'skill', skill: 'guardCounter' },
    { stage: 75, kind: 'intel', target: 'mistress' },
    { stage: 100, kind: 'valor', amount: 250 },
  ],
  mistress: [
    { stage: 25, kind: 'skill', skill: 'queensBane' },
    { stage: 50, kind: 'intel', target: 'colette' },
    { stage: 75, kind: 'item', item: 'veil' },
    { stage: 100, kind: 'valor', amount: 300 },
  ],
  colette: [
    { stage: 25, kind: 'item', item: 'veil' },
    { stage: 50, kind: 'skill', skill: 'secondWind' },
    { stage: 75, kind: 'intel', target: 'mistress' },
    { stage: 100, kind: 'valor', amount: 250 },
  ],
  maid: [
    { stage: 25, kind: 'item', item: 'veil' },
    { stage: 50, kind: 'skill', skill: 'queensBane' },
    { stage: 75, kind: 'intel', target: 'mistress' },
    { stage: 100, kind: 'valor', amount: 300 },
  ],
};

/** Affinity gained from one sparring duel: fighting her, winning, BREAKs and crits. */
export const AFFINITY_GAIN = { fight: 4, win: 8, perBreak: 3, perCrit: 1, capPerDuel: 20 };

/** Colette, the Salon's shopkeeper — and a hidden 9th duelist. */
export const COLETTE = {
  id: 'colette',
  name: 'Colette',
  title: "the Salon's Shopkeeper",
  epithet: 'Hidden Duel',
  race: 'Human',
  weapon: 'Golden Ledger',
  trait: 'Merchant',
  traitDesc: 'Her strikes drain 5 SP.',
  trick: 'Coin Fan',
  trickDesc: 'A fan of gold coins, thrown like knives.',
  trickEffect: 'coins',
  lore: 'The elegant shopkeeper of the Salon above. She sells charms, stock and secrets — and, for a price, a duel. Her ledger has never once been wrong.',
  hp: 170,
  strike: 17,
  special: 30,
  counter: 7,
  specialName: 'Closing Time',
  specialDesc: 'The shop shutters slam — and so does her ledger.',
  ai: { strike: 0.45, special: 0.25, guard: 0.15, provoke: 0.15 },
  colors: { skin: '#f6d3b8', hair: '#3d2b1f', dress: '#5c1a2e', accent: '#e8c94c', trim: '#22061f', prop: '#e8c94c' },
  signature: '#3fae7a',
  pose: 'ledger',
  intro: [
    'Colette: "So the little challenger comes to my counter at last. You have spent so much here, I almost feel obliged to give you a discount."',
    'Colette: "Almost. Instead, I offer you something no coin can buy: a duel with the woman who sells the weapons."',
    'Ren: "You fight too?"',
    'Colette: "Darling, I run the house that sells the swords. Of course I fight. Shall we?"',
  ],
  mid: 'Colette: "Hmph. You have been spending your Valor well. Pity — I had already counted it as mine."',
  win: 'Colette: "Take it. Golden Tongue — my prices will never be the same for you again. Spend it well, challenger."',
  lose: 'Colette: "The house always wins, darling. Do come back when you have more to spend."',
  submit: 'You kneel, count out your last coins onto her counter, and bow as Colette sweeps them into her ledger with a smile.',
};

/** Lifetime Valor spent at Colette's shop before she agrees to a duel. */
export const COLETTE_UNLOCK_SPEND = 300;

/**
 * Seraphine, the Demon Queen's dark-elf head maid — the second hidden duelist, and the
 * strongest in the game (above the Queen's floor-8 form). She is the Mistress's right
 * hand and actually runs the salon and the arena day to day. An audience is granted
 * only after Ren has both cleared the tower once AND beaten Colette. Beating her
 * grants the Head Maid's Blessing — and the Revelation, told to Ren directly.
 */
export const HEADMAID = {
  id: 'maid',
  name: 'Seraphine',
  title: 'Head Maid of the Demon Queen',
  epithet: "The Queen's Right Hand",
  race: 'Dark-Elf',
  weapon: 'Hair-Stick Darts',
  trait: 'Impeccable',
  traitDesc: 'Her timing bar is the fastest in the game.',
  trick: 'Silver Tray Toss',
  trickDesc: 'A silver tray, thrown like a discus.',
  trickEffect: 'tray',
  lore: "The Demon Queen's right hand — the dark-elf head maid who truly runs the salon and the arena. Her hair sticks are darts; her tray has ended duels.",
  hp: 170,
  strike: 18,
  special: 32,
  counter: 8,
  specialName: 'Impeccable Service',
  specialDesc: 'Every dart and every tray, perfectly on time.',
  ai: { strike: 0.4, special: 0.3, guard: 0.15, provoke: 0.15 },
  colors: { skin: '#c9a0c8', hair: '#e8e8f0', dress: '#14141c', accent: '#d8d8e0', trim: '#000000', prop: '#d8d8e0' },
  signature: '#d8d8e0',
  pose: 'maid',
  intro: [
    'Seraphine: "The Mistress is occupied. You will deal with me — the woman who actually runs this house."',
    'Seraphine: "I serve the tea, I keep the ledger, I wind the clocks. And when the Queen needs a wall, I am the wall."',
    'Ren: "A head maid? I expected... I do not know what I expected."',
    'Seraphine: "Perfection, I hope. My darts are hair sticks, my tray is a shield, and my service is impeccable. Shall we begin?"',
    'Seraphine: "Do try to keep up, challenger. The Queen is watching — and she hates to be kept waiting."',
  ],
  mid: 'Seraphine: "Impossible... the tray, the darts — all of it, undone? No. No, I do not falter. Not before her."',
  win: 'Seraphine: "You... you truly are... Very well. The Queen told me what to say if anyone ever beat me. Listen, challenger — the Revelation, the Fated One, the Link. It is all true. And now the Queen will want to see you herself."',
  lose: 'Seraphine: "The house remains in order. Return when you can keep up, challenger — the Queen despises tardiness."',
  submit: "You kneel, bow, and present Seraphine's silver tray on both hands while she inspects your posture with a pocket watch.",
};

/* ------------------------------------------------------------------ */
/* The Revelation: world lore and the three endings (v5).               */
/* ------------------------------------------------------------------ */

/**
 * The codex: lore entries unlocked by play. `unlock` is one of 'always',
 * 'affinity25' (any champion's affinity at 25+), 'maid' (beat the head maid),
 * 'hidden' (see the hidden ending) or 'ending' (see any ending).
 */
export const LORE_CODEX = [
  {
    id: 'salon', title: 'The Salon Above', unlock: 'always',
    text: 'Above the city, the Mistress keeps a high-class salon — chandeliers, tea, and smiles that never reach her eyes. It is the public face of her house, and every coin that passes through it is counted twice: once by Colette, once by Seraphine.',
  },
  {
    id: 'wish', title: "The Tower's Wish", unlock: 'always',
    text: 'The prize is a single Wish, granted to anyone who clears the tower — and the champion\'s purse beside it: 10,000 gold crowns. The Wish is both lure and filter: only someone who clears the tower could plausibly be the one the Queen is waiting for.',
  },
  {
    id: 'contracts', title: 'The Wish Contracts', unlock: 'affinity25',
    hint: 'Raise any champion\'s affinity to 25 to learn what the champions suspect.',
    text: 'Every champion fights under a wish contract tied to her own desire — a door, a moon, a brawl, a pair of legs. But several of them privately suspect the Wish is not what it seems, and that the Queen\'s design is older and larger than any one of their wishes.',
  },
  {
    id: 'revelation', title: 'The Revelation', unlock: 'maid',
    hint: 'Beat the Queen\'s head maid — she knows the truth.',
    text: 'Ages ago the Demon Queen received a Revelation: in a specific human kingdom she would meet her Fated One. Once she completes the Link — a solemn magical soul-pact ritual, a courtly ceremony of candles, oaths and clasped hands — with that person, her sealed power will be fully unbound. She will lead the demon clans out of the demon realm into the human world, conquer the kingdom, and raise a great empire.',
  },
  {
    id: 'fated', title: 'The Fated One', unlock: 'hidden',
    hint: 'See the hidden ending to learn of the Fated One.',
    text: 'That is why she came to the human lands in disguise as the Mistress, built the salon front and the underground arena: to recruit battle-tested forces for the coming campaign, and to search for the Fated One. The tower\'s Wish and its rich prize are both lure and filter — only someone who clears the tower could plausibly be the Fated One.',
  },
  {
    id: 'cure', title: 'The Cure', unlock: 'ending',
    hint: 'Clear the tower to learn how the story ends for Ren\'s sister.',
    text: 'Ren did not climb for glory. His little sister lies ill with a strange sickness no local healer can cure, and the only treatment costs a fortune. Whatever ending he reaches, the purse — or the Queen\'s unbound power — pays for it. She is cured. That was always the point.',
  },
];

/**
 * The three endings, evaluated when Ren clears floor 8. Priority: hidden > romance >
 * normal. `{partner}` is replaced with the romance partner's name. All three are
 * recorded on the endings page in the gallery when seen.
 */
export const ENDINGS = {
  normal: {
    id: 'normal',
    name: 'The Normal Ending',
    title: 'DAWN — THE NORMAL ENDING',
    quote: 'The Mistress: "Go, little challenger. Dawn suits you."',
    hint: 'Clear the tower.',
    lines: [
      'Ren takes the purse of 10,000 gold crowns and the Wish he has won, and walks out of the arena as the sun rises over the city.',
      'The healers of the capital are paid in full. His little sister opens her eyes — and, for the first time in a year, laughs.',
      'He never sees the arena again. But some nights, when the wind comes down from the hill, he could swear he hears a salon laughing — and one voice, unreadable, calling his name.',
      'The Mistress watches him go from her balcony, a smile no one in her court can read.',
    ],
  },
  romance: {
    id: 'romance',
    name: 'The Romance Ending',
    title: 'A PROMISE — THE ROMANCE ENDING',
    quote: '{partner}: "Then I am coming with you. Contracts end. Promises do not."',
    hint: 'Clear the tower with a champion at max affinity (100).',
    lines: [
      'At the farewell, {partner} takes Ren\'s hand before the whole court — and confesses, plainly and without ceremony, that she will not let him walk out of her life.',
      'She presses a keepsake into his palm — a ribbon, a coin, a hair stick, hers — and promises to follow him once her wish contract ends. Some promises, she says, outrank queens.',
      'With her help beside the purse of 10,000 gold crowns, his little sister is cured within the week — and the house by the capital gains a new, laughing guardian.',
    ],
  },
  hidden: {
    id: 'hidden',
    name: 'The Hidden Ending — The Fated One',
    title: 'THE FATED ONE — THE HIDDEN ENDING',
    quote: 'The Demon Queen: "Kneel, my Fated One — and rise beside me."',
    hint: 'Clear the tower, beat the head maid, and hold intel on the Queen.',
    lines: [
      'The Queen descends from her throne and speaks the Revelation at last: long ago she was promised a Fated One — and Ren, who cleared her tower, is him.',
      'Before the whole court, the Link is performed: a solemn rite of candles, oaths and clasped hands, a soul-pact sealed in gold light. No more, and no less — a ceremony, and a vow.',
      'Her sealed power unbinds in a pillar of crimson and gold. As its first act, the Queen lays a hand on Ren\'s brow — and far away, in a small house by the capital, his little sister sits up, cured in an instant.',
      'Ren takes his place at her side. The demon clans march out of the hollow realm into the human world, and together they found an empire — family saved, power won, and the Queen\'s absolute favour his.',
    ],
  },
};

/**
 * The shop's stock. `kind` is 'consumable' (a permanent +1 to a per-run allowance) or
 * 'charm' (equipment: at most 3 charms owned at once). `minFloor` is the highest tower
 * floor reached before the item appears on the shelf.
 */
export const SHOP_ITEMS = [
  { id: 'pouchPlus', kind: 'consumable', name: 'Pouch Stitching', desc: '+1 hidden-weapon charge per run.', cost: 120, cap: 2, minFloor: 0 },
  { id: 'arenaPlus', kind: 'consumable', name: 'House Tab', desc: '+1 arena item use per run.', cost: 100, cap: 2, minFloor: 0 },
  { id: 'charmPower', kind: 'charm', name: 'Charm of Might', desc: '+8% damage dealt.', cost: 180, minFloor: 1 },
  { id: 'charmVitality', kind: 'charm', name: 'Charm of Vigor', desc: '+15 max HP.', cost: 160, minFloor: 1 },
  { id: 'charmSpirit', kind: 'charm', name: 'Charm of Zeal', desc: '+15 SP at each duel start.', cost: 140, minFloor: 2 },
  { id: 'charmValor', kind: 'charm', name: 'Charm of Fortune', desc: '+10% Valor earned.', cost: 200, minFloor: 2 },
  { id: 'charmTechnique', kind: 'charm', name: 'Charm of Grace', desc: '+5% crit chance.', cost: 220, minFloor: 4 },
];

/** At most this many charms can be owned at once (equipment slots). */
export const CHARM_SLOTS = 3;

export const HOWTO = [
  'Climb the Queen\'s Tower: eight floors, eight queens of the arena. The Mistress waits at the top.',
  'Each turn, pick a command: Strike, Special, Guard or Provoke. It is rock-paper-scissors:',
  'Strike beats Provoke · Provoke beats Guard & Special · Guard beats Strike & Special.',
  'Special costs 35 SP and hits hard — but a Provoke interrupts it.',
  'When you attack, a timing bar sweeps: press SPACE or click in the gold zone for a critical hit.',
  'Every champion has a weapon trait (see the VS splash) and one hidden-weapon trick, fired once per duel.',
  'When she fires her Special or her trick, a gold Counter QTE opens: time it right to halve the blow and gain SP.',
  'Winning exchanges fill Stagger — fill it and she BREAKS, kneeling a turn and taking +50% damage. Yours fills too.',
  'Every 3rd turn the Queen issues a Decree for the next turn. The crowd cheers crits and BREAKs — fill Crowd Favor for a boon.',
  'Press 5 for Items: arena items (one per duel, three per run) and your hidden-weapon pouch (3 charges per run).',
  'A champion at 25% HP gathers her FINISHER — a certain-kill strike, telegraphed one turn ahead. Counter its QTE or fall.',
  'Losing is the loop: a run settles into VALOR, spent in the Salon on permanent growth, skills, affinity sparring and Colette\'s shop.',
  'Defeat a champion to spar with her in the Salon. Raise her Affinity: at 25 / 50 / 75 / 100 she grants items, skills, or INTEL.',
  'Intel on a champion widens her Finisher\'s counter window and halves the blow if it lands — and widens her hidden-trick window too.',
  'Colette, the shopkeeper, sells charms and battle stock for Valor. Spend enough at her shop, and she will agree to a duel.',
  'Beat Colette, then clear the tower, and the Queen\'s head maid may grant you an audience — she is the strongest duel in the game.',
  'Clear the tower to see an ending. Three endings wait in the gallery: one for the climb, one for a promise, one for the Fated One.',
];
