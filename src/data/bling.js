// Gems, enchantment scrolls and tempering: what they add (stats) and what they show (gfx/bling.js draws it).
// Every gem has a colour pair, a surface effect (`fx`, a kind of the sprite shader's bling branch) and a sparkle pattern
// of its own (`pat`) that plays on the spots of the gear it sits in. A scroll is a full aura: stronger than any gem.

/** Shader effects (renderer.js SPRITE_WGSL `bling`): the numbers are the shader's. */
export const FX = { glow: 0, flame: 1, frost: 2, bolt: 3, plasma: 4, void: 5, prism: 6, holy: 7, venom: 8, blood: 9, star: 10, rune: 11, sheen: 12, solar: 13 };

export const GEM_TIER = ['Chipped', 'Flawed', 'Polished', 'Flawless', 'Radiant'];
export const GEM_TOP = GEM_TIER.length - 1;
const gem = (name, c1, c2, stat, v, fx, pat, says) => ({ name, c1, c2, stat, v, fx, pat, says });
export const GEMS = {
  ruby: gem('Ruby', [1, 0.16, 0.12], [1, 0.62, 0.2], 'dmgPct', [2, 3, 5, 8, 12], 'flame', 'embers', 'embers climb off the gear'),
  sapphire: gem('Sapphire', [0.2, 0.5, 1], [0.75, 0.95, 1], 'int', [3, 6, 11, 18, 28], 'frost', 'snow', 'rime and falling snowflakes'),
  emerald: gem('Emerald', [0.1, 0.95, 0.35], [0.7, 1, 0.5], 'dex', [3, 6, 11, 18, 28], 'venom', 'helix', 'a double helix winds round it'),
  topaz: gem('Topaz', [1, 0.85, 0.2], [1, 1, 0.8], 'crit', [1, 2, 3, 4, 6], 'bolt', 'arcs', 'lightning leaps between the stones'),
  amethyst: gem('Amethyst', [0.68, 0.25, 1], [1, 0.6, 1], 'mana', [10, 22, 40, 70, 120], 'rune', 'orbit', 'runes light up, shards orbit'),
  diamond: gem('Diamond', [0.85, 0.95, 1], [1, 1, 1], 'str', [3, 6, 11, 18, 28], 'holy', 'burst', 'blinding star bursts'),
  opal: gem('Opal', [1, 0.6, 0.9], [0.5, 1, 1], 'xp', [1, 2, 3, 5, 8], 'prism', 'chase', 'a rainbow chases along its edge'),
  onyx: gem('Onyx', [0.35, 0.2, 0.6], [0.75, 0.4, 1], 'armor', [4, 9, 18, 34, 60], 'void', 'smoke', 'dark smoke bleeds off it'),
  bloodstone: gem('Bloodstone', [0.9, 0.04, 0.12], [1, 0.4, 0.4], 'leech', [1, 1, 2, 2, 3], 'blood', 'pulse', 'it beats like a heart'),
  moonstone: gem('Moonstone', [0.6, 0.72, 1], [0.95, 0.95, 1], 'regen', [1, 2, 4, 7, 12], 'star', 'constel', 'constellations join across it'),
  sunstone: gem('Sunstone', [1, 0.6, 0.1], [1, 0.95, 0.5], 'vit', [3, 6, 11, 18, 28], 'solar', 'flare', 'solar flares arc off it'),
  jade: gem('Jade', [0.2, 0.85, 0.65], [0.7, 1, 0.9], 'life', [15, 35, 70, 120, 200], 'plasma', 'bubbles', 'green plasma rolls through it'),
};
export const GEM_IDS = Object.keys(GEMS);
export const gemKey = (g, t) => g + ':' + t;
export const gemName = (g, t) => `${GEM_TIER[t]} ${GEMS[g].name}`;
export const gemValue = (t) => [40, 130, 420, 1400, 4800][t];

