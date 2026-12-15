// Lightweight retro Web Audio synth SFX (zero external audio files needed)
let ctx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined" || muted) return null;
  if (!ctx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtx) ctx = new AudioCtx();
  }
  if (ctx && ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function setSfxMuted(v: boolean) {
  muted = v;
}

export function isSfxMuted(): boolean {
  return muted;
}

function beep(
  freq: number,
  duration: number,
  type: OscillatorType = "square",
  gainLevel = 0.05,
  delay = 0
) {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(gainLevel, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export const sfx = {
  plant() {
    beep(330, 0.08, "triangle", 0.07, 0);
    beep(440, 0.09, "triangle", 0.07, 0.06);
  },
  splice() {
    beep(392, 0.08, "square", 0.04, 0);
    beep(523, 0.08, "square", 0.04, 0.06);
    beep(659, 0.14, "triangle", 0.06, 0.12);
  },
  harvest() {
    beep(523, 0.07, "triangle", 0.07, 0);
    beep(659, 0.07, "triangle", 0.07, 0.05);
    beep(784, 0.12, "triangle", 0.07, 0.1);
  },
  rareDiscovery() {
    beep(523, 0.09, "square", 0.045, 0);
    beep(659, 0.09, "square", 0.045, 0.08);
    beep(784, 0.09, "square", 0.045, 0.16);
    beep(1046, 0.25, "triangle", 0.08, 0.24);
  },
  coin() {
    beep(988, 0.06, "square", 0.04, 0);
    beep(1319, 0.12, "square", 0.04, 0.05);
  },
  wither() {
    beep(260, 0.12, "sawtooth", 0.04, 0);
    beep(196, 0.18, "sawtooth", 0.04, 0.1);
  },
};
