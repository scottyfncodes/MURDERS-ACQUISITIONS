// MURDERS & ACQUISITIONS, the RTS: every tunable number and every line of company voice.
// Distances are in tiles, times in seconds, blood in BU (Blood Units, the company's proprietary metric).

export const PALETTE = {
  background: '#141b33', surface: '#222b52', primary: '#ffc65c', accent: '#ee4455', text: '#eef0fa',
  floor: '#37427a', floorDark: '#2c3560', under: '#0b0f22', wood: '#8a543b', mattress: '#cfd4ea', pillow: '#eef0fa', blanket: '#4466b4',
  skin: '#e6a98e', hair: '#3b2a2c', metal: '#5d6b9c', metalDark: '#1c2242', glow: '#ffc65c', blood: '#ee4455',
  hat: '#ffd23f', pipe: '#cf6f45', water: '#57bcd0', moon: '#b9c8ff', egg: '#f6f0df', bug: '#262c52', shirt: '#f4f1ea',
};

export const ECON = {
  startBlood: 250, startShares: 0, startInterns: 5,
  headcountMax: 100,
  carry: 10, biteSeconds: 2.3,
  // everyone's paperwork trickles a little equity, so nobody is ever locked out of the good staff
  baseShares: 0.12, assetShares: 0.36,
  captureSeconds: 7, captureRadius: 3.6,
  // Acquisition: hold this share of the room's assets for this long
  takeoverShare: 0.75, takeoverSeconds: 100,
  // valuation: what a share is worth in BU on the public market
  shareValue: 3,
  cancelRefund: 1, demolishRefund: 0.5,
  repairPerSecond: 14, repairCost: 0.25,
  // the night: 11:42 PM to 6:30 AM. At the alarm the bigger company wins
  nightSeconds: 1500,
};

// the sleeping human defends himself. Every bite makes that spot itch; at 100 the hand comes for whoever is there
export const ITCH = { perBite: 1.4, decay: 0.85, after: 12, telegraph: 2.5, radius: 3.1, damage: 150, buildingDamage: 180, blocked: 3.2 };

export const CLASS = { light: 'Light', heavy: 'Heavy', ranged: 'Ranged', support: 'Support', building: 'Building', beast: 'Beast' };

