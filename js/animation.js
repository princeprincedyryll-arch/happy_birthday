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

    // 🎵 Music that starts when the envelope is tapped.
    // Put your mp3 in the /audio folder and set its file name here ('' = no music).
    music: 'audio/New_Project (4).mp3',
    musicVolume: 1,        // 0 (silent) to 1 (full)
    musicFadeIn: 2500,       // ms to fade in
    musicLoop: true,

    backgroundMusic: 'audio/Background.mp3',  // plays until the envelope is tapped ('' = none)
    backgroundVolume: 0.5,
    backgroundFadeOut: 1500,                  // ms to fade out when the envelope is tapped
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
    setStage('blowing');
    startBackground();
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
  let song = null;
  let bg = null, allMuted = false;

  function startBackground() {
    if (!CONFIG.backgroundMusic) return;
    bg = new Audio(CONFIG.backgroundMusic);
    bg.loop = true;
    bg.volume = CONFIG.backgroundVolume;
    bg.muted = allMuted;
    bg.play().then(() => { muteBtn.hidden = false; }).catch(() => { bg = null; });
  }

  function stopBackground() {
    if (!bg) return;
    const track = bg, v0 = track.volume, t0 = performance.now();
    bg = null;
    const fade = (now) => {
      const k = Math.min((now - t0) / CONFIG.backgroundFadeOut, 1);
      track.volume = v0 * (1 - k);
      if (k < 1) requestAnimationFrame(fade); else track.pause();
    };
    requestAnimationFrame(fade);
  }
  muteBtn.addEventListener('click', () => {
    allMuted = !allMuted;
    [bg, song].forEach((t) => { if (t) t.muted = allMuted; });
    muteBtn.classList.toggle('is-muted', allMuted);
    muteBtn.setAttribute('aria-label', allMuted ? 'Unmute music' : 'Mute music');
  });

  /* ---------- Part 2: open the envelope -> letter ---------- */
  async function openEnvelope() {
    if (stage !== 'sealed') return;
    stopBackground();
    startMusic();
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

  blowBtn.addEventListener('click', blowCandle);
  envHit.addEventListener('click', openEnvelope);
  replayBtn.addEventListener('click', () => window.location.reload());
})();
