let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) return null;

  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx();
  }

  return sharedAudioContext;
}

/**
 * Unlocks/resumes Web Audio context on user gesture (required for iOS Safari & mobile browsers).
 */
export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {
      // Ignore autoplay errors silently
    });
  }
}

/**
 * Plays a gentle studio tick tone during countdown seconds.
 */
export function playCountdownBeep(isFinalSecond: boolean): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(isFinalSecond ? 987.77 : 740, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(isFinalSecond ? 0.14 : 0.08, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinalSecond ? 0.18 : 0.11));

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + (isFinalSecond ? 0.2 : 0.13));
}

/**
 * Synthesizes a clean, minimal, crisp camera shutter click using Web Audio API.
 */
export function playShutterSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;

  // Short high-passed crisp air click (no heavy low-frequency thud)
  const duration = 0.032;
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    const decay = Math.pow(1 - i / bufferSize, 3);
    data[i] = (Math.random() * 2 - 1) * decay;
  }

  const noiseSource = ctx.createBufferSource();
  noiseSource.buffer = noiseBuffer;

  const highPass = ctx.createBiquadFilter();
  highPass.type = "highpass";
  highPass.frequency.setValueAtTime(3200, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.24, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  noiseSource.connect(highPass);
  highPass.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noiseSource.start(now);

  // Subtle light sine tick transient to match the clean countdown tones
  const tickOsc = ctx.createOscillator();
  const tickGain = ctx.createGain();
  tickOsc.type = "sine";
  tickOsc.frequency.setValueAtTime(1800, now);
  tickOsc.frequency.exponentialRampToValueAtTime(900, now + 0.018);

  tickGain.gain.setValueAtTime(0.09, now);
  tickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);

  tickOsc.connect(tickGain);
  tickGain.connect(ctx.destination);
  tickOsc.start(now);
  tickOsc.stop(now + 0.022);
}
