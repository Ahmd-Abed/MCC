"use client";

/**
 * Tiny WebAudio sound design for the analysis theater — no audio assets,
 * everything synthesised. Deliberately subtle; global mute persisted.
 */

let ctx: AudioContext | null = null;
let hum: { gain: GainNode; oscs: OscillatorNode[] } | null = null;
let lastTick = 0;

const canUse = () => typeof window !== "undefined" && "AudioContext" in window;

export function isMuted(): boolean {
  if (typeof localStorage === "undefined") return false;
  return localStorage.getItem("mcc-sound") === "off";
}

export function setMuted(m: boolean) {
  try {
    localStorage.setItem("mcc-sound", m ? "off" : "on");
  } catch {}
  if (m) stopHum();
}

function ensure(): AudioContext | null {
  if (!canUse()) return null;
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

/** low ambient processing hum while the AI works */
export function startHum() {
  if (isMuted() || hum) return;
  const ac = ensure();
  if (!ac) return;
  try {
    const gain = ac.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(0.014, ac.currentTime + 1.2);
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 240;
    const oscs = [118, 121.5].map((f) => {
      const o = ac.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      o.connect(filter);
      o.start();
      return o;
    });
    filter.connect(gain);
    gain.connect(ac.destination);
    hum = { gain, oscs };
  } catch {}
}

export function stopHum() {
  if (!hum || !ctx) return;
  try {
    const h = hum;
    hum = null;
    h.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5);
    setTimeout(() => h.oscs.forEach((o) => o.stop()), 700);
  } catch {
    hum = null;
  }
}

/** short detection blip (throttled) */
export function tick() {
  if (isMuted()) return;
  const now = Date.now();
  if (now - lastTick < 240) return;
  lastTick = now;
  const ac = ensure();
  if (!ac) return;
  try {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(920, ac.currentTime);
    o.frequency.exponentialRampToValueAtTime(1480, ac.currentTime + 0.05);
    g.gain.setValueAtTime(0.03, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.09);
    o.connect(g);
    g.connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + 0.1);
  } catch {}
}

/** verdict seal thunk */
export function stamp() {
  if (isMuted()) return;
  const ac = ensure();
  if (!ac) return;
  try {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(190, ac.currentTime);
    o.frequency.exponentialRampToValueAtTime(52, ac.currentTime + 0.16);
    g.gain.setValueAtTime(0.22, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.4);
    o.connect(g);
    g.connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + 0.45);
  } catch {}
}
