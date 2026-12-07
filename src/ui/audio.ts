type SfxName = 'click' | 'select' | 'move' | 'recruit' | 'build' | 'battle' | 'victory' | 'defeat' | 'capture' | 'event' | 'turn' | 'error';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const KEY = 'reinos-en-guerra:sound';

function enabled(): boolean {
  return localStorage.getItem(KEY) !== 'off';
}

export function soundEnabled(): boolean {
  return enabled();
}

export function toggleSound(): boolean {
  const next = !enabled();
  localStorage.setItem(KEY, next ? 'on' : 'off');
  return next;
}

function ensure(): AudioContext | null {
  if (!enabled()) return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.18;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain = 0.5, slideTo?: number): void {
  const c = ensure();
  if (!c || !master) return;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, c.currentTime + start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), c.currentTime + start + dur);
  g.gain.setValueAtTime(0.0001, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(c.currentTime + start);
  osc.stop(c.currentTime + start + dur + 0.02);
}

function noise(duration: number, gain = 0.25): void {
  const c = ensure();
  if (!c || !master) return;
  const buffer = c.createBuffer(1, Math.floor(c.sampleRate * duration), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start();
}

export function sfx(name: SfxName): void {
  switch (name) {
    case 'click':
      tone(420, 0, 0.06, 'triangle', 0.25);
      break;
    case 'select':
      tone(520, 0, 0.07, 'triangle', 0.3);
      tone(780, 0.045, 0.08, 'triangle', 0.2);
      break;
    case 'move':
      tone(200, 0, 0.12, 'sine', 0.35, 260);
      break;
    case 'recruit':
      tone(330, 0, 0.1, 'square', 0.15);
      tone(440, 0.08, 0.12, 'square', 0.15);
      break;
    case 'build':
      noise(0.12, 0.2);
      tone(160, 0.04, 0.16, 'sine', 0.3);
      break;
    case 'battle':
      noise(0.35, 0.5);
      tone(110, 0, 0.3, 'sawtooth', 0.2, 70);
      break;
    case 'victory':
      tone(392, 0, 0.16, 'triangle', 0.35);
      tone(523, 0.16, 0.16, 'triangle', 0.35);
      tone(659, 0.32, 0.26, 'triangle', 0.4);
      break;
    case 'defeat':
      tone(280, 0, 0.2, 'sine', 0.35, 180);
      tone(180, 0.2, 0.35, 'sine', 0.3, 90);
      break;
    case 'capture':
      tone(523, 0, 0.12, 'triangle', 0.3);
      tone(659, 0.1, 0.12, 'triangle', 0.3);
      tone(880, 0.2, 0.22, 'triangle', 0.3);
      break;
    case 'event':
      tone(300, 0, 0.1, 'triangle', 0.25);
      tone(400, 0.1, 0.1, 'triangle', 0.25);
      tone(600, 0.2, 0.18, 'triangle', 0.25);
      break;
    case 'turn':
      tone(240, 0, 0.12, 'sine', 0.3);
      tone(320, 0.1, 0.16, 'sine', 0.25);
      break;
    case 'error':
      tone(150, 0, 0.12, 'sawtooth', 0.2);
      break;
  }
}
