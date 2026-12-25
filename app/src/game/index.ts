/* Public barrel for src/game. */
export { GameController } from './controller/GameController';
export { AudioManager } from './audio/audio';
export { PowerManager } from './power/power';
export { InputManager } from './input/input';
export { WorldScene } from './world/WorldScene';
export { OverlayScene } from './world/OverlayScene';
export { buildWorldMap, isSolid, isWater, nearestWalkable, findPath, roomAt, TS } from './world/map';
export { WORK_OFF, computeNpcTarget } from './world/npcSystem';