const scroll = (name, fx, c1, c2, stats, weight, says) => ({ name, fx, c1, c2, stats, weight, says });
export const SCROLLS = {
  storm: scroll('Scroll of the Storm', 'bolt', [0.35, 0.6, 1], [0.92, 0.97, 1], { crit: 3, dmgPct: 2 }, 4, 'Lightning crawls over it and leaps off its edges.'),
  plasma: scroll('Scroll of Plasma', 'plasma', [1, 0.1, 0.85], [0.1, 0.9, 1], { dmgPct: 6 }, 3, 'Two-coloured plasma rolls through it.'),
  inferno: scroll('Scroll of Cinders', 'flame', [1, 0.25, 0.04], [1, 0.85, 0.3], { dmgPct: 5 }, 4, 'It burns, and is not consumed.'),
  rime: scroll('Scroll of Hard Winter', 'frost', [0.35, 0.75, 1], [0.95, 1, 1], { armor: 12, int: 5 }, 4, 'Crystals of ice stand out from its edges.'),
  abyss: scroll('Scroll of the Hollow', 'void', [0.16, 0.02, 0.3], [0.7, 0.2, 1], { leech: 1, dmgPct: 3 }, 2, 'A hole in the light, with a violet rim.'),
  aurora: scroll('Scroll of the Aurora', 'prism', [1, 0.4, 0.7], [0.4, 1, 0.9], { xp: 4, gf: 8 }, 2, 'Every colour, one after another.'),
  dawn: scroll('Scroll of the Sacred Flame', 'holy', [1, 0.8, 0.35], [1, 1, 0.9], { life: 60, regen: 2 }, 4, 'Rays of white-gold light stream from it.'),
  blight: scroll('Scroll of Blight', 'venom', [0.45, 1, 0.1], [0.9, 1, 0.5], { dex: 6, crit: 1 }, 4, 'Luminous venom beads and drips.'),
  heart: scroll('Scroll of the Red Heart', 'blood', [0.95, 0.02, 0.1], [1, 0.45, 0.35], { leech: 2 }, 3, 'It beats. It drips.'),
  cosmos: scroll('Scroll of the Night Sky', 'star', [0.35, 0.3, 1], [1, 0.8, 1], { mana: 60, int: 4 }, 2, 'A window on a sky full of stars.'),
  sigil: scroll('Scroll of Sigils', 'rune', [0.1, 0.85, 1], [0.8, 1, 1], { mana: 40, armor: 8 }, 4, 'Light runs along hidden circuits.'),
  corona: scroll('Scroll of the Corona', 'solar', [1, 0.5, 0.05], [1, 1, 0.6], { str: 6, vit: 6 }, 2, 'A corona boils at its rim.'),
};
export const SCROLL_IDS = Object.keys(SCROLLS);
export const SCROLL_TOP = 3;                  // the same scroll read again deepens the enchantment, to III
export const ROMAN = ['', 'I', 'II', 'III'];

export const PLUS_TOP = 15, PLUS_METAL = 10;  // from +10 on each step also takes starmetal
export const PLUS_LOOK = [[3, 'a light runs over it'], [5, 'it glows'], [7, 'its edges shine'], [9, 'it throws sparks'], [11, 'star-motes circle it'], [13, 'it crackles with lightning'], [15, 'Ascended: wreathed in fire and light, over a sigil']];
export const plusLook = (p) => { let s = ''; for (const [n, t] of PLUS_LOOK) if (p >= n) s = t; return s; };

/** Whole-hero radiance, from everything worn: the score each rank starts at. */
export const RADIANCE = [0, 30, 90, 200, 380, 580];
export const RADIANCE_NAME = ['', 'Gleaming', 'Lustrous', 'Resplendent', 'Transcendent', 'Ascended'];
export const radianceOf = (score) => { let r = 0; for (let i = 1; i < RADIANCE.length; i++) if (score >= RADIANCE[i]) r = i; return r; };
export const blingScore = (it) => { if (!it) return 0; let s = (it.plus || 0) + Math.max(0, (it.rarity | 0) - 3) * 2 + (it.ench ? it.ench.lv * 4 : 0); for (const g of it.sock || []) if (g) s += (g.t + 1) * 1.5; return s; };
