/* =====================================================================
   BIRTHDAY SURPRISE — animation logic
   (You normally never need to edit this file. Your message is in message.js.)

   Sequence:
   Happy Birthday screen -> Blow the Candle! -> flame goes out -> cake turns
   into a 2D illustration -> cake slides into an envelope and the flap closes
   -> ribbon & wax seal -> tap the envelope -> it opens -> the letter rises
   out, grows, and the message appears.
   ===================================================================== */
(() => {
  'use strict';

  /* ---------- Settings you may want to tweak ---------- */
  const CONFIG = {
    autoOpenLetter: false,   // true = the envelope opens by itself (no tap needed)
    autoOpenDelay: 1800,     // ms to wait before auto-opening
    showReplayButton: true,  // "Watch it again" button at the end of the letter
    twinkleCount: 34,        // number of extra twinkling stars in the sky

    // 🎵 BACKGROUND music: plays from the start and stops when the envelope is tapped.
    // Put your mp3 in the /audio folder and set its file name here ('' = none).
    startScreen: true,       // shows a "Tap to begin" screen first. Browsers only allow sound after a tap,
                             // so this is the way to make the music start right when the site opens.
    startScreenText: 'Tap to begin',
    backgroundMusic: 'audio/Background.mp3',
    backgroundVolume: 0.6,
    backgroundFadeIn: 2000,  // ms
    backgroundFadeOut: 1500, // ms to fade out when the envelope is tapped

    // 🎵 Music that starts when the envelope is tapped (set '' if you only want the background music).
    // Put your mp3 in the /audio folder and set its file name here ('' = no music).
    music: 'audio/New_Project (4).mp3',
    musicVolume: 0.7,        // 0 (silent) to 1 (full)
    musicFadeIn: 2500,       // ms to fade in
    musicLoop: true,
  };

  /* Timing of every step in milliseconds. Also pushed into the CSS. */
  const TIMING = {
    blow: 800,      // flame blown out
    flat: 1400,     // photo -> flat illustration
    envIn: 800,     // envelope fades/slides in
    sink: 1500,     // cake slides down into the envelope
    flap: 1000,     // flap shuts
    ribbon: 900,    // ribbon wraps
    untie: 800,     // ribbon unties
    flapOpen: 900,  // flap opens
    rise: 1000,     // letter slides up out of the envelope
    expand: 1300,   // letter grows to full size
  };

  /* ---------- Helpers ---------- */
  const $ = (sel) => document.querySelector(sel);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const rand = (min, max) => min + Math.random() * (max - min);
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  const app = $('#app');
  const title = $('#title');
  const cake = $('#cake');
  const cakeArt = $('.cake-art');
  const flap = $('#flap');
  const envBack = $('.env-back');
  const seal = $('#seal');
  const blowBtn = $('#blowBtn');
  const envHit = $('#envHit');
  const paper = $('#paper');
  const paperSheet = $('#paperSheet');
  const paperScroll = $('#paperScroll');
  const letterText = $('#letterText');
  const replayBtn = $('#replayBtn');
  const fx = $('#fx');
  const muteBtn = $('#muteBtn');
  const gate = $('#gate');

  let stage = 'intro';       // intro -> blowing -> sealed -> opening -> open
  const setStage = (s) => { stage = s; app.dataset.stage = s; };
  const flag = (name, on = true) => app.classList.toggle(name, on);

  /* Push TIMING into CSS custom properties so CSS and JS never disagree */
  Object.entries(TIMING).forEach(([k, v]) =>
    document.documentElement.style.setProperty(`--d-${k}`, `${v}ms`));

  /* The "flat 2D" version of the cake is a second copy of the same artwork (so its
     clouds keep drifting in sync), drawn with a cel-shading filter in the CSS. */
  const cakeFlat = cakeArt.cloneNode(true);
  cakeFlat.classList.remove('cake-art');
  cakeFlat.classList.add('cake-flat');
  cakeFlat.setAttribute('aria-hidden', 'true');
  cakeFlat.removeAttribute('role');
  cakeFlat.removeAttribute('aria-label');
  cakeArt.after(cakeFlat);

  /* ---------- Setup: title, stars, letter ---------- */
  function splitTitle() {
    const text = title.textContent;
    title.setAttribute('aria-label', text);
    title.textContent = '';
    [...text].forEach((ch, i) => {
      const s = document.createElement('span');
      s.className = 'ch';
      s.setAttribute('aria-hidden', 'true');
      s.style.setProperty('--i', i);
      s.textContent = ch === ' ' ? ' ' : ch;
      title.appendChild(s);
    });
  }

  function addTwinkles() {
    const host = $('#twinkles');
    for (let i = 0; i < CONFIG.twinkleCount; i++) {
      const s = document.createElement('i');
      s.className = 'twinkle';
      s.style.cssText =
        `left:${rand(2, 98)}%;top:${rand(2, 80)}%;--s:${rand(2, 4.2).toFixed(1)}px;` +
        `--t:${rand(2.4, 5.5).toFixed(1)}s;--dl:${rand(0, 5).toFixed(1)}s`;
      host.appendChild(s);
    }
  }

  /* Turns the birthdayMessage string (message.js) into paragraphs. */
  function renderMessage() {
    const raw = (typeof birthdayMessage === 'string' && birthdayMessage.trim())
      ? birthdayMessage
      : 'Your message was not found.\nOpen js/message.js and write it between the backticks.';
    const paragraphs = raw.replace(/\r\n?/g, '\n').trim().split(/\n[ \t]*\n+/);

    letterText.textContent = '';
    paragraphs.forEach((para, i) => {
      const p = document.createElement('p');
      para.split('\n').forEach((line, j) => {
        if (j > 0) p.appendChild(document.createElement('br'));
        p.appendChild(document.createTextNode(line.trim()));   // textContent-safe: no HTML injection
      });
      // A short first line ending in "," or ":" is styled like a greeting ("My love,")
      if (i === 0 && para.length <= 48 && /[,:!]$/.test(para.trim()) && !para.includes('\n')) {
        p.classList.add('greeting');
      }
      p.style.setProperty('--i', i);
      letterText.appendChild(p);
    });
    // Reveal speed: ~380ms per paragraph, but never more than ~4s in total
    const stagger = Math.min(380, 4000 / Math.max(paragraphs.length, 1));
    paper.style.setProperty('--stagger', `${stagger}ms`);
    replayBtn.style.setProperty('--i', paragraphs.length);
    replayBtn.hidden = !CONFIG.showReplayButton;
  }

  /* Hand-torn paper edge: a polygon with tiny random wobbles */
  function deckleEdge() {
    const pts = [];
    const steps = 46, amp = 0.55;           // amp = wobble in % of the sheet
    const j = () => rand(0, amp);
    for (let i = 0; i <= steps; i++) pts.push([ (i / steps) * 100, j() ]);                   // top
    for (let i = 1; i <= steps; i++) pts.push([ 100 - j(), (i / steps) * 100 ]);              // right
    for (let i = steps - 1; i >= 0; i--) pts.push([ (i / steps) * 100, 100 - j() ]);          // bottom
    for (let i = steps - 1; i >= 1; i--) pts.push([ j(), (i / steps) * 100 ]);                // left
    paperSheet.style.clipPath =
      `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(',')})`;
  }

  /* ---------- Sparkles ---------- */
  const SPARK_COLORS = ['#ffffff', '#cfe6ff', '#bfc6ff', '#ffe9a8', '#f7bcc0'];
  function burst(x, y, count = 18, spread = 120) {
    for (let i = 0; i < count; i++) {
      const s = document.createElement('i');
      s.className = 'sparkle';
      const angle = rand(0, Math.PI * 2), dist = rand(spread * 0.35, spread);
      s.style.cssText =
        `left:${x}px;top:${y}px;--sz:${rand(7, 15).toFixed(1)}px;` +
        `--c:${SPARK_COLORS[(Math.random() * SPARK_COLORS.length) | 0]};` +
        `--dx:${(Math.cos(angle) * dist).toFixed(1)}px;--dy:${(Math.sin(angle) * dist).toFixed(1)}px;` +
        `--dur:${rand(0.9, 1.5).toFixed(2)}s`;
      s.addEventListener('animationend', () => s.remove());
      fx.appendChild(s);
    }
  }
  const burstAt = (el, count, spread) => {
    const r = el.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, count, spread);
  };

  /* ---------- Part 1: blow the candle -> sealed envelope ---------- */
  async function blowCandle() {
    if (stage !== 'intro') return;          // ignore repeat clicks
    try { startBackgroundMusic(); } catch (err) { console.warn('Music error:', err); }
    setStage('blowing');
    blowBtn.disabled = true;
    flag('is-blowing');

    // 1. flame is blown out, smoke curls up, warm glow fades
    flag('is-blown');
    await wait(TIMING.blow + 350);

    // 2. photo -> flat 2D illustration
    cakeFlat.style.visibility = 'visible';
    await nextFrame();
    cake.classList.add('flat');
    burstAt(cake, 14, 150);
    await wait(TIMING.flat + 250);
    cake.classList.add('flat-done');          // stop drawing the original once it has faded out

    // 3. envelope appears, cake slides down into it
    flag('is-env');
    await wait(TIMING.envIn * 0.5);
    cake.classList.add('sinking');
    await wait(TIMING.sink + 150);

    // 4. flap swings shut (it passes in front of the cake halfway)
    flap.classList.add('closing');
    setTimeout(() => flap.classList.add('front'), TIMING.flap * 0.45);
    await wait(TIMING.flap + 120);
    cake.classList.add('gone');
    cakeFlat.style.visibility = 'hidden';   // (inline style would otherwise override .gone)

    // 5. wax seal stamps, ribbon wraps and ties a bow
    flag('is-stamped');
    await wait(260);
    burstAt(seal, 16, 110);
    await wait(250);
    flag('is-tied');
    await wait(TIMING.ribbon + 700);

    // 6. ready: wait for the tap
    setStage('sealed');
    flag('is-sealed');
    envHit.tabIndex = 0;
    burstAt(seal, 10, 90);
    if (CONFIG.autoOpenLetter) setTimeout(openEnvelope, CONFIG.autoOpenDelay);
  }

  /* ---------- Music ---------- */
  let muted = false;
  const tracks = [];

  function fadeTo(track, to, ms, done) {
    const from = track.audio.volume, t0 = performance.now();
    const step = (now) => {
      const k = Math.min((now - t0) / Math.max(ms, 1), 1);
      track.audio.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step); else if (done) done();
    };
    requestAnimationFrame(step);
  }

  function playTrack(src, { volume, fadeIn, loop }) {
    if (!src) return null;
    try {
      const track = { audio: new Audio(src), failed: false };
      track.audio.loop = loop;
      track.audio.volume = 0;
      track.audio.muted = muted;
      tracks.push(track);
      const p = track.audio.play();
      if (p && p.then) {
        p.then(() => {
          if (muteBtn) muteBtn.hidden = false;
          fadeTo(track, volume, fadeIn);
        }).catch(() => { track.failed = true; });   // missing file or blocked by the browser: carry on silently
      }
      return track;
    } catch (err) {                                  // any audio problem: stay silent, never break the page
      console.warn('Music error:', err);
      return null;
    }
  }

  /* Background music: plays from the start of the experience and stops (fades out)
     the moment the envelope is tapped. */
  let bgTrack = null;
  function startBackgroundMusic() {
    if (!CONFIG.backgroundMusic) return;
    if (stage === 'opening' || stage === 'open') return;          // never restart after the envelope tap
    if (bgTrack && !bgTrack.failed) return;                       // already playing
    bgTrack = playTrack(CONFIG.backgroundMusic, {
      volume: CONFIG.backgroundVolume, fadeIn: CONFIG.backgroundFadeIn, loop: true });
  }
  function stopBackgroundMusic() {
    if (!bgTrack) return;
    const t = bgTrack; bgTrack = null;
    fadeTo(t, 0, CONFIG.backgroundFadeOut, () => t.audio.pause());
  }

  /* Browsers only allow sound after a tap/click. We try right away, and if the browser
     refuses, the first tap anywhere (at the latest, "Blow the Candle!") starts it. */
  function unlockBackgroundMusic() {
    startBackgroundMusic();
    if (bgTrack && !bgTrack.failed) {
      window.removeEventListener('pointerdown', unlockBackgroundMusic);
      window.removeEventListener('keydown', unlockBackgroundMusic);
    }
  }

  /* Music that starts when the envelope is tapped */
  function startMusic() {
    playTrack(CONFIG.music, { volume: CONFIG.musicVolume, fadeIn: CONFIG.musicFadeIn, loop: CONFIG.musicLoop });
  }

  if (muteBtn) muteBtn.addEventListener('click', () => {
    muted = !muted;
    tracks.forEach((t) => { t.audio.muted = muted; });
    muteBtn.classList.toggle('is-muted', muted);
    muteBtn.setAttribute('aria-label', muted ? 'Unmute music' : 'Mute music');
  });

  /* ---------- Part 2: open the envelope -> letter ---------- */
  async function openEnvelope() {
    if (stage !== 'sealed') return;
    // Music problems must never be able to block the envelope from opening
    try { stopBackgroundMusic(); startMusic(); } catch (err) { console.warn('Music error:', err); }
    setStage('opening');
    flag('is-sealed', false);
    flag('is-opening');
    envHit.tabIndex = -1;

    // Work out where the envelope is so the letter can start inside it
    const eb = envBack.getBoundingClientRect();
    const pw = paper.offsetWidth, ph = paper.offsetHeight;
    const s0 = Math.min((eb.width * 0.74) / pw, (eb.height * 0.78) / ph);
    const cx = eb.left + eb.width / 2 - window.innerWidth / 2;
    const cy = eb.top + eb.height / 2 - window.innerHeight / 2;
    const setPose = (dx, dy, s) => {
      paper.style.setProperty('--tx', `${dx}px`);
      paper.style.setProperty('--ty', `${dy}px`);
      paper.style.setProperty('--s', s);
    };

    // 1. ribbon unties, seal cracks
    flag('is-untied');
    burstAt(seal, 12, 100);
    await wait(TIMING.untie * 0.9);

    // 2. flap swings open (behind the letter)
    setPose(cx, cy + eb.height * 0.12, s0);          // park the letter inside the envelope
    paper.classList.remove('rise', 'expand');
    flap.classList.add('opening-slow');
    flap.classList.remove('closing');
    setTimeout(() => flap.classList.remove('front'), TIMING.flapOpen * 0.45);
    await wait(TIMING.flapOpen * 0.55);
    paper.classList.add('visible');
    await wait(TIMING.flapOpen * 0.45 + 100);

    // 3. letter slides up out of the envelope
    await nextFrame();
    paper.classList.add('rise');
    setPose(cx, cy - eb.height * 0.52, s0);
    await wait(TIMING.rise + 150);

    // 4. letter grows to full size while the envelope drifts away
    flag('is-open');
    document.body.classList.add('letter-open');
    paper.classList.remove('rise');
    paper.classList.add('expand', 'ready');
    paper.setAttribute('aria-hidden', 'false');
    await nextFrame();
    setPose(0, 0, 1);
    burst(window.innerWidth / 2, window.innerHeight / 2, 26, Math.min(window.innerWidth, 520) * 0.6);
    await wait(TIMING.expand * 0.62);

    // 5. the message writes itself in, paragraph by paragraph
    paper.classList.add('show-text');
    await wait(TIMING.expand * 0.4);
    setStage('open');
    paperScroll.focus({ preventScroll: true });
  }

  /* ---------- Wire up ---------- */
  splitTitle();
  addTwinkles();
  renderMessage();
  deckleEdge();

  // The buttons come FIRST, so nothing below can ever stop them from working
  blowBtn.addEventListener('click', blowCandle);
  envHit.addEventListener('click', openEnvelope);
  replayBtn.addEventListener('click', () => window.location.reload());

  try {
    startBackgroundMusic();                                 // works if the browser allows autoplay
    window.addEventListener('pointerdown', unlockBackgroundMusic);
    window.addEventListener('keydown', unlockBackgroundMusic);

    /* "Tap to begin" screen: that first tap is what lets the browser play sound, so the music
       starts the instant the page is entered, and the intro animations start together with it. */
    if (gate && CONFIG.startScreen && CONFIG.backgroundMusic) {
      const label = gate.querySelector('span');
      if (label) label.textContent = CONFIG.startScreenText;
      gate.hidden = false;
      document.body.classList.add('gated');
      gate.addEventListener('click', () => {
        try { startBackgroundMusic(); } catch (err) { console.warn(err); }
        document.body.classList.remove('gated');
        gate.classList.add('leaving');
        setTimeout(() => gate.remove(), 900);
      });
    } else if (gate) {
      gate.remove();
    }
  } catch (err) {
    console.warn('Start screen / music setup failed:', err);
    document.body.classList.remove('gated');
    if (gate) gate.remove();
  }
})();
