/* ===========================================================
   铁锈纪元 · 计划战争 —— 音频
   音源：铁锈战争 1.15 原版 res/raw 音效 + assets/music 曲目
   （由玩家本地游戏目录拷贝，仅本地使用）；合成音效作为缺失兜底。
   =========================================================== */
(function () {
  'use strict';
  const RW = window.RW;
  const A = RW.Audio = {
    ctx: null, master: null, sfxGain: null, musicGain: null,
    enabled: true, musicOn: true, mood: 'peace', vol: 1
  };

  const DIR = 'assets/audio/';
  /* 原版音效映射：同一事件可配多个变体，播放时随机挑一个 */
  const SFX_FILES = {
    click:  ['click.ogg'],
    build:  ['click_add.ogg'],
    move:   ['move.wav'],
    alarm:  ['warning.ogg'],
    event:  ['message.ogg'],
    battle: ['attack.wav', 'cannon_firing.ogg', 'gun_fire.ogg', 'tank_firing.ogg', 'large_gun_fire1.ogg', 'missile_fire.ogg', 'missile_hit.ogg', 'plasma_fire.ogg'],
    boom:   ['unit_explode.ogg', 'buiding_explode.ogg'],
    tech:   ['message.ogg', 'click_add.ogg'],
    error:  ['interface_error.ogg']
  };
  /* 原版 BGM 曲池：平时用 starting 组，交战用 buildup/attacked 组 */
  const MUSIC = {
    peace: ['music/peace1.ogg', 'music/peace2.ogg'],
    war:   ['music/war1.ogg', 'music/war2.ogg', 'music/attacked.ogg']
  };
  const SFX_VOL = { click: 0.5, build: 0.65, move: 0.7, alarm: 0.6, event: 0.55, battle: 0.5, boom: 0.6, tech: 0.5, error: 0.5 };

  let bgmAudio = null;
  let bgmIdx = 0;

  /* ---------- WebAudio 兜底（原版文件缺失时） ---------- */
  function ensure() {
    if (!A.enabled) return null;
    if (!A.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        A.ctx = new AC();
        A.master = A.ctx.createGain();
        A.master.gain.value = 0.55;
        A.master.connect(A.ctx.destination);
        A.sfxGain = A.ctx.createGain();
        A.sfxGain.gain.value = 0.9;
        A.sfxGain.connect(A.master);
        A.musicGain = A.ctx.createGain();
        A.musicGain.gain.value = 0.15;
        A.musicGain.connect(A.master);
      } catch (e) { return null; }
    }
    if (A.ctx.state === 'suspended') { try { A.ctx.resume(); } catch (e) {} }
    return A.ctx;
  }
  function tone(o) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + (o.when || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.slide), t0 + (o.dur || 0.2));
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(o.vol || 0.2, t0 + (o.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.2));
    osc.connect(g);
    g.connect(o.music ? A.musicGain : A.sfxGain);
    osc.start(t0);
    osc.stop(t0 + (o.dur || 0.2) + 0.05);
  }
  function noise(o) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + (o.when || 0);
    const dur = o.dur || 0.15;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const flt = c.createBiquadFilter();
    flt.type = o.hp ? 'highpass' : 'lowpass';
    flt.frequency.setValueAtTime(o.filter || 800, t0);
    const g = c.createGain();
    g.gain.setValueAtTime((o.vol || 0.2) * 0.9, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt); flt.connect(g);
    g.connect(o.music ? A.musicGain : A.sfxGain);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }
  /* 合成兜底音效：仅 win/lose/start（原版没有对应音频）+ 文件播放失败时 */
  const SYNTH = {
    click: () => tone({ freq: 920, type: 'square', dur: 0.05, vol: 0.10 }),
    build: () => { noise({ dur: 0.09, vol: 0.3, filter: 500 }); tone({ freq: 120, type: 'sine', slide: 55, dur: 0.14, vol: 0.3 }); },
    move: () => tone({ freq: 70, type: 'sawtooth', slide: 150, dur: 0.42, vol: 0.22 }),
    alarm: () => { for (let i = 0; i < 3; i++) { tone({ freq: 520, type: 'sawtooth', dur: 0.16, vol: 0.16, when: i * 0.34 }); tone({ freq: 380, type: 'sawtooth', dur: 0.16, vol: 0.16, when: i * 0.34 + 0.16 }); } },
    event: () => { tone({ freq: 220, type: 'sawtooth', slide: 70, dur: 0.8, vol: 0.24 }); tone({ freq: 90, type: 'sine', dur: 0.9, vol: 0.16, when: 0.1 }); },
    battle: () => { noise({ dur: 0.22, vol: 0.26, filter: 320 }); tone({ freq: 85, type: 'sine', slide: 40, dur: 0.3, vol: 0.28, when: 0.03 }); },
    boom: () => { noise({ dur: 0.3, vol: 0.3, filter: 260 }); tone({ freq: 70, type: 'sine', slide: 35, dur: 0.4, vol: 0.3 }); },
    tech: () => [523, 659, 784].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.14, vol: 0.14, when: i * 0.09 })),
    error: () => tone({ freq: 200, type: 'square', slide: 140, dur: 0.18, vol: 0.16 }),
    win: () => [392, 523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.34, vol: 0.2, when: i * 0.17 })),
    lose: () => [440, 349, 261, 174].forEach((f, i) => tone({ freq: f, type: 'sawtooth', dur: 0.45, vol: 0.18, when: i * 0.3 })),
    start: () => { tone({ freq: 55, type: 'sawtooth', slide: 110, dur: 0.7, vol: 0.24 }); [220, 330].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.2, vol: 0.14, when: 0.5 + i * 0.12 })); }
  };

  function playFile(name) {
    const pool = SFX_FILES[name];
    if (!pool || !pool.length) return false;
    const file = pool[Math.floor(Math.random() * pool.length)];
    const a = new Audio(DIR + file);
    a.volume = Math.min(1, (SFX_VOL[name] || 0.5) * A.vol);
    a.play().catch(() => { try { SYNTH[name] && SYNTH[name](); } catch (e) {} });
    return true;
  }

  A.play = function (name) {
    if (!A.enabled) return;
    if (SYNTH[name] && !SFX_FILES[name]) { try { SYNTH[name](); } catch (e) {} return; }
    if (!playFile(name)) { try { SYNTH[name] && SYNTH[name](); } catch (e) {} }
  };

  /* ---------- BGM：按战况切换原版曲池，顺序循环 ---------- */
  function playBgm() {
    stopBgm();
    if (!A.enabled || !A.musicOn) return;
    const pool = MUSIC[A.mood] || MUSIC.peace;
    if (!pool || !pool.length) return;
    const a = new Audio(DIR + pool[bgmIdx % pool.length]);
    a.volume = 0.38 * A.vol;
    a.onended = () => { bgmIdx++; playBgm(); };
    a.onerror = () => { bgmAudio = null; startSynthMusic(); };
    bgmAudio = a;
    a.play().catch(() => { bgmAudio = null; startSynthMusic(); });
  }
  function stopBgm() {
    if (bgmAudio) { try { bgmAudio.pause(); } catch (e) {} bgmAudio = null; }
  }
  /* 原版文件不可用时兜底的合成军鼓循环 */
  const BASS = [55.0, 0, 55.0, 65.4, 55.0, 0, 49.0, 58.3];
  let synthTimer = null, synthStep = 0;
  function startSynthMusic() {
    if (synthTimer || !A.musicOn) return;
    ensure();
    synthTimer = setInterval(() => {
      if (!A.enabled || !A.musicOn) return;
      const s = synthStep % 8;
      if (s === 0 || s === 4) tone({ freq: 88, type: 'sine', slide: 42, dur: 0.22, vol: 0.5, music: true });
      if (s === 4) noise({ dur: 0.12, vol: 0.3, filter: 1800, hp: true, music: true });
      if (s === 2 || s === 6) noise({ dur: 0.05, vol: 0.12, filter: 6000, hp: true, music: true });
      if (BASS[s]) tone({ freq: BASS[s], type: 'sawtooth', dur: 0.46, vol: 0.2, music: true });
      synthStep++;
    }, 500);
  }
  function stopSynthMusic() {
    if (synthTimer) { clearInterval(synthTimer); synthTimer = null; }
  }

  A.startMusic = function () { bgmIdx = 0; playBgm(); };
  A.stopMusic = function () { stopBgm(); stopSynthMusic(); };
  A.setMood = function (m) {
    if (A.mood === m) return;
    A.mood = m;
    bgmIdx = 0;
    if (A.enabled && A.musicOn && (bgmAudio || synthTimer)) playBgm();
  };

  A.toggle = function () {
    A.enabled = !A.enabled;
    if (!A.enabled) { stopBgm(); if (A.ctx) { try { A.ctx.suspend(); } catch (e) {} } }
    else { ensure(); if (A.musicOn) playBgm(); }
    return A.enabled;
  };
  A.toggleMusic = function () {
    A.musicOn = !A.musicOn;
    if (A.musicOn) playBgm(); else { stopBgm(); stopSynthMusic(); }
    return A.musicOn;
  };

  const unlock = () => { ensure(); };
  document.addEventListener('pointerdown', unlock, { once: true });
  document.addEventListener('keydown', unlock, { once: true });
})();
