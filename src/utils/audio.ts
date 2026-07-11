// Procedural Audio Synthesis Engine for Minecraft 3D Clone
// Uses standard Web Audio API to generate retro sound effects and ambient BGM

import { BlockType } from "../types";

class AudioManager {
  private ctx: AudioContext | null = null;
  private bgmOscs: { osc: OscillatorNode; gain: GainNode }[] = [];
  private bgmTimeout: number | null = null;
  private currentBgmType: "none" | "overworld" | "cave" | "dungeon" | "ocean" = "none";
  private isMuted = false;

  private currentWeatherType: "clear" | "rain" | "snow" = "clear";
  private weatherSource: AudioBufferSourceNode | null = null;
  private weatherGain: GainNode | null = null;
  private windModulatorInterval: any = null;

  private initContext() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  setMute(muted: boolean) {
    this.isMuted = muted;
    if (muted) {
      this.stopBGM();
      this.stopWeatherAmbient();
    } else {
      this.startBGM(this.currentBgmType === "none" ? "overworld" : this.currentBgmType);
      this.setWeather(this.currentWeatherType);
    }
  }

  setWeather(type: "clear" | "rain" | "snow") {
    this.currentWeatherType = type;
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;
    
    this.stopWeatherAmbient();
    if (type !== "clear") {
      this.startWeatherAmbient(type);
    }
  }

  private stopWeatherAmbient() {
    if (this.weatherSource) {
      try {
        this.weatherSource.stop();
        this.weatherSource.disconnect();
      } catch (e) {}
      this.weatherSource = null;
    }
    if (this.weatherGain) {
      try {
        this.weatherGain.disconnect();
      } catch (e) {}
      this.weatherGain = null;
    }
    if (this.windModulatorInterval) {
      clearInterval(this.windModulatorInterval);
      this.windModulatorInterval = null;
    }
  }