// role: what the AI and the counters read. bonus: damage multiplier against a class
export const UNITS = {
  intern: {
    name: 'Intern', plural: 'Interns', cls: 'light', cost: 50, shares: 0, hc: 1, time: 11, hp: 48, armor: 0, dmg: 4, cd: 1.2, range: 0.7, speed: 4.0, sight: 7, r: 0.42,
    worker: true, at: 'hq', role: 'Worker', blurb: 'Drinks, hauls, builds and repairs. Unpaid, but exposed to leadership.',
  },
  rep: {
    name: 'Sales Rep', plural: 'Sales Reps', cls: 'light', cost: 60, shares: 0, hc: 1, time: 12, hp: 92, armor: 0, dmg: 10, cd: 0.75, range: 0.75, speed: 5.1, sight: 8, r: 0.45,
    bonus: { ranged: 1.6, support: 1.4 }, at: 'bullpen', role: 'Fast melee', strong: 'Litigators', weak: 'Middle Managers', blurb: 'Always be closing. The distance, mostly.',
  },
  litigator: {
    name: 'Litigator', plural: 'Litigators', cls: 'ranged', cost: 80, shares: 0, hc: 1, time: 15, hp: 72, armor: 0, dmg: 11, cd: 1.0, range: 6.6, speed: 4.1, sight: 9, r: 0.45, shot: 'paper', shotSpeed: 17,
    bonus: { heavy: 2.5, beast: 1.4 }, at: 'bullpen', role: 'Ranged', strong: 'Middle Managers', weak: 'Sales Reps', blurb: 'Serves papers from a safe distance. Bills for the flight over.',
  },
  manager: {
    name: 'Middle Manager', plural: 'Middle Managers', cls: 'heavy', cost: 150, shares: 15, hc: 3, time: 22, hp: 330, armor: 2, dmg: 18, cd: 1.4, range: 0.95, speed: 3.1, sight: 8, r: 0.72, splash: 1.7,
    bonus: { light: 1.6 }, at: 'corner', role: 'Armoured, hits an area', strong: 'Sales Reps', weak: 'Litigators', blurb: 'Absorbs everything and passes it down. Hits whole teams at once.',
  },
  hr: {
    name: 'HR Partner', plural: 'HR Partners', cls: 'support', cost: 100, shares: 20, hc: 2, time: 20, hp: 85, armor: 0, dmg: 0, cd: 0.5, range: 5.5, speed: 4.1, sight: 9, r: 0.45, heal: 13,
    at: 'corner', role: 'Heals staff', strong: 'Long fights', weak: 'Everyone', blurb: 'Heals the wounded. Documents everything. Cannot attack, only invite you to a chat.',
  },
  headhunter: {
    name: 'Headhunter', plural: 'Headhunters', cls: 'ranged', cost: 130, shares: 40, hc: 2, time: 26, hp: 95, armor: 0, dmg: 17, cd: 1.5, range: 6.8, speed: 4.4, sight: 10, r: 0.48, shot: 'card', shotSpeed: 20,
    bonus: { support: 1.5, heavy: 1.2 }, at: 'corner', tier: 3, abilities: ['poach'], role: 'Poaches enemy staff', strong: 'Expensive units', weak: 'Sales Reps', blurb: 'Makes wounded enemies a better offer. They start immediately.',
  },
  liquidator: {
    name: 'Liquidator', plural: 'Liquidators', cls: 'heavy', cost: 190, shares: 45, hc: 3, time: 30, hp: 150, armor: 0, dmg: 34, cd: 3.4, range: 10.5, minRange: 2.5, speed: 2.9, sight: 9, r: 0.68, splash: 1.9, shot: 'blob', shotSpeed: 10, lob: true,
    bonus: { building: 3.1 }, at: 'corner', tier: 3, role: 'Siege', strong: 'Buildings, crowds', weak: 'Anything up close', blurb: 'Turns buildings into assets, and assets into liquid.',
  },
  ceo: {
    name: 'CEO', plural: 'CEOs', cls: 'heavy', cost: 150, shares: 0, hc: 0, time: 30, hp: 420, armor: 1, dmg: 17, cd: 0.9, range: 1.0, speed: 4.6, sight: 10, r: 0.62, regen: 2,
    hero: true, at: 'hq', abilities: ['townhall', 'layoffs'], role: 'Leader', strong: 'Leading from the front', weak: 'Being outnumbered', blurb: 'Founder. Leads by example, mostly by biting people.',
  },
  spider: {
    name: 'House Spider', plural: 'House Spiders', cls: 'beast', cost: 0, shares: 0, hc: 0, time: 0, hp: 520, armor: 1, dmg: 22, cd: 1.2, range: 1.2, speed: 3.6, sight: 7, r: 1.1, regen: 6,
    creep: true, bounty: 120, bountyShares: 15, leash: 9, role: 'Independent contractor', blurb: 'Was here first. Pays out 120 BU and 15 shares when dissolved.',
  },
};
export const UNIT_ORDER = ['ceo', 'manager', 'liquidator', 'headhunter', 'litigator', 'rep', 'hr', 'intern'];

