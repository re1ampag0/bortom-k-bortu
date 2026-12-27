// The sound of the site (window «Звук»): the entry the rest of the site imports. The engine is in src/ui/sound/:
// engine.ts (channels, voices, loading), player.ts (the browser), events.ts (which sounds an action brings),
// settings.ts (volumes, on/off), catalog.json (the list of sounds), gameSound.ts (the hook of the table).
export { armSound, playTurnSound, soundCue, soundScene, soundStats } from './sound/player';
export { useGameSound } from './sound/gameSound';
export { getSoundSettings, setSoundSettings, subscribeSoundSettings, DEFAULT_SOUND, type SoundSettings } from './sound/settings';
