// Device-level settings (graphics, audio, controls, accessibility). Per-profile game options
// (math grade, combat difficulty) live in the profile slice 'prefs', not here.
import { store } from './store.js';

export const SETTING_DEFAULTS = {
  // graphics
  quality: 'auto',            // 'auto' | 'low' | 'medium' | 'high' | 'ultra'
  resolutionScale: 1,         // 0.5 .. 1 multiplier on the preset's pixel ratio
  fov: 80,                    // degrees, 60 .. 100
  shadows: true, bloom: true, ao: true, filmGrain: true, motionBlur: false,
  // audio (0 .. 1)
  volMaster: 0.8, volMusic: 0.55, volSfx: 0.9, volVoice: 0.9, volAmbience: 0.8,
  subtitles: true, radioVoice: false, readMath: false,
  // controls
  sensitivity: 1, adsSensitivity: 0.7, invertY: false, toggleCrouch: false, toggleAds: false, toggleSprint: false,
  arrowLook: false, autoFire: false,
  // accessibility
  headBob: 1, screenShake: 1, reduceFlashes: false, colorblind: 'off', hudScale: 1, largeText: false,
  highContrast: false, aimAssist: 0.35, mathTimePressure: false, holdToInteract: false,
};

export function createSettings(bus) {
  const values = { ...SETTING_DEFAULTS, ...(store.get('settings', {}) || {}) };
  return {
    defaults: SETTING_DEFAULTS,
    get: (key) => values[key],
    all: () => ({ ...values }),
    set(key, value) {
      if (!(key in SETTING_DEFAULTS) || values[key] === value) return;
      values[key] = value; store.set('settings', values);
      bus.emit('settings:changed', { key, value });
    },
    reset() { for (const k of Object.keys(SETTING_DEFAULTS)) this.set(k, SETTING_DEFAULTS[k]); },
  };
}
