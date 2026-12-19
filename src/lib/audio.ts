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
 * Synthesizes a crisp mechanical DSLR-like camera shutter sound using Web Audio API.
 */
export function playShutterSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;

  // Layer 1: Filtered noise burst (first curtain)
  const bufferSize = Math.floor(ctx.sampleRate * 0.08);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    const decay = Math.pow(1 - i / bufferSize, 2.2);
    data[i] = (Math.random() * 2 - 1) * decay;
  }

  const noiseSource = ctx.createBufferSource();
  noiseSource.buffer = noiseBuffer;

  const bandPass = ctx.createBiquadFilter();
  bandPass.type = "bandpass";
  bandPass.frequency.setValueAtTime(2400, now);
  bandPass.Q.setValueAtTime(1.1, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.55, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

  noiseSource.connect(bandPass);
  bandPass.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noiseSource.start(now);

  // Layer 2: Crisp mechanical snap transient
  const clickOsc = ctx.createOscillator();
  const clickGain = ctx.createGain();
  clickOsc.type = "triangle";
  clickOsc.frequency.setValueAtTime(260, now);
  clickOsc.frequency.exponentialRampToValueAtTime(75, now + 0.04);

  clickGain.gain.setValueAtTime(0.35, now);
  clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

  clickOsc.connect(clickGain);
  clickGain.connect(ctx.destination);
  clickOsc.start(now);
  clickOsc.stop(now + 0.05);

  // Layer 3: Subtle second curtain close click (~65ms later)
  const releaseTime = now + 0.065;
  const releaseOsc = ctx.createOscillator();
  const releaseGain = ctx.createGain();
  releaseOsc.type = "square";
  releaseOsc.frequency.setValueAtTime(1400, releaseTime);
  releaseOsc.frequency.exponentialRampToValueAtTime(320, releaseTime + 0.025);

  releaseGain.gain.setValueAtTime(0.0001, releaseTime);
  releaseGain.gain.exponentialRampToValueAtTime(0.11, releaseTime + 0.004);
  releaseGain.gain.exponentialRampToValueAtTime(0.001, releaseTime + 0.03);

  releaseOsc.connect(releaseGain);
  releaseGain.connect(ctx.destination);
  releaseOsc.start(releaseTime);
  releaseOsc.stop(releaseTime + 0.035);
}