export const BUILDINGS = {
  hq: { name: 'Headquarters', cost: 400, shares: 0, time: 70, hp: 4200, armor: 3, size: 4, sight: 11, headcount: 10, dropoff: true, trains: ['intern', 'ceo'], techs: ['tier2', 'tier3'], attack: { dmg: 18, cd: 0.8, range: 7.5, shot: 'paper', shotSpeed: 22, bonus: {} }, blurb: 'A bottle cap and a dream. Lose every place that hires and the company is dissolved.' },
  pool: { name: 'Breeding Pool', cost: 90, shares: 0, time: 18, hp: 850, armor: 1, size: 2, sight: 6, headcount: 8, blurb: 'Standing water. Houses 8 more headcount, technically.' },
  bank: { name: 'Blood Bank', cost: 110, shares: 0, time: 20, hp: 1200, armor: 2, size: 2, sight: 7, dropoff: true, blurb: 'Interns unload here. Build it close to a bite and every trip gets shorter.' },
  bullpen: { name: 'Bullpen', cost: 150, shares: 0, time: 30, hp: 2200, armor: 2, size: 3, sight: 7, trains: ['rep', 'litigator'], blurb: 'Open plan. Trains Sales Reps and Litigators.' },
  booth: { name: 'Security Booth', cost: 120, shares: 0, time: 22, hp: 1050, armor: 2, size: 2, sight: 10, needs: ['bullpen'], attack: { dmg: 18, cd: 0.95, range: 8.2, shot: 'paper', shotSpeed: 22, bonus: { light: 1.2 } }, blurb: 'Fires on anyone without a lanyard. Holds a line; does not win a war.' },
  lab: { name: 'R&D Lab', cost: 150, shares: 10, time: 30, hp: 1600, armor: 2, size: 3, sight: 7, needs: ['bullpen'], techs: ['probe1', 'probe2', 'probe3', 'chitin1', 'chitin2', 'chitin3', 'thinner', 'numbing', 'caffeine'], blurb: 'Permanent upgrades for every employee. Ethics board pending.' },
  corner: { name: 'Corner Office', cost: 220, shares: 20, time: 40, hp: 2500, armor: 2, size: 3, sight: 8, needs: ['bullpen'], tier: 2, trains: ['manager', 'hr', 'headhunter', 'liquidator'], blurb: 'Executive hires: Managers and HR. After the IPO, Headhunters and Liquidators.' },
};
export const BUILD_ORDER = ['pool', 'bank', 'bullpen', 'booth', 'lab', 'corner', 'hq'];

export const TECHS = {
  tier2: { name: 'Series B', cost: 220, shares: 20, time: 45, tier: 2, blurb: 'Raise a round. Unlocks the Corner Office and level 2 research.' },
  tier3: { name: 'Go Public (IPO)', cost: 380, shares: 80, time: 60, tier: 3, req: ['tier2'], needs: ['corner'], blurb: 'Unlocks Headhunters, Liquidators and level 3 research.' },
  probe1: { name: 'Sharper Proboscis I', cost: 100, shares: 15, time: 35, line: 'probe', dmg: 1.12, blurb: '+12% damage for everyone who bites.' },
  probe2: { name: 'Sharper Proboscis II', cost: 175, shares: 35, time: 45, line: 'probe', req: ['probe1'], minTier: 2, dmg: 1.12, blurb: '+12% more damage.' },
  probe3: { name: 'Sharper Proboscis III', cost: 250, shares: 60, time: 60, line: 'probe', req: ['probe2'], minTier: 3, dmg: 1.12, blurb: '+12% more damage. Legal is nervous.' },
  chitin1: { name: 'Business Casual Armour I', cost: 100, shares: 15, time: 35, line: 'chitin', hp: 1.1, armor: 0.5, blurb: '+10% health and a half point of armour.' },
  chitin2: { name: 'Business Casual Armour II', cost: 175, shares: 35, time: 45, line: 'chitin', req: ['chitin1'], minTier: 2, hp: 1.1, armor: 0.5, blurb: '+10% health and a half point of armour.' },
  chitin3: { name: 'Business Casual Armour III', cost: 250, shares: 60, time: 60, line: 'chitin', req: ['chitin2'], minTier: 3, hp: 1.1, armor: 0.5, blurb: '+10% health and a half point of armour.' },
  thinner: { name: 'Blood Thinner', cost: 125, shares: 10, time: 35, carry: 1.25, blurb: 'Interns carry 25% more on every trip.' },
  numbing: { name: 'Numbing Agent', cost: 100, shares: 10, time: 30, itch: 0.6, blurb: 'Your bites itch 40% less, so the hand comes less often.' },
  caffeine: { name: 'Caffeine Programme', cost: 120, shares: 20, time: 35, speed: 1.12, blurb: 'Everyone moves 12% faster. Nobody sleeps.' },
};

