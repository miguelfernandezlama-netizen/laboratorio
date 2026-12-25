// Ambience of the Sierra Morena, independent from the picture.
//
//   const ambience = createAmbience();
//   button.onclick = () => ambience.toggle();   // browsers require a user gesture

export function createAmbience() {
  const rand = (a, b) => a + Math.random() * (b - a);

  // Natural ambience of the Sierra Morena monte, synthesised with the Web Audio
  // API (no audio files): a faint rustle of leaves in a light breeze and sparse,
  // unhurried calls of birds native to the Sierra Morena: goldfinch (jilguero),
  // blackbird (mirlo), great tit (carbonero), golden oriole (oropéndola),
  // turtle dove (tórtola), hoopoe (abubilla) and a far-off cuckoo (cuco).
  // Each call comes from a random direction and distance.
  const sound = { ctx: null, on: false, timers: [] };

  function makeReverb(ac, seconds) {
    const len = (ac.sampleRate * seconds) | 0;
    const ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    }
    const node = ac.createConvolver();
    node.buffer = ir;
    return node;
  }

  function setupSound() {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    sound.ctx = ac;
    sound.master = ac.createGain();
    sound.master.gain.value = 0;
    sound.master.connect(ac.destination);
    // Open-air reverb: short and light.
    const reverb = makeReverb(ac, 2.2);
    const wet = ac.createGain();
    wet.gain.value = 0.3;
    reverb.connect(wet).connect(sound.master);
    sound.bus = ac.createGain();
    sound.bus.connect(sound.master);
    sound.bus.connect(reverb);

    // Leaves: high, thin noise (not the low swell that reads as surf).
    const noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 2200;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 7000;
    sound.leaves = ac.createGain();
    sound.leaves.gain.value = 0.002;
    src.connect(hp).connect(lp).connect(sound.leaves).connect(sound.master);
    src.start();
  }

  // One call: a sine whose pitch glides f0 → f1, with optional vibrato, placed
  // in the stereo field and softened by distance.
  function note(t, f0, f1, dur, level, pan, dist, { vibrato = 0, tremolo = 0 } = {}) {
    const ac = sound.ctx;
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    if (vibrato) {
      const lfo = ac.createOscillator(), depth = ac.createGain();
      lfo.frequency.value = rand(5, 8);
      depth.gain.value = vibrato;
      lfo.connect(depth).connect(o.frequency);
      lfo.start(t); lfo.stop(t + dur + 0.05);
    }
    // Tremolo: fast amplitude flutter, for the purring of the turtle dove.
    let out = o;
    if (tremolo) {
      const am = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
      am.gain.value = 0.5;
      lfo.frequency.value = tremolo;
      depth.gain.value = 0.5;
      lfo.connect(depth).connect(am.gain);
      lfo.start(t); lfo.stop(t + dur + 0.05);
      o.connect(am);
      out = am;
    }
    const g = ac.createGain();
    const peak = level * (1 - dist * 0.7);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.min(0.02, dur * 0.3));
    g.gain.setValueAtTime(peak, t + dur * 0.6);
    g.gain.linearRampToValueAtTime(0, t + dur);
    const air = ac.createBiquadFilter();
    air.type = 'lowpass'; air.frequency.value = 9000 - dist * 6000;
    const p = ac.createStereoPanner();
    p.pan.value = pan;
    out.connect(g).connect(air).connect(p).connect(sound.bus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  const BIRDS = {
    // Jilguero (goldfinch): a quick, tinkling run of high chirps.
    twitter() {
      let t = sound.ctx.currentTime + 0.05;
      const pan = rand(-0.9, 0.9), dist = rand(0.2, 0.8), n = 6 + ((Math.random() * 9) | 0);
      for (let i = 0; i < n; i++) {
        const f = rand(3200, 5600), d = rand(0.04, 0.09);
        note(t, f, f * rand(0.8, 1.3), d, 0.07, pan, dist);
        t += d + rand(0.03, 0.08);
      }
    },
    // Mirlo (blackbird): a few fluted, gliding notes.
    blackbird() {
      let t = sound.ctx.currentTime + 0.05;
      const pan = rand(-0.8, 0.8), dist = rand(0.3, 0.7), n = 3 + ((Math.random() * 4) | 0);
      for (let i = 0; i < n; i++) {
        const f = rand(1500, 2700), d = rand(0.14, 0.32);
        note(t, f, f * rand(0.85, 1.2), d, 0.07, pan, dist, { vibrato: rand(10, 30) });
        t += d + rand(0.06, 0.18);
      }
    },
    // Abubilla (hoopoe): soft low "up-up-up", far away.
    hoopoe() {
      let t = sound.ctx.currentTime + 0.05;
      const pan = rand(-0.7, 0.7), f = rand(480, 560);
      for (let phrase = 0; phrase < 2; phrase++) {
        for (let i = 0; i < 3; i++) {
          note(t, f, f * 0.97, 0.11, 0.1, pan, 0.75);
          t += 0.24;
        }
        t += rand(1.2, 1.8);
      }
    },
    // Carbonero común (great tit): a repeated two-note "ti-tu ti-tu".
    greatTit() {
      let t = sound.ctx.currentTime + 0.05;
      const pan = rand(-0.9, 0.9), dist = rand(0.3, 0.7), hi = rand(4300, 5200), lo = hi * rand(0.66, 0.74);
      for (let i = 0; i < 3 + ((Math.random() * 3) | 0); i++) {
        note(t, hi, hi * 0.97, 0.07, 0.05, pan, dist);
        note(t + 0.11, lo, lo * 0.98, 0.1, 0.05, pan, dist);
        t += 0.34;
      }
    },
    // Oropéndola (golden oriole): a liquid, fluted "di-dli-o".
    oriole() {
      let t = sound.ctx.currentTime + 0.05;
      const pan = rand(-0.8, 0.8), dist = rand(0.4, 0.8), k = rand(0.9, 1.1);
      note(t, 1500 * k, 2000 * k, 0.13, 0.08, pan, dist, { vibrato: 8 });
      note(t + 0.15, 2000 * k, 1650 * k, 0.12, 0.08, pan, dist, { vibrato: 8 });
      note(t + 0.3, 1700 * k, 1350 * k, 0.28, 0.08, pan, dist, { vibrato: 12 });
    },
    // Tórtola europea (turtle dove): a soft, purring "turrr turrr".
    turtleDove() {
      let t = sound.ctx.currentTime + 0.05;
      const pan = rand(-0.8, 0.8), f = rand(470, 540);
      for (let i = 0; i < 3 + ((Math.random() * 3) | 0); i++) {
        note(t, f, f * 0.94, 0.55, 0.09, pan, 0.6, { tremolo: rand(22, 28) });
        t += rand(0.75, 0.9);
      }
    },
    // Cuco (cuckoo): two falling notes, very distant.
    cuckoo() {
      let t = sound.ctx.currentTime + 0.05;
      const pan = rand(-0.9, 0.9);
      for (let i = 0; i < 2 + ((Math.random() * 2) | 0); i++) {
        note(t, 680, 670, 0.22, 0.05, pan, 0.85);
        note(t + 0.3, 560, 545, 0.32, 0.05, pan, 0.85);
        t += rand(1.1, 1.4);
      }
    }
  };

  // Each bird calls again after a relaxed, random pause (seconds).
  const BIRD_PAUSES = {
    twitter: [5, 12], blackbird: [8, 18], greatTit: [9, 20], oriole: [14, 30],
    turtleDove: [16, 32], hoopoe: [20, 38], cuckoo: [35, 70]
  };

  function scheduleBird(name, first) {
    const [a, b] = BIRD_PAUSES[name];
    const id = setTimeout(() => {
      if (!sound.on) return;
      BIRDS[name]();
      scheduleBird(name, false);
    }, (first ? rand(1, a) : rand(a, b)) * 1000);
    sound.timers.push(id);
  }

  // The breeze comes and goes: the leaves get slightly louder, then calm down.
  function scheduleBreeze() {
    const id = setTimeout(() => {
      if (!sound.on) return;
      const now = sound.ctx.currentTime, g = sound.leaves.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(rand(0.001, 0.006), now + rand(3, 6));
      scheduleBreeze();
    }, rand(5, 10) * 1000);
    sound.timers.push(id);
  }

  function startSound() {
    if (!sound.ctx) setupSound();
    sound.ctx.resume();
    const now = sound.ctx.currentTime, gain = sound.master.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(1, now + 3);
    sound.on = true;
    Object.keys(BIRDS).forEach(name => scheduleBird(name, true));
    scheduleBreeze();
  }

  function stopSound() {
    sound.on = false;
    sound.timers.forEach(clearTimeout);
    sound.timers = [];
    if (!sound.ctx) return;
    const now = sound.ctx.currentTime, gain = sound.master.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(0, now + 1.5);
    // Once faded out, stop the audio engine itself, unless it was turned on again.
    sound.timers.push(setTimeout(() => { if (!sound.on) sound.ctx?.suspend(); }, 1600));
  }

  return {
    start() { if (!sound.on) startSound(); },
    stop: stopSound,
    toggle() { if (sound.on) stopSound(); else startSound(); return sound.on; },
    destroy() {
      stopSound();
      sound.ctx?.close();
      sound.ctx = null;
    },
    get on() { return sound.on; }
  };
}
