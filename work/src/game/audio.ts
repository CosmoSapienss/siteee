let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function unlockAudio(): void {
  context();
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number): void {
  const audio = context();
  if (!audio) return;
  const osc = audio.createOscillator();
  const amp = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audio.currentTime);
  amp.gain.setValueAtTime(gain, audio.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
  osc.connect(amp);
  amp.connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + dur);
}

export function flipSound(): void {
  tone(620, 0.09, "square", 0.04);
}

export function pickSound(): void {
  tone(220, 0.12, "triangle", 0.06);
  tone(440, 0.16, "sine", 0.04);
}

export function hitSound(): void {
  tone(90, 0.18, "sawtooth", 0.05);
  tone(180, 0.1, "square", 0.03);
}
