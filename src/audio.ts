// Dynamic Web Audio API sound generator for the 2D Top-Down Racing Game
// Bypasses the need for static asset loading and ensures instant, responsive, high-performance sound effects.

class RacingAudioEngine {
  private ctx: AudioContext | null = null;
  private isMuted = false;

  // Sound nodes
  private playerEngineOsc: OscillatorNode | null = null;
  private playerEngineGain: GainNode | null = null;
  private opponentEngineOsc: OscillatorNode | null = null;
  private opponentEngineGain: GainNode | null = null;

  // Drift scream
  private driftNoiseNode: AudioWorkletNode | ScriptProcessorNode | null = null;
  private driftGain: GainNode | null = null;

  // Music loop synthesizer state
  private musicInterval: any = null;
  private currentStep = 0;
  private notes: number[] = [110, 130, 146, 165, 196, 220, 261, 293]; // A minor pentatonic base

  constructor() {
    // Initialized on user interaction to satisfy browser security
  }

  public init() {
    if (this.ctx) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.setupPlayerEngine();
      this.setupOpponentEngine();
      this.setupDriftSynth();
      this.resume();
    } catch (e) {
      console.error("Failed to initialize Web Audio Context", e);
    }
  }

  public resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  public setMute(muted: boolean) {
    this.isMuted = muted;
    if (this.ctx) {
      if (this.isMuted) {
        // Simple direct gain silence
        this.playerEngineGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
        this.opponentEngineGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
        this.driftGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
        this.stopMusic();
      } else {
        // restored in update
      }
    }
  }

  private setupPlayerEngine() {
    if (!this.ctx) return;

    // Rich dual-oscillator sawtooth for aggressive racer sound
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 80;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 250;
    filter.Q.value = 4;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0; // Dynamic on speed

    osc1.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc1.start();

    this.playerEngineOsc = osc1;
    this.playerEngineGain = gain;
  }

  private setupOpponentEngine() {
    if (!this.ctx) return;

    // Slower, slightly different harmonic timbre (triangle wave with higher base pitch)
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 90;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 200;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();

    this.opponentEngineOsc = osc;
    this.opponentEngineGain = gain;
  }

  private setupDriftSynth() {
    if (!this.ctx) return;

    // White noise generator using a procedurally filled buffer
    const bufferSize = 2 * this.ctx.sampleRate;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const whiteNoise = this.ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;
    whiteNoise.loop = true;

    // Screaming filter setup
    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 1000;
    bandpass.Q.value = 6;

    const driftGain = this.ctx.createGain();
    driftGain.gain.value = 0.0; // triggered during sliding shifts

    whiteNoise.connect(bandpass);
    bandpass.connect(driftGain);
    driftGain.connect(this.ctx.destination);

    whiteNoise.start();
    this.driftGain = driftGain;
  }

  // Live real-time physical engine updates from telemetry speed
  public updatePlayerEngine(normalizedSpeed: number) {
    if (this.isMuted || !this.ctx || !this.playerEngineOsc || !this.playerEngineGain) return;

    // Pitch bends and increases as velocity builds up (from 60Hz to 320Hz)
    const targetFreq = 55 + normalizedSpeed * 280;
    this.playerEngineOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.05);

    // Dynamic scale loudness
    const targetVolume = 0.05 + normalizedSpeed * 0.16;
    this.playerEngineGain.gain.setTargetAtTime(targetVolume, this.ctx.currentTime, 0.08);
  }

  public updateOpponentEngine(normalizedSpeed: number) {
    if (this.isMuted || !this.ctx || !this.opponentEngineOsc || !this.opponentEngineGain) return;

    const targetFreq = 50 + normalizedSpeed * 240;
    this.opponentEngineOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.05);

    const targetVolume = 0.03 + normalizedSpeed * 0.08;
    this.opponentEngineGain.gain.setTargetAtTime(targetVolume, this.ctx.currentTime, 0.08);
  }

  // Tire skid screech volume
  public updateDriftVolume(isDrifting: boolean, currentSpeed: number) {
    if (this.isMuted || !this.ctx || !this.driftGain) return;

    const targetVolume = isDrifting && currentSpeed > 1 ? Math.min(0.25, currentSpeed * 0.08) : 0.0;
    this.driftGain.gain.setTargetAtTime(targetVolume, this.ctx.currentTime, 0.03);
  }

  // physical crunch with panning and lowpass impact rumble
  public playCollisionSound(relativeIntensity: number) {
    if (this.isMuted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const noise = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = Math.random() < 0.5 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.2);

    noise.type = 'lowpass';
    noise.frequency.value = 400;

    gain.gain.setValueAtTime(Math.min(0.35, relativeIntensity * 0.4), now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);

    osc.connect(noise);
    noise.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.3);
  }

  // Beeps for count downs!
  public playCountdownBeep(isGo = false) {
    if (this.isMuted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(isGo ? 1100 : 700, now);

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.6 : 0.2));

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + (isGo ? 0.7 : 0.25));
  }

  // Retro click sound for options and navigation buttons
  public playUiClick() {
    this.init(); // Auto-initialize context on safe user click!
    if (this.isMuted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(580, now);
    osc.frequency.exponentialRampToValueAtTime(850, now + 0.06);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.1);
  }

  // Boost triggers soaring sweep
  public playBoostSwoosh() {
    if (this.isMuted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(400, now);
    filter.frequency.exponentialRampToValueAtTime(3500, now + 0.8);
    filter.Q.value = 5;

    // Buffer noise
    const bufferSize = this.ctx.sampleRate;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
       output[i] = Math.random() * 2 - 1;
    }

    const source = this.ctx.createBufferSource();
    source.buffer = noiseBuffer;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    source.start(now);
    source.stop(now + 1.0);
  }

  // Crowds cheering at curve crossings or finish lines
  public playCrowdCheer(volume = 0.15) {
    if (this.isMuted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 850;
    filter.Q.value = 3;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 2.4);

    const bufferSize = 3 * this.ctx.sampleRate;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
       output[i] = Math.random() * 2 - 1;
    }

    const source = this.ctx.createBufferSource();
    source.buffer = noiseBuffer;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    source.start(now);
    source.stop(now + 2.5);
  }

  // Real procedural music synthesis loop!
  // Plays a beautiful minimalist looping techno synth arpeggio appropriate to the track
  public startMusic(trackId: string) {
    if (this.isMuted || !this.ctx) return;

    this.stopMusic();
    this.currentStep = 0;

    let baseTempo = 135; // bpm
    let baseScale = [110, 130, 146, 165, 196, 220, 261, 293]; // A minor pentatonic (City)
    let patchType: OscillatorType = 'triangle';

    if (trackId === 'desert_canyon') {
      baseTempo = 145; // faster, hot pacing
      baseScale = [110, 116.5, 146.8, 164.8, 174.6, 220, 233, 293.7]; // phrygian dominant canyon feel
      patchType = 'sawtooth';
    } else if (trackId === 'forest_drift') {
      baseTempo = 1255 / 10; // chill forest beat
      baseTempo = 125;
      baseScale = [130.8, 146.8, 164.8, 196, 220, 261.6, 293.7, 329.6]; // C major natural green feel
      patchType = 'sine';
    }

    const stepIntervalMs = (60 / baseTempo) * 1000 / 2; // eighth notes

    this.musicInterval = setInterval(() => {
      this.playSynthMusicStep(baseScale, patchType);
    }, stepIntervalMs);
  }

  public stopMusic() {
    if (this.musicInterval) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
  }

  private playSynthMusicStep(scale: number[], type: OscillatorType) {
    if (!this.ctx || this.isMuted) return;

    const now = this.ctx.currentTime;
    
    // Minimal sub bassline step
    if (this.currentStep % 4 === 0) {
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'sine';
      // Pick base scale notes transposed down 2 octaves
      const baseNote = scale[this.currentStep % 2] / 4;
      subOsc.frequency.setValueAtTime(baseNote, now);
      
      subGain.gain.setValueAtTime(0.12, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      subOsc.connect(subGain);
      subGain.connect(this.ctx.destination);
      subOsc.start(now);
      subOsc.stop(now + 0.4);
    }

    // Melodic arpeggio rhythmic patterns
    const stepPattern = [0, 1, 0, 1, 0, 1, 0, 1];
    // Simple pseudo-random note picker determined by current step inside scale
    const noteIndex = (this.currentStep * 3 + (this.currentStep % 5)) % scale.length;
    
    if (this.currentStep % 2 !== 0 || Math.random() < 0.4) {
      const melOsc = this.ctx.createOscillator();
      const filteredMel = this.ctx.createBiquadFilter();
      const melGain = this.ctx.createGain();

      melOsc.type = type;
      // Transpose up 1 octave
      melOsc.frequency.setValueAtTime(scale[noteIndex] * 2, now);

      filteredMel.type = 'lowpass';
      filteredMel.frequency.setValueAtTime(800 + Math.sin(this.currentStep) * 600, now);

      melGain.gain.setValueAtTime(0.035, now);
      melGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      melOsc.connect(filteredMel);
      filteredMel.connect(melGain);
      melGain.connect(this.ctx.destination);

      melOsc.start(now);
      melOsc.stop(now + 0.2);
    }

    // Interactive arcade tick hat
    if (this.currentStep % 4 === 2) {
      const hatFilter = this.ctx.createBiquadFilter();
      hatFilter.type = 'highpass';
      hatFilter.frequency.value = 6500;

      const hatGain = this.ctx.createGain();
      hatGain.gain.setValueAtTime(0.015, now);
      hatGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      const bufferSize = 0.05 * this.ctx.sampleRate;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const source = this.ctx.createBufferSource();
      source.buffer = noiseBuffer;

      source.connect(hatFilter);
      hatFilter.connect(hatGain);
      hatGain.connect(this.ctx.destination);

      source.start(now);
      source.stop(now + 0.08);
    }

    this.currentStep = (this.currentStep + 1) % 16;
  }
}

export const soundEngine = new RacingAudioEngine();
