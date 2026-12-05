// Sons de aviso (Passo 3), gerados na hora com a Web Audio API: sem arquivos de áudio.
// Nunca quebra: se o navegador não tiver AudioContext (testes, jsdom) ou bloquear o som
// antes de um clique, a função só devolve false.
import type { AlertSound } from '../api/types';

type Tone = { at: number; dur: number; freq: number; to?: number; type?: OscillatorType; gain?: number };

/** Notas de cada som: início e duração em segundos, frequência em Hz (com deslize opcional). */
const patterns: Record<Exclude<AlertSound, 'none'>, Tone[]> = {
  // Sirene curta: sobe e desce duas vezes.
  siren: [
    { at: 0, dur: 0.32, freq: 660, to: 990, type: 'sawtooth', gain: 0.5 },
    { at: 0.32, dur: 0.32, freq: 990, to: 660, type: 'sawtooth', gain: 0.5 },
    { at: 0.64, dur: 0.32, freq: 660, to: 990, type: 'sawtooth', gain: 0.5 },
    { at: 0.96, dur: 0.32, freq: 990, to: 660, type: 'sawtooth', gain: 0.5 }
  ],
  // Dois toques agudos.
  double: [
    { at: 0, dur: 0.14, freq: 1046, type: 'square', gain: 0.45 },
    { at: 0.22, dur: 0.14, freq: 1046, type: 'square', gain: 0.45 }
  ],
  // Três pulsos graves.
  pulse: [
    { at: 0, dur: 0.1, freq: 587, type: 'triangle' },
    { at: 0.18, dur: 0.1, freq: 587, type: 'triangle' },
    { at: 0.36, dur: 0.1, freq: 587, type: 'triangle' }
  ],
  // Sino: duas notas que se apagam devagar.
  chime: [
    { at: 0, dur: 1.1, freq: 1318, type: 'sine' },
    { at: 0.12, dur: 1.2, freq: 1760, type: 'sine', gain: 0.6 }
  ],
  // Toque suave: duas notas baixas.
  soft: [
    { at: 0, dur: 0.35, freq: 523, type: 'sine', gain: 0.55 },
    { at: 0.25, dur: 0.45, freq: 659, type: 'sine', gain: 0.55 }
  ]
};

/** Quanto tempo cada som leva (para a repetição não encavalar). */
const REPEAT_MS = 2600;

let ctx: AudioContext | null = null;
let repeatTimer: ReturnType<typeof setInterval> | null = null;

function context(): AudioContext | null {
  if (ctx) return ctx;
  try {
    const Ctor = (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
      ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    return ctx;
  } catch {
    return null;
  }
}

function playOnce(sound: AlertSound, volume: number): boolean {
  if (sound === 'none') return false;
  const ac = context();
  if (!ac) return false;
  try {
    if (ac.state === 'suspended') void ac.resume().catch(() => undefined);
    const level = Math.max(0, Math.min(100, volume)) / 100;
    if (level === 0) return false;
    const master = ac.createGain();
    master.gain.value = level * 0.35;
    master.connect(ac.destination);
    const start = ac.currentTime + 0.02;
    for (const tone of patterns[sound]) {
      const osc = ac.createOscillator(), gain = ac.createGain();
      const t0 = start + tone.at, t1 = t0 + tone.dur;
      osc.type = tone.type ?? 'sine';
      osc.frequency.setValueAtTime(tone.freq, t0);
      if (tone.to) osc.frequency.linearRampToValueAtTime(tone.to, t1);
      const peak = tone.gain ?? 0.8;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);
      osc.connect(gain).connect(master);
      osc.start(t0);
      osc.stop(t1 + 0.02);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Toca o som de aviso. volume de 0 a 100.
 * Com repeat, repete até stopAlertSound() (usado no "Repetir o som até eu abrir o alerta").
 * Devolve false quando não foi possível tocar (sem áudio, "Sem som" ou volume zero).
 */
export function playAlertSound(sound: AlertSound, volume: number, options: { repeat?: boolean } = {}): boolean {
  stopAlertSound();
  const ok = playOnce(sound, volume);
  if (ok && options.repeat) repeatTimer = setInterval(() => { playOnce(sound, volume); }, REPEAT_MS);
  return ok;
}

/** Para a repetição do som (a nota que está tocando termina sozinha em menos de 1,5 s). */
export function stopAlertSound() {
  if (repeatTimer) { clearInterval(repeatTimer); repeatTimer = null; }
}

/** Está repetindo agora? */
export const alertSoundRepeating = () => repeatTimer !== null;
