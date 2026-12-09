import * as nature from './nature.js';
import * as abstract from './abstract.js';

export const SCENES = [
  nature.sakura, nature.forest, nature.sunset, nature.clouds, nature.terraces, nature.lotus,
  nature.ocean, nature.aurora, nature.galaxy, nature.fireflies, nature.rain,
  abstract.candy, abstract.neon, abstract.paper, abstract.midnight,
];
export const sceneById = (id) => SCENES.find((s) => s.id === id) || SCENES[0];

/** "Auto" = the background follows the time of day. */
export function autoScene(d = new Date()) {
  const hr = d.getHours();
  if (hr >= 5 && hr < 8) return 'forest';
  if (hr >= 8 && hr < 11) return 'sakura';
  if (hr >= 11 && hr < 16) return 'clouds';
  if (hr >= 16 && hr < 19) return 'sunset';
  if (hr >= 19 && hr < 22) return 'fireflies';
  return 'galaxy';
}