  private startWeatherAmbient(type: "rain" | "snow") {
    this.initContext();
    if (!this.ctx) return;
    
    const now = this.ctx.currentTime;
    
    // Create white noise buffer
    const bufferSize = this.ctx.sampleRate * 2; // 2 seconds of noise
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    
    this.weatherSource = this.ctx.createBufferSource();
    this.weatherSource.buffer = buffer;
    this.weatherSource.loop = true;
    
    this.weatherGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    
    if (type === "rain") {
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1200, now);
      filter.Q.setValueAtTime(1.5, now);
      
      this.weatherGain.gain.setValueAtTime(0, now);
      this.weatherGain.gain.linearRampToValueAtTime(0.06, now + 1.5); // fade in
      
      this.weatherSource.connect(filter);
      filter.connect(this.weatherGain);
      this.weatherGain.connect(this.ctx.destination);
    } else { // snow / wind
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(400, now);
      filter.Q.setValueAtTime(8, now); // whistle
      
      this.weatherGain.gain.setValueAtTime(0, now);
      this.weatherGain.gain.linearRampToValueAtTime(0.04, now + 1.5); // fade in
      
      this.weatherSource.connect(filter);
      filter.connect(this.weatherGain);
      this.weatherGain.connect(this.ctx.destination);
      
      let time = 0;
      this.windModulatorInterval = setInterval(() => {
        if (!this.ctx || !filter || this.isMuted) return;
        time += 0.15;
        const targetFreq = 450 + Math.sin(time * 0.4) * 180 + Math.sin(time * 1.5) * 60;
        try {
          filter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.1);
          const targetVol = 0.02 + (Math.sin(time * 0.4) + 1.0) * 0.015;
          this.weatherGain?.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.15);
        } catch (e) {}
      }, 150);
    }
    
    this.weatherSource.start(now);
  }

  getMuted() {
    return this.isMuted;
  }

  playBreak(blockType: BlockType) {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    
    // Choose properties based on block type
    let duration = 0.15;
    let freqStart = 200;
    let freqEnd = 40;
    let type: OscillatorType = "triangle";
    let isCrunch = true; // Use noise filter

    if (blockType === BlockType.GLASS) {
      duration = 0.2;
      freqStart = 1500;
      freqEnd = 800;
      type = "sine";
      isCrunch = false;
    } else if (blockType === BlockType.STONE || blockType === BlockType.COAL_ORE || blockType === BlockType.IRON_ORE || blockType === BlockType.GOLD_ORE || blockType === BlockType.DIAMOND_ORE) {
      duration = 0.12;
      freqStart = 80;
      freqEnd = 30;
      type = "triangle";
      isCrunch = true;
    } else if (blockType === BlockType.WOOD || blockType === BlockType.PLANK || blockType === BlockType.CRAFTING_TABLE || blockType === BlockType.FURNACE || blockType === BlockType.CHEST) {
      duration = 0.18;
      freqStart = 120;
      freqEnd = 50;
      type = "triangle";
      isCrunch = true;
    } else if (blockType === BlockType.WATER || blockType === BlockType.LAVA) {
      this.playSwim();
      return;
    }

    // Base noise crunch
    if (isCrunch) {
      const bufferSize = this.ctx.sampleRate * duration;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(freqStart, now);
      filter.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
      filter.Q.setValueAtTime(5, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start(now);
    }

    // Tonal punch
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.12, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playPlace() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const duration = 0.1;

    // Soft dull thud sound
    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(100, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + duration);

    // Some noise
    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(200, now);

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.1, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.05, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
    noise.start(now);
  }

  playHit() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const duration = 0.2;

    // Classic retro "Oof!" sound (a downward frequency sweep of triangle/square)
    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.linearRampToValueAtTime(70, now + duration);

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.2, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  playExplosion() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const duration = 0.8;

    // Powerful low-frequency boom
    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(80, now);
    osc.frequency.exponentialRampToValueAtTime(20, now + duration);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.25, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    // Exploding white noise
    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(400, now);
    filter.frequency.exponentialRampToValueAtTime(50, now + duration);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.35, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
    noise.start(now);
  }

  playChest() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const duration = 0.15;

    // Wood squeak sweep
    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.linearRampToValueAtTime(500, now + duration);

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.08, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  playSwim() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const duration = 0.25;

    // Soft splashing sound
    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + duration);

    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(300, now);
    filter.Q.setValueAtTime(3, now);

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.06, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    noise.connect(filter);
    filter.connect(gainNode);

    osc.start(now);
    osc.stop(now + duration);
    noise.start(now);
  }

  playLevelUp() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    
    // Play beautiful ascending sequence of chimes (classic MC level up!)
    const notes = [440, 554.37, 659.25, 880]; // A4, C#5, E5, A5
    notes.forEach((freq, i) => {
      const delay = i * 0.12;
      const osc = this.ctx!.createOscillator();
      const gainNode = this.ctx!.createGain();
      
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + delay);
      
      gainNode.gain.setValueAtTime(0.12, now + delay);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.3);
      
      osc.connect(gainNode);
      gainNode.connect(this.ctx!.destination);
      
      osc.start(now + delay);
      osc.stop(now + delay + 0.3);
    });
  }

  playTNTFizz() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const duration = 1.0;

    // Sizzling hiss noise
    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(2000, now);

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.08, now);
    gainNode.gain.linearRampToValueAtTime(0.01, now + duration);

    noise.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    noise.start(now);
    noise.stop(now + duration);
  }

  playZombieGroan() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const duration = 0.8 + Math.random() * 0.4;

    // A low-pitched, wobbly, gutteral grunt/groan
    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.linearRampToValueAtTime(55, now + duration);

    // Filter to make it sound muffled/underground
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(400, now);
    filter.frequency.linearRampToValueAtTime(150, now + duration);
    filter.Q.setValueAtTime(3, now);

    // LFO for wobbly, gurgling effect
    const lfo = this.ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(14, now); // 14 Hz gurgle

    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(12, now); // frequency modulation depth

    // Gain node for volume control & fade out
    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.12, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

    // Connections
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency); // FM modulation
    
    osc.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    lfo.start(now);
    lfo.stop(now + duration);
    osc.start(now);
    osc.stop(now + duration);
  }

  startBGM(type: "overworld" | "cave" | "dungeon" | "ocean") {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    if (this.currentBgmType === type && this.bgmOscs.length > 0) return;
    this.stopBGM();
    this.currentBgmType = type;

    // Play a repeating ambient generative sequence
    const playChordSequence = () => {
      if (this.isMuted || !this.ctx || this.currentBgmType !== type) return;
      
      const now = this.ctx.currentTime;
      let chords: number[][] = [];
      let tempo = 4.0; // Seconds per chord
      
      if (type === "overworld") {
        // C418-style soothing peaceful chords (Cmaj7, Fmaj7, G6, Am9)
        chords = [
          [261.63, 329.63, 392.00, 493.88], // Cmaj7
          [349.23, 440.00, 523.25, 659.25], // Fmaj7
          [392.00, 493.88, 587.33, 659.25], // G6
          [440.00, 523.25, 659.25, 783.99]  // Am9
        ];
      } else if (type === "cave") {
        // Low, echoey, deep spooky chords (Am, Dm, E, F#dim)
        chords = [
          [110.00, 220.00, 261.63, 329.63], // Am low
          [146.83, 293.66, 349.23, 440.00], // Dm
          [164.81, 329.63, 415.30, 493.88], // E
          [185.00, 370.00, 440.00, 523.25]  // F#dim
        ];
      } else if (type === "dungeon") {
        // Tension-building, chromatic chords (G#m, Am, Bbm, Gm)
        chords = [
          [207.65, 311.13, 415.30, 493.88], // G#m
          [220.00, 329.63, 440.00, 523.25], // Am
          [233.08, 349.23, 466.16, 554.37], // Bbm
          [196.00, 293.66, 392.00, 466.16]  // Gm
        ];
      } else { // ocean
        // Resonant floating ambient chords in major/minor (Eb, F, Gm)
        chords = [
          [155.56, 311.13, 466.16, 587.33], // Ebmaj7
          [174.61, 349.23, 523.25, 659.25], // Fmaj7
          [196.00, 392.00, 587.33, 783.99]  // G min
        ];
      }

      // Pick a random chord from the biome palette
      const chord = chords[Math.floor(Math.random() * chords.length)];
      
      chord.forEach((freq) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gainNode = this.ctx.createGain();

        // Slow soft sine swell
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        
        gainNode.gain.setValueAtTime(0, now);
        gainNode.gain.linearRampToValueAtTime(type === "overworld" ? 0.025 : 0.015, now + tempo * 0.4);
        gainNode.gain.setValueAtTime(type === "overworld" ? 0.025 : 0.015, now + tempo * 0.6);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, now + tempo);

        osc.connect(gainNode);
        gainNode.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + tempo);

        const item = { osc, gain: gainNode };
        this.bgmOscs.push(item);
        
        setTimeout(() => {
          this.bgmOscs = this.bgmOscs.filter((o) => o !== item);
        }, tempo * 1000 + 100);
      });

      // Schedule next chord in 5-10 seconds for sparse, meditative feel (perfect C418-vibe)
      const nextDelaySec = tempo + 4 + Math.random() * 5;
      this.bgmTimeout = window.setTimeout(playChordSequence, nextDelaySec * 1000);
    };

    playChordSequence();
  }

  stopBGM() {
    if (this.bgmTimeout) {
      clearTimeout(this.bgmTimeout);
      this.bgmTimeout = null;
    }
    this.bgmOscs.forEach(({ osc, gain }) => {
      try {
        osc.stop();
        osc.disconnect();
        gain.disconnect();
      } catch (e) {}
    });
    this.bgmOscs = [];
  }
}

export const audioManager = new AudioManager();
