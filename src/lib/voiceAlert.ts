export type GeofenceVoiceZone = 'inside' | 'outside';

export const GEOFENCE_VOICE_PHRASES: Record<GeofenceVoiceZone, string> = {
  inside: 'Now you are in the 100 feet school radius',
  outside: 'Now you are out from 100 feet school radius'
};

const VOICE_PREF_STORAGE_KEY = 'gbels_geofence_voice_enabled_v1';
export const VOICE_PREF_CHANGED_EVENT = 'gbels-voice-pref-changed';

let sharedAudioCtx: AudioContext | null = null;
let cachedBestVoice: SpeechSynthesisVoice | null = null;
let audioUnlocked = false;
let gestureListenerAttached = false;
let pendingZoneAnnouncement: GeofenceVoiceZone | null = null;

export function isGeofenceVoiceEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(VOICE_PREF_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setGeofenceVoiceEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_PREF_STORAGE_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent(VOICE_PREF_CHANGED_EVENT, { detail: { enabled } }));
  } catch {
    // Ignore storage error
  }
  if (!enabled && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
    pendingZoneAnnouncement = null;
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playRadiusAlertChime(zone: GeofenceVoiceZone): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes = zone === 'inside' ? [587.33, 880] : [783.99, 523.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);

      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.14);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.15);
    });
  } catch {
    // Ignore audio context restriction
  }
}

function pickClearEnglishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return cachedBestVoice;

    const preferred =
      voices.find(v => v.lang === 'en-US' && /natural|google|samantha|aria|jenny|zira/i.test(v.name)) ||
      voices.find(v => v.lang === 'en-GB' && /natural|google|daniel|libby|sonia/i.test(v.name)) ||
      voices.find(v => /^en-(US|GB|IN|PK|AU)/i.test(v.lang)) ||
      voices.find(v => /^en/i.test(v.lang)) ||
      voices[0] ||
      null;

    cachedBestVoice = preferred;
    return preferred;
  } catch {
    return null;
  }
}

export function initGeofenceVoiceEngine(): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleVoicesChanged = () => {
    pickClearEnglishVoice();
  };

  if ('speechSynthesis' in window) {
    pickClearEnglishVoice();
    if (typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged);
    }
  }

  const unlockOnGesture = () => {
    audioUnlocked = true;
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if ('speechSynthesis' in window) {
      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {
        // Ignore
      }
    }

    if (pendingZoneAnnouncement && isGeofenceVoiceEnabled()) {
      const queued = pendingZoneAnnouncement;
      pendingZoneAnnouncement = null;
      speakGeofenceZoneAlert(queued, { fromUserGesture: true });
    }
  };

  if (!gestureListenerAttached) {
    gestureListenerAttached = true;
    window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    window.addEventListener('touchstart', unlockOnGesture, { passive: true });
    window.addEventListener('keydown', unlockOnGesture, { passive: true });
  }

  return () => {
    if ('speechSynthesis' in window && typeof window.speechSynthesis.removeEventListener === 'function') {
      window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
    }
    window.removeEventListener('pointerdown', unlockOnGesture);
    window.removeEventListener('touchstart', unlockOnGesture);
    window.removeEventListener('keydown', unlockOnGesture);
    gestureListenerAttached = false;
  };
}

export function speakGeofenceZoneAlert(
  zone: GeofenceVoiceZone,
  options?: { force?: boolean; fromUserGesture?: boolean }
): boolean {
  if (typeof window === 'undefined') return false;
  if (!options?.force && !isGeofenceVoiceEnabled()) return false;

  if (options?.fromUserGesture) {
    audioUnlocked = true;
  }

  const phrase = GEOFENCE_VOICE_PHRASES[zone];
  playRadiusAlertChime(zone);

  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    return false;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    if (synth.paused) {
      synth.resume();
    }

    const utterance = new SpeechSynthesisUtterance(phrase);
    const voice = pickClearEnglishVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = 'en-US';
    }
    utterance.volume = 1.0;
    utterance.rate = 0.98;
    utterance.pitch = 1.02;

    let started = false;
    utterance.onstart = () => {
      started = true;
      pendingZoneAnnouncement = null;
    };
    utterance.onerror = () => {
      if (!audioUnlocked && !options?.fromUserGesture) {
        pendingZoneAnnouncement = zone;
      }
    };

    synth.speak(utterance);

    // If browser autoplay gate blocked speechSynthesis before first user tap, replay automatically on next tap
    window.setTimeout(() => {
      if (!started && !synth.speaking && !audioUnlocked && !options?.fromUserGesture) {
        pendingZoneAnnouncement = zone;
      }
    }, 350);

    return true;
  } catch {
    pendingZoneAnnouncement = zone;
    return false;
  }
}
