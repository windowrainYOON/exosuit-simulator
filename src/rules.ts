/** What the level of difficulty changes for every mission (level.ts). penalty: s for a ring flown past; seen: s above the lid until he is found out; lock: s in the circle until a target is locked; near, stay: times the circle of a hidden signal and the s to stay in it.
 * salvo: missiles before they have to be made ready again (0: no end), refill: s for that; jam: from so many drones at a place one of them keeps the others from being locked further off than `JAM`.
 * lamp: s in a patrol's light until he is found out; dodge: how many of a group of three or more sidestep the first missile; wait: s after which the signal he put off has one drone more. */
export const RULE = { penalty: 3, seen: 1.8, lock: 1, near: 1, stay: 1, salvo: 4, refill: 6, jam: 3, lamp: 1, dodge: 1, wait: 45 };
/** m: nearer than this the jammer cannot hide them (the reach of the hand beam); a rocket needs no lock and reaches it from anywhere. */
export const JAM = 300;
