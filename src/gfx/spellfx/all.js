// Loads every themed spell-effects file into the registry. Order is priority: a skill's own handler is always asked
// first, then the looks by fx key, then the hook lists in this order (bespoke themes, the families, the element
// language last).
import { register } from './spellfx.js';
import { DEFS as storm } from './storm.js';
import { DEFS as fire } from './fire.js';
import { DEFS as beam } from './beam.js';
import { DEFS as arcane } from './arcane.js';
import { DEFS as foe } from './foe.js';
import { DEFS as missile } from './missile.js';
import { DEFS as melee } from './melee.js';
import { DEFS as aura } from './aura.js';
import { DEFS as ground } from './ground.js';
import { DEFS as elem } from './elem.js';
for (const D of [storm, fire, beam, arcane, foe, missile, melee, aura, ground, elem]) register(D);
