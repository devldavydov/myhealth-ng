export type BasketballSound = "start" | "throw" | "made" | "rim" | "backboard" | "ground" | "record";

const STORAGE_KEY = "myhealth:basketball-sound";
let audioContext: AudioContext | null = null;

function audioContextConstructor() {
  if (typeof window === "undefined") return null;
  return window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ?? null;
}

function context() {
  const AudioContextConstructor = audioContextConstructor();
  if (!AudioContextConstructor) return null;
  audioContext ??= new AudioContextConstructor();
  if (audioContext.state === "suspended") void audioContext.resume();
  return audioContext;
}

function tone(ctx: AudioContext, start: number, duration: number, from: number, to: number, volume: number, type: OscillatorType = "square") {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
  gain.gain.setValueAtTime(.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + .008);
  gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + .01);
}

function noise(ctx: AudioContext, start: number, duration: number, volume: number) {
  const frameCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < frameCount; index += 1) data[index] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = buffer;
  filter.type = "lowpass";
  filter.frequency.value = 650;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(start);
  source.stop(start + duration);
}

export function basketballSoundEnabled() {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(STORAGE_KEY) !== "off";
}

export function setBasketballSoundEnabled(enabled: boolean) {
  if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
  if (enabled) void context()?.resume();
}

export function playBasketballSound(sound: BasketballSound) {
  if (!basketballSoundEnabled()) return;
  const ctx = context();
  if (!ctx) return;
  const now = ctx.currentTime + .005;

  if (sound === "start") {
    tone(ctx, now, .08, 420, 620, .045, "square");
    tone(ctx, now + .09, .12, 620, 880, .04, "square");
  } else if (sound === "throw") {
    tone(ctx, now, .16, 210, 78, .055, "sine");
    noise(ctx, now, .07, .018);
  } else if (sound === "made") {
    tone(ctx, now, .11, 520, 760, .045, "triangle");
    tone(ctx, now + .08, .18, 760, 1040, .04, "triangle");
    noise(ctx, now + .04, .16, .025);
  } else if (sound === "rim") {
    tone(ctx, now, .12, 360, 170, .065, "square");
    tone(ctx, now + .035, .09, 510, 240, .035, "square");
  } else if (sound === "backboard") {
    tone(ctx, now, .13, 135, 62, .08, "square");
    noise(ctx, now, .09, .045);
  } else if (sound === "ground") {
    tone(ctx, now, .11, 105, 48, .075, "sine");
    noise(ctx, now, .07, .035);
  } else {
    tone(ctx, now, .12, 440, 660, .045, "square");
    tone(ctx, now + .12, .12, 660, 880, .045, "square");
    tone(ctx, now + .24, .24, 880, 1320, .05, "triangle");
  }
}
