// Every tuning number, colour and line of dialogue in one place. The playfield is a fixed
// 960x540 logical area; the renderer scales it to the window, so no rule below depends on the
// screen size. All characters are adults. Every line is written to be safe on a public
// screenshot: dominance here is posture, dialogue, hierarchy and ritual, never explicitness.

export const FIELD = { width: 960, height: 540 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Credits (lives) for a whole run. */
export const CREDITS = 3;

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
  'The prize is a single Wish, granted to anyone who clears the ladder. Every champion fights under a contract tied to her own wish.',
  'Tonight a golden invitation was delivered to the wrong address — and Ren, a cute young man with ribboned hair and a frilly arena outfit, slipped in with it.',
  'The Mistress found him. She laughed. And, amused, she let him fight.',
  'Ren: "One Wish. Eight duels. I did not sneak in here to lose."',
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
    pose: 'rapier',
    intro: [
      'Selene: "Oh, how charming. A challenger with mud on his boots and hope in his eyes."',
      'Selene: "And such lovely hair. Tell me, little one — do you braid it yourself, or does it simply obey you?"',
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
    pose: 'whip',
    intro: [
      'Vespera: "Sss. A little challenger, all ribbons and nerve. Come closer, sweet thing — I do not bite."',
      'Ren: "Your contract — what did you wish for?"',
      'Vespera: "Legs, once. Now I wish for a challenger who does not flinch. You flinch, but you stay. Interesting."',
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
    pose: 'greatsword',
    intro: [
      'Valeria: "Seven rungs. Seven women sent to the floor. You have my attention, challenger."',
      'Valeria: "I am the last wall before the Mistress. Walls do not move, boy. They break what hits them."',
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
    queenColors: { skin: '#f2c9a4', hair: '#3d0a14', dress: '#3d0a14', accent: '#e5534b', trim: '#12060f', prop: '#e5534b' },
    pose: 'sceptre',
    intro: [
      'The Mistress: "So. The little challenger reaches my throne at last."',
      'The Mistress: "You climbed my ladder, bowed to my champions, and still you stand. How... entertaining."',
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
  'Climb the ladder: eight duels, eight queens of the arena. The Mistress waits at the top.',
  'Each turn, pick a command: Strike, Special, Guard or Provoke. It is rock-paper-scissors:',
  'Strike beats Provoke · Provoke beats Guard & Special · Guard beats Strike & Special.',
  'Special costs 35 SP and hits hard — but a Provoke interrupts it.',
  'When you attack, a timing bar sweeps: press SPACE or click in the gold zone for a critical hit.',
  'Every champion has a weapon trait (see the VS splash) and one hidden-weapon trick, fired once per duel.',
  'When she fires her Special or her trick, a gold Counter QTE opens: time it right to halve the blow and gain SP.',
  'Winning exchanges fill Stagger — fill it and she BREAKS, kneeling a turn and taking +50% damage. Yours fills too.',
  'Every 3rd turn the Queen issues a Decree for the next turn. The crowd cheers crits and BREAKs — fill Crowd Favor for a boon.',
  'Press 5 for Items: arena items (one per duel, three per run) and your hidden-weapon pouch (3 charges per run).',
  'Win a duel to climb. Lose, and you bow in a submission scene and spend one credit.',
  'Score comes from HP left, fast wins, timing accuracy and ladder height. 3 credits per run.',
];
