// Every tuning number, colour and line of dialogue in one place. The playfield is a fixed
// 960x540 logical area; the renderer scales it to the window, so no rule below depends on the
// screen size. All characters are adults. Every line is written to be safe on a public
// screenshot: dominance here is posture, dialogue, hierarchy and ritual, never explicitness.

export const FIELD = { width: 960, height: 540 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Credits (lives) for a whole run. */
export const CREDITS = 3;

/** The player's duelist. */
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
export const SP_COST = { special: 35 };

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

/**
 * Arcade rank bands for the final results screen. The rank judges the run's score, with
 * each credit spent and each turn past the free allowance held against the challenger.
 */
export const RANK = {
  sScore: 9000,
  aScore: 6500,
  bScore: 4000,
  cScore: 1800,
  creditPenalty: 1200,
  turnPenalty: 15,
  freeTurns: 70,
};

/** The ladder: five champions, then the Mistress herself as the final boss. */
export const CHAMPIONS = [
  {
    id: 'mira',
    name: 'Mira',
    title: 'Gatekeeper of the Pit',
    epithet: 'First Rung',
    hp: 80,
    strike: 10,
    special: 18,
    counter: 4,
    specialName: 'Iron Heel Drop',
    specialDesc: 'A boot comes down like a gavel.',
    ai: { strike: 0.55, special: 0.1, guard: 0.2, provoke: 0.15 },
    colors: { skin: '#f2c9a4', hair: '#c23b2e', dress: '#8e1f1f', accent: '#f2c94c', trim: '#2a1214', prop: '#d8d8e0' },
    pose: 'spear',
    intro: [
      'Mira: "Halt, little challenger. The Pit does not open for boys who wander in by mistake."',
      'Ren: "I did not wander. I came to climb."',
      'Mira: "Then climb over me. Kneel first, if you would like a head start."',
    ],
    mid: 'Mira: "Hmph. You have better footing than I gave you credit for. Do not let it go to your head."',
    desperate: 'Mira: "No — the Gate does not fall to a boy with muddy boots!"',
    breakLine: 'Mira: "My spear... my knees — the Gatekeeper kneels?!"',
    taunt: 'Mira: "Kneel first, if you would like a head start."',
    win: 'Mira: "Take the rung. The Duchess will not be as polite as I was."',
    lose: 'Mira: "Down you go. The floor suits you — stay there and think about your manners."',
    submit: 'You kneel, bow your head, and polish Mira\'s boot with your sleeve while the crowd cheers her name.',
  },
  {
    id: 'selene',
    name: 'Selene',
    title: 'Duchess of the Crop',
    epithet: 'Second Rung',
    hp: 100,
    strike: 12,
    special: 22,
    counter: 5,
    specialName: 'Curtsey of Thorns',
    specialDesc: 'The riding crop snaps — a lesson in posture.',
    ai: { strike: 0.4, special: 0.2, guard: 0.2, provoke: 0.2 },
    colors: { skin: '#f6d3b8', hair: '#5b2d8e', dress: '#3d1a5e', accent: '#c9a227', trim: '#1c0b2e', prop: '#7a4a21' },
    pose: 'crop',
    intro: [
      'Selene: "Oh, how charming. A challenger with mud on his boots and hope in his eyes."',
      'Selene: "I shall teach you the first rule of this arena: stand straight, eyes down, and listen."',
      'Ren: "I listen better with a sword in my hand."',
      'Selene: "Then we shall see how well you listen on your knees."',
    ],
    mid: 'Selene: "You dare strike back? Delightful. Most boys simply apologise and stay down."',
    desperate: 'Selene: "My crop... trembling? How dare you make a duchess sweat."',
    breakLine: 'Selene: "A duchess, on her knees, in public... unspeakable!"',
    taunt: 'Selene: "Stand straight, eyes down — class is in session."',
    win: 'Selene: "Well struck. Take my ribbon as your prize — and do not lose it to the Blade Dancer."',
    lose: 'Selene: "There. Chin up, shoulders back. Even a loser can have good posture."',
    submit: 'You carry Selene\'s cloak to her seat, bow, and pour her tea while she inspects your manners.',
  },
  {
    id: 'kaede',
    name: 'Kaede',
    title: 'the Blade Dancer',
    epithet: 'Third Rung',
    hp: 112,
    strike: 14,
    special: 24,
    counter: 5,
    specialName: 'Thousand Petal Cut',
    specialDesc: 'A dance of steel; every petal is a slash.',
    ai: { strike: 0.5, special: 0.15, guard: 0.15, provoke: 0.2 },
    colors: { skin: '#f2c9a4', hair: '#1f6f6b', dress: '#0f4c5c', accent: '#e3646e', trim: '#0a2e33', prop: '#dfe6ea' },
    pose: 'katana',
    intro: [
      'Kaede: "The arena sings when steel is drawn. Do you hear it, challenger?"',
      'Ren: "I hear it. I intend to be the last one standing when it stops."',
      'Kaede: "Bold. The dance only ends when one of us bows. I never bow."',
    ],
    mid: 'Kaede: "Your footwork is honest. I will remember it — after I cut it from under you."',
    desperate: 'Kaede: "My steps falter...? Then I shall dance on the edge itself!"',
    breakLine: 'Kaede: "The dance... stops. My knees remember the floor."',
    taunt: 'Kaede: "The dance ends when one of us bows. I never bow."',
    win: 'Kaede: "A clean bout. You dance well, challenger. The Enchantress will not give you a fair tempo."',
    lose: 'Kaede: "The dance is over. Bow, challenger — even a defeated dancer bows."',
    submit: 'You bow low, sheathe your pride, and carry Kaede\'s sword-case to the rack as the crowd applauds her form.',
  },
  {
    id: 'ophelia',
    name: 'Ophelia',
    title: 'the Velvet Enchantress',
    epithet: 'Fourth Rung',
    hp: 122,
    strike: 14,
    special: 26,
    counter: 6,
    specialName: 'Velvet Binding',
    specialDesc: 'Silk ribbons of light coil around the challenger.',
    ai: { strike: 0.35, special: 0.3, guard: 0.2, provoke: 0.15 },
    colors: { skin: '#f6d3b8', hair: '#e8b4c8', dress: '#4a1445', accent: '#e364a8', trim: '#22061f', prop: '#c9a227' },
    pose: 'staff',
    intro: [
      'Ophelia: "Oh, a boy who climbed this far? The Mistress must find you... amusing."',
      'Ophelia: "Let me read your fortune, challenger. I see velvet, and you, wrapped in it."',
      'Ren: "Save the fortune. I came for the top of the ladder."',
      'Ophelia: "The top is a throne, dear. Thrones are not for boys who cannot sit still."',
    ],
    mid: 'Ophelia: "You broke my binding? How rude. And how interesting."',
    desperate: 'Ophelia: "The cards scream ruin — for me? Impossible. Draw again!"',
    breakLine: 'Ophelia: "The velvet slips — I kneel? The cards never said... they never said."',
    taunt: 'Ophelia: "I see velvet in your fortune, dear. And you, wrapped in it."',
    win: 'Ophelia: "The cards lied to me, just this once. Go on, challenger — the Valkyrie is waiting."',
    lose: 'Ophelia: "Shh. The ribbons are only for show. Kneel, and the show is over."',
    submit: 'Velvet ribbons drape over your shoulders like a servant\'s sash as you kneel and present Ophelia\'s fan.',
  },
  {
    id: 'valeria',
    name: 'Valeria',
    title: 'the Iron Valkyrie',
    epithet: 'Fifth Rung',
    hp: 142,
    strike: 16,
    special: 28,
    counter: 7,
    specialName: 'Judgement of the Throne',
    specialDesc: 'A greatsword falls like a verdict.',
    ai: { strike: 0.5, special: 0.2, guard: 0.2, provoke: 0.1 },
    colors: { skin: '#e8b98f', hair: '#d8d8e0', dress: '#5c6470', accent: '#c9a227', trim: '#1c1e24', prop: '#b8c0cc' },
    pose: 'greatsword',
    intro: [
      'Valeria: "Five rungs. Five women sent to the floor. You have my attention, challenger."',
      'Valeria: "I am the last wall before the Mistress. Walls do not move, boy. They break what hits them."',
      'Ren: "Then I will be the first thing to climb over you."',
      'Valeria: "Climb, then. The throne room is behind me — and I do not kneel."',
    ],
    mid: 'Valeria: "You cracked my guard. No one has done that in three seasons."',
    desperate: 'Valeria: "Cracked... not broken. A wall falls only when it chooses!"',
    breakLine: 'Valeria: "The wall... kneels. Mark the day, challenger. Mark it well."',
    taunt: 'Valeria: "Walls do not move, boy. They break what hits them."',
    win: 'Valeria: "Take the final rung. The Mistress has waited a long time for someone worth her time."',
    lose: 'Valeria: "The wall stands. Kneel, challenger — it is the only honest place left for you."',
    submit: 'You kneel before Valeria\'s greatsword, bow your head, and hold her helm while she takes her seat.',
  },
  {
    id: 'mistress',
    name: 'The Mistress',
    title: 'Demon Queen of the Hollow Arena',
    epithet: 'Final Rung',
    hp: 170,
    strike: 18,
    special: 32,
    counter: 8,
    specialName: 'Crown of the Hollow',
    specialDesc: 'The Queen rises from her throne. The arena holds its breath.',
    ai: { strike: 0.4, special: 0.3, guard: 0.15, provoke: 0.15 },
    colors: { skin: '#f6d3b8', hair: '#1a1a22', dress: '#12060f', accent: '#c9a227', trim: '#000000', prop: '#c9a227' },
    pose: 'throne',
    intro: [
      'The Mistress: "So. The little challenger reaches my throne at last."',
      'The Mistress: "You climbed my ladder, bowed to my champions, and still you stand. How... entertaining."',
      'Ren: "You run this arena from the shadows. Why hide behind a mistress\'s mask?"',
      'The Mistress: "Hide? Oh, little challenger. The mask IS the mercy. Now — kneel, or be crowned in defeat."',
      'The Mistress: "I am the Demon Queen of this hollow. And you, my dear, are the finest toy to walk in here in years."',
    ],
    mid: 'The Mistress: "You cut the Queen?! Oh, bravo. I have not bled in a century — I almost forgot the colour."',
    desperate: 'The Mistress: "A century unbowed... and a boy brings the Queen to one knee?"',
    breakLine: 'The Mistress: "The Queen... kneels? Oh, little challenger, you will pay for this view."',
    taunt: 'The Mistress: "Kneel, or be crowned in defeat."',
    win: 'The Mistress: "Take the crown, challenger. You have earned the only thing in this arena I could not give: my respect."',
    lose: 'The Mistress: "Kneel, my little champion. The throne was never the prize. You were."',
    submit: 'You kneel at the foot of the throne and present the Queen\'s crown on a velvet cushion. The arena roars.',
  },
];

/**
 * The Queen's Decrees: every third turn the Mistress imposes a rule on the next turn.
 * Rolled at the end of a turn, announced in the log, bannered while the player chooses.
 */
export const DECREES = [
  { id: 'noguard', name: "Queen's Decree — No Guard", text: 'Guard is forbidden this turn. Stand and take it.' },
  { id: 'doublesp', name: "Queen's Decree — Generosity", text: 'Double SP gain this turn. The Queen provides.' },
  { id: 'haste', name: "Queen's Decree — Haste", text: 'The timing bar hastens this turn. Keep up.' },
  { id: 'halfspecial', name: "Queen's Decree — Indulgence", text: 'Specials cost half SP this turn. Indulge.' },
  { id: 'firstcrit', name: "Queen's Decree — Favour", text: "The Queen's favour: your first strike this turn lands as a critical." },
];

/** Stagger needed to BREAK a duelist, and what a clean won exchange adds. */
export const STAGGER = { max: 100, win: 30, counter: 25, clash: 15, trade: 20, tradeSelf: 8, lose: 30, broken: 20, chip: 5, critBonus: 10, rose: 50 };

/** Crowd favour: what fills the meter, and the boons granted at full (alternating). */
export const CROWD = { max: 100, crit: 25, provoke: 20, break: 30, heal: 25 };

/** The player's one-use arena items, in menu order. One item per duel, three per run. */
export const ITEMS = [
  { id: 'drink', name: 'Cheer Drink', desc: 'Restore 30 HP', key: '1' },
  { id: 'smoke', name: 'Smoke Pellet', desc: 'Evade the next attack entirely', key: '2' },
  { id: 'rose', name: 'Golden Rose', desc: "Fill half the champion's Stagger", key: '3' },
];

/** The four commands, in the order they appear on the command bar. */
export const COMMANDS = [
  { id: 'strike', name: 'Strike', key: '1', hint: 'Beats Provoke' },
  { id: 'special', name: 'Special', key: '2', hint: 'Costs SP · beats Strike' },
  { id: 'guard', name: 'Guard', key: '3', hint: 'Beats Strike & Special' },
  { id: 'provoke', name: 'Provoke', key: '4', hint: 'Beats Guard & Special' },
];

/** Rock-paper-scissors table: outcome of the player's command against the enemy's. */
export const RPS = {
  strike: { strike: 'trade', special: 'lose', guard: 'blocked', provoke: 'win' },
  special: { strike: 'win', special: 'clash', guard: 'blocked', provoke: 'lose' },
  guard: { strike: 'counter', special: 'counter', guard: 'standoff', provoke: 'broken' },
  provoke: { strike: 'lose', special: 'win', guard: 'win', provoke: 'standoff' },
};

export const PALETTE = {
  backdrop: '#0d0710',
  arena: '#1c0f22',
  floor: '#2a1830',
  floorLine: '#3d2346',
  panel: '#241428',
  panelEdge: '#c9a227',
  text: '#f4ead8',
  muted: '#b39db8',
  gold: '#c9a227',
  crimson: '#e5534b',
  hpPlayer: '#4fc3f7',
  hpEnemy: '#e5534b',
  sp: '#b06fd8',
  timingGood: '#4fc3f7',
  timingPerfect: '#f2c94c',
  shadow: 'rgba(0,0,0,0.55)',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'demon-queen-arena.best';
/** Where the unlocked gallery is kept between visits (this browser only). */
export const GALLERY_KEY = 'demon-queen-arena.gallery';

export const HOWTO = [
  'Climb the ladder: six duels, six queens of the arena. The Mistress waits at the top.',
  'Each turn, pick a command: Strike, Special, Guard or Provoke. It is rock-paper-scissors:',
  'Strike beats Provoke · Provoke beats Guard & Special · Guard beats Strike & Special.',
  'Special costs 35 SP and hits hard — but a Provoke interrupts it.',
  'When you attack, a timing bar sweeps: press SPACE or click in the gold zone for a critical hit.',
  'Win a duel to climb. Lose, and you bow in a submission scene and spend one credit.',
  'Score comes from HP left, fast wins, timing accuracy and ladder height. 3 credits per run.',
];
