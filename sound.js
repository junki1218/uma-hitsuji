// 効果音はその場で合成する。BGM は assets/ にファイルがあれば鳴る（無ければ無音で進む）。
(function () {
  const BGM = { play: 'assets/bgm_play.mp3', result: 'assets/bgm_result.mp3' };
  const raw = {};
  const buf = {};
  let ctx = null;
  let master, bgmGain, noise;
  let bgmSrc = null;
  let wanted = null;
  let muted = false;
  let lastPluck = 0;

  try { muted = localStorage.getItem('uma-mute') === '1'; } catch (e) { /* 保存できない環境 */ }

  // 通信が途中で切れたら取り直す。ファイルが無いときは、あきらめて無音で進む
  function load(url, tries) {
    return fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => (tries > 1 ? load(url, tries - 1) : null));
  }
  for (const k of Object.keys(BGM)) {
    raw[k] = load(BGM[k], 3);
  }

  function unlock() {
    if (ctx) { ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    bgmGain = ctx.createGain();
    bgmGain.gain.value = 0.55;
    bgmGain.connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    ctx.resume();
    for (const k of Object.keys(BGM)) {
      raw[k].then((ab) => {
        if (!ab) return;
        ctx.decodeAudioData(ab, (b) => {
          buf[k] = b;
          if (wanted && wanted.name === k) startBgm(k, ctx.currentTime - wanted.at);
        }, () => {});
      });
    }
  }

  function startBgm(name, offset) {
    if (bgmSrc) { try { bgmSrc.stop(); } catch (e) { /* 停止ずみ */ } bgmSrc = null; }
    if (!buf[name] || offset >= buf[name].duration) return;
    bgmSrc = ctx.createBufferSource();
    bgmSrc.buffer = buf[name];
    bgmSrc.connect(bgmGain);
    bgmSrc.start(0, Math.max(0, offset));
  }

  function bgm(name) {
    if (!ctx) return;
    wanted = name ? { name, at: ctx.currentTime } : null;
    if (name) startBgm(name, 0);
    else if (bgmSrc) { try { bgmSrc.stop(); } catch (e) { /* 停止ずみ */ } bgmSrc = null; }
  }

  function env(peak, attack, dur) {
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(master);
    return g;
  }

  const sfx = {
    // メェー：のこぎり波をふるわせ、声らしい帯域だけ通す
    bleat() {
      const t = ctx.currentTime;
      const dur = 0.42;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      const f = 330 + Math.random() * 130;
      o.frequency.setValueAtTime(f * 1.08, t);
      o.frequency.linearRampToValueAtTime(f * 0.86, t + dur);
      const vib = ctx.createOscillator();
      const vibG = ctx.createGain();
      vib.frequency.value = 15;
      vibG.gain.value = f * 0.07;
      vib.connect(vibG).connect(o.frequency);
      const out = env(0.34, 0.03, dur);
      for (const [freq, q] of [[720, 5], [1750, 7]]) {
        const b = ctx.createBiquadFilter();
        b.type = 'bandpass';
        b.frequency.value = freq;
        b.Q.value = q;
        o.connect(b).connect(out);
      }
      o.start(t); vib.start(t);
      o.stop(t + dur); vib.stop(t + dur);
    },
    // 筆で払う音
    sweep(heavy) {
      const t = ctx.currentTime;
      const dur = heavy ? 0.5 : 0.3;
      const s = ctx.createBufferSource();
      s.buffer = noise;
      const b = ctx.createBiquadFilter();
      b.type = 'bandpass';
      b.Q.value = 1.2;
      b.frequency.setValueAtTime(heavy ? 500 : 900, t);
      b.frequency.exponentialRampToValueAtTime(heavy ? 1600 : 3600, t + dur);
      s.connect(b).connect(env(heavy ? 0.6 : 0.4, 0.04, dur));
      s.start(t, Math.random() * 0.4, dur);
      if (heavy) sfx.drum(70, 0.5);
    },
    // 線がちぎれる音。続けて鳴ると うるさいので間引く
    pluck() {
      const t = ctx.currentTime;
      if (t - lastPluck < 0.14) return;
      lastPluck = t;
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(500 + Math.random() * 500, t);
      o.frequency.exponentialRampToValueAtTime(180, t + 0.08);
      o.connect(env(0.1, 0.005, 0.1));
      o.start(t); o.stop(t + 0.12);
    },
    // 敵が割れる音
    crack() {
      const t = ctx.currentTime;
      const s = ctx.createBufferSource();
      s.buffer = noise;
      const b = ctx.createBiquadFilter();
      b.type = 'highpass';
      b.frequency.value = 1400;
      s.connect(b).connect(env(0.5, 0.003, 0.12));
      s.start(t, Math.random() * 0.4, 0.14);
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(180, t);
      o.frequency.exponentialRampToValueAtTime(620, t + 0.18);
      o.connect(env(0.3, 0.01, 0.22));
      o.start(t); o.stop(t + 0.24);
    },
    // 羊を追い払ってしまった音
    lost() {
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(392, t);
      o.frequency.setValueAtTime(311, t + 0.16);
      o.frequency.setValueAtTime(233, t + 0.32);
      o.connect(env(0.35, 0.02, 0.62));
      o.start(t); o.stop(t + 0.64);
    },
    // 羊が飲みこまれる音
    gulp() {
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(330, t);
      o.frequency.exponentialRampToValueAtTime(75, t + 0.28);
      o.connect(env(0.45, 0.02, 0.34));
      o.start(t); o.stop(t + 0.36);
    },
    // 警告：2つの音をくり返す
    alarm() {
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      for (let i = 0; i < 6; i++) o.frequency.setValueAtTime(i % 2 ? 620 : 880, t + i * 0.18);
      g.gain.setValueAtTime(0.16, t);
      g.gain.setValueAtTime(0.16, t + 1.0);
      g.gain.linearRampToValueAtTime(0, t + 1.08);
      o.connect(g).connect(master);
      o.start(t); o.stop(t + 1.1);
    },
    // 波
    wave() {
      const t = ctx.currentTime;
      const s = ctx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      const b = ctx.createBiquadFilter();
      b.type = 'lowpass';
      b.frequency.setValueAtTime(300, t);
      b.frequency.exponentialRampToValueAtTime(2200, t + 0.7);
      b.frequency.exponentialRampToValueAtTime(250, t + 2);
      s.connect(b).connect(env(0.5, 0.6, 2));
      s.start(t); s.stop(t + 2);
    },
    // 小銭
    coins() {
      const t = ctx.currentTime;
      for (let i = 0; i < 14; i++) {
        const at = t + 0.2 + i * 0.13 + Math.random() * 0.08;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = 2100 + Math.random() * 1700;
        g.gain.setValueAtTime(0.12, at);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
        o.connect(g).connect(master);
        o.start(at); o.stop(at + 0.17);
      }
    },
    drum(freq = 95, vol = 0.8) {
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq * 1.7, t);
      o.frequency.exponentialRampToValueAtTime(freq, t + 0.09);
      o.connect(env(vol, 0.004, 0.55));
      o.start(t); o.stop(t + 0.6);
    },
  };

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });

  window.SOUND = {
    unlock,
    bgm,
    play(name, ...args) { if (ctx && !muted) sfx[name](...args); },
    isMuted: () => muted,
    toggle() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 1;
      try { localStorage.setItem('uma-mute', muted ? '1' : '0'); } catch (e) { /* 保存できない環境 */ }
      return muted;
    },
  };
})();