export const ABILITIES = {
  townhall: { name: 'Town Hall', cd: 40, radius: 7, duration: 9, attack: 1.4, speed: 1.2, instant: true, blurb: 'Nearby staff attack 40% faster and move 20% faster for 9 seconds. Attendance is mandatory.' },
  layoffs: { name: 'Layoffs', cd: 55, radius: 3.4, range: 7, damage: 75, target: 'point', blurb: 'Lets go of everyone in the area: 75 damage to every enemy there.' },
  poach: { name: 'Poach', cd: 32, range: 7.5, below: 0.55, target: 'enemy', blurb: 'Hire an enemy unit below 55% health on the spot. CEOs and spiders do not take calls.' },
};

export const COMPANIES = {
  ma: { id: 'ma', name: 'Murders & Acquisitions', short: 'M&A', tick: 'M&A', color: '#ffc244', ceo: 'Rhonda', title: 'Founder & CEO' },
  aedes: { id: 'aedes', name: 'Aedes Equity', short: 'Aedes', tick: 'AEDE', color: '#46cdf5', ceo: 'Chad Aegypti', title: 'Managing Partner', style: 'rush', blurb: 'Private equity. Attacks early, asks nobody.',
    lines: { start: 'Nice little family business you’ve got. Be a shame if someone leveraged it.', attack: 'Quick sync at your place. Five minutes. Bring nothing.', hurt: 'That was a tax strategy.', lose: 'I’m stepping down to spend more time with my money.' } },
  anopheles: { id: 'anopheles', name: 'Anopheles Biotech', short: 'Anopheles', tick: 'ANO', color: '#d582ff', ceo: 'Dr. Ann O’Pheles', title: 'Chief Science Officer', style: 'tech', blurb: 'Out-researches everyone, then out-ranges them.',
    lines: { start: 'We’ve modelled this night eleven thousand times. You are a rounding error.', attack: 'Beginning human trials. And yours.', hurt: 'Noted. We will adjust for that in phase three.', lose: 'The results were not statistically significant.' } },
  culex: { id: 'culex', name: 'Culex & Sons', short: 'Culex', tick: 'CLX', color: '#5fe08a', ceo: 'Old Man Culex', title: 'Chairman since 1961', style: 'heavy', blurb: 'Old money. Slow to move, very hard to stop.',
    lines: { start: 'My grandfather drank this family’s grandfather. You are a guest here.', attack: 'Release the managers.', hurt: 'In my day we would have died quietly.', lose: 'The sons were a disappointment. I see that now.' } },
  gnats: { id: 'gnats', name: 'Gary’s Gnats LLC', short: 'Gnats', tick: 'GNAT', color: '#ff8f5a', ceo: 'Gary', title: 'Owner-operator', style: 'passive', blurb: 'A gnat with a business licence. Perfect first acquisition.',
    lines: { start: 'Hi neighbour! Big fan of what you’re doing over there.', attack: 'Sorry! Sorry. My guys got excited.', hurt: 'Oh. Oh no. Is this about the parking?', lose: 'Honestly? Relief.' } },
};

// truce: seconds before the first real attack. react: seconds to notice the hand; scatter: seconds before they can Scatter again
export const DIFFICULTY = {
  trainee: { name: 'Trainee', blurb: 'They read the handbook once.', think: 2.2, income: 0.7, workers: 9, waves: 1.8, react: 3.2, scatter: 0, aggression: 0.55, tech: false, truce: 330 },
  associate: { name: 'Associate', blurb: 'A fair fight.', think: 1.1, income: 0.92, workers: 18, waves: 1.15, react: 1.9, scatter: 0, aggression: 0.9, tech: true, truce: 250 },
  partner: { name: 'Partner', blurb: 'They have done this before.', think: 0.6, income: 1.05, workers: 26, waves: 0.95, react: 1.0, scatter: 45, aggression: 1.1, tech: true, truce: 200 },
  hostile: { name: 'Hostile', blurb: 'They cheat on their taxes and on you.', think: 0.35, income: 1.35, workers: 32, waves: 0.8, react: 0.6, scatter: 45, aggression: 1.3, tech: true, truce: 150 },
};

// the campaign: five deals, each unlocked by the last
export const DEALS = [
  { id: 'orientation', name: 'Orientation', map: 'couch', rivals: [['gnats', 'trainee']], tutorial: true, start: { blood: 200 }, line: 'Gary runs a small shop on the far side of the sofa. Learn the business, then buy his.', reward: 'Nothing. You are an unpaid founder.' },
  { id: 'hostile-bid', name: 'Hostile Bid', map: 'couch', rivals: [['aedes', 'trainee']], line: 'Chad attacks early and often. Get a Bullpen up, then hit back while he is reloading.' },
  { id: 'due-diligence', name: 'Due Diligence', map: 'starfish', rivals: [['anopheles', 'associate']], line: 'A bigger room and a patient scientist. The neck is the richest vein in the house. Take it first.' },
  { id: 'poison-pill', name: 'Poison Pill', map: 'starfish', rivals: [['culex', 'partner']], line: 'Culex will bury you in Middle Managers. Hire Litigators. Lots of Litigators.' },
  { id: 'antitrust', name: 'Antitrust', map: 'kingsize', rivals: [['aedes', 'associate'], ['anopheles', 'associate']], line: 'Two hosts. Three companies. They are not friends either.' },
];

export const TIPS = [
  'Sales Reps catch Litigators. Litigators dissolve Middle Managers. Middle Managers flatten Sales Reps.',
  'More than eight interns on one bite and he starts to itch. Somebody has to pay for that.',
  'The hand does not check lanyards. Fight near an itchy limb and let him do the layoffs.',
  'Shares come from assets: the phone, the mug, whatever is lying around. Hold three quarters of them and the company is yours.',
  'A Blood Bank beside the bite is worth three more interns.',
  'Spiders pay 120 BU and 15 shares to whoever dissolves them.',
];

// barks: what staff say when selected and ordered. Each line is also a recorded clip: assets/voice/<unit>-<kind><n>
export const BARKS = {
  intern: { select: ['Is this paid?', 'First day!', 'Ready to learn!'], order: ['On it!', 'Great exposure!', 'Yes, boss!'] },
  rep: { select: ['Always be closing.', 'Let’s circle up.', 'Talk to me.'], order: ['Cold calling!', 'Closing!', 'Going in hot!'] },
  litigator: { select: ['Per my last email.', 'I bill for this.', 'Counsel.'], order: ['You’ve been served.', 'Objection!', 'See you in court.'] },
  manager: { select: ['Let’s take this offline.', 'What’s the ask?', 'I have a hard stop at six.'], order: ['Circling back.', 'I’ll allow it.', 'Moving the needle.'] },
  hr: { select: ['How does that make you feel?', 'My door is always open.'], order: ['Let’s have a chat.', 'I’ll document that.'] },
  headhunter: { select: ['I have an opportunity.', 'Are you happy there?'], order: ['Better benefits.', 'Consider it hired.'] },
  liquidator: { select: ['Everything must go.', 'Nothing personal.'], order: ['Liquidating.', 'Closing down sale.'] },
  ceo: { select: ['We are a family.', 'Rhonda speaking.', 'Build. Grow. Bite.'], order: ['Leading from the front.', 'That’s the vision.', 'Let’s disrupt something.'] },
};
