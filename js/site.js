/* =========================================================
   nex-tweaks.pages.dev — Rob Run Cheats · main.js
   01 utils · 02 boot · 03 WebGL hero · 04 pointer & HUD
   05 hero mod-menu · 06 header / progress / reveal
   07 cheat listing (filter, sort, search) · 08 compare & status
   09 lightbox · 10 misc
   ========================================================= */
(() => {
  'use strict';

  /* ---------------- 01 · utils ---------------- */
  const $  = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp  = (a, b, t) => a + (b - a) * t;
  const pad   = n => String(n).padStart(2, '0');
  const fmt   = n => n.toLocaleString('en-US');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(pointer: fine)').matches;

  const hero = $('#hero');
  const BG_SRC = hero.dataset.bg;
  $('#heroFallback').style.backgroundImage = `url("${BG_SRC}")`;
  let heroVisible = true;

  /* ---------------- shared pointer state ---------------- */
  const P = {
    x: .62, y: .5, sx: .62, sy: .5, lx: .62, ly: .5,
    inside: false, lastMove: -1e9, hover: 0, heat: 0, neverWanted: false, mode: 0,
    click: { x: 0, y: 0, age: 9, on: 0 },
  };
  const MODES = ['Thermal', 'Reveal', 'Halftone'];

  /* ---------------- 02 · boot (no preloader) ---------------- */
  let imgReady = false, introT0 = 1e12;
  const bgImg = new Image();
  bgImg.decoding = 'async';
  bgImg.onload = bgImg.onerror = () => { imgReady = true; };
  bgImg.src = BG_SRC;

  function start() {
    document.body.classList.add('is-ready');
    introT0 = performance.now();
    countUp();
  }

  /* ---------------- 03 · WebGL hero ---------------- */
  const canvas = $('#gl');
  let gl = null, prog = null, U = {}, tex = null, texOK = false, dpr = 1;
  const TRAIL = 24;
  const trail = new Float32Array(TRAIL * 3);
  let trailHead = 0;

  function initGL() {
    try {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    } catch (e) { gl = null; }
    if (!gl) return false;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, $('#vs').textContent);
    const fs = sh(gl.FRAGMENT_SHADER, $('#fs').textContent);
    if (!vs || !fs) return false;
    prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(prog)); return false; }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    ['uTex','uRes','uImg','uTime','uDpr','uHover','uMode','uPolice','uIntro','uMouse','uPar','uTrail','uClick','uLensR','uNarrow']
      .forEach(n => U[n] = gl.getUniformLocation(prog, n));

    tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(U.uTex, 0);
    resize();
    return true;
  }

  function uploadTexture() {
    if (!gl || texOK) return;
    try {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bgImg);
      gl.uniform2f(U.uImg, bgImg.naturalWidth, bgImg.naturalHeight);
      texOK = true;
      hero.classList.add('has-gl');
    } catch (e) {
      // Chromium blocks image → WebGL on file:// — serve the folder over http(s).
      console.warn('[nex-tweaks] WebGL texture blocked, using CSS fallback. Serve the site over http(s).', e);
      gl = null;
    }
  }

  function resize() {
    if (!gl) return;
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const r = hero.getBoundingClientRect();
    canvas.width  = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uDpr, dpr);
    const lensPx = clamp(Math.min(r.width, innerHeight) * .19, 84, 168);
    gl.uniform1f(U.uLensR, lensPx / r.height);
    gl.uniform1f(U.uNarrow, r.width < 1100 ? 1 : 0);
  }
  addEventListener('resize', resize);

  /* ---------------- 04 · pointer, cursor & HUD ---------------- */
  const cursor = $('#cursor'), cursorLabel = $('#cursorLabel');
  let cxp = innerWidth / 2, cyp = innerHeight / 2, ccx = cxp, ccy = cyp, lastPX = null, lastPY = null;
  if (finePointer) document.body.classList.add('has-cursor');

  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') document.body.classList.add('cursor-live');
    cxp = e.clientX; cyp = e.clientY;
    const r = hero.getBoundingClientRect();
    const inside = e.clientY >= r.top && e.clientY <= r.bottom;
    P.inside = inside;
    if (inside) {
      P.x = (e.clientX - r.left) / r.width;
      P.y = 1 - (e.clientY - r.top) / r.height;
      P.lastMove = performance.now();
      if (lastPX !== null && !P.neverWanted) P.heat += Math.hypot(e.clientX - lastPX, e.clientY - lastPY) / 900;
      lastPX = e.clientX; lastPY = e.clientY;
    }
    cursor.classList.toggle('is-link', !!e.target.closest('a, button'));
    cursor.classList.toggle('is-out', !e.target.closest('.hero'));
  }, { passive: true });
  document.addEventListener('pointerleave', () => { P.inside = false; cursor.classList.add('is-out'); });
  addEventListener('pointerdown', () => cursor.classList.add('is-down'));
  addEventListener('pointerup',   () => cursor.classList.remove('is-down'));

  hero.addEventListener('click', e => {
    if (e.target.closest('a, button, .menu-wrap')) return;
    const r = hero.getBoundingClientRect();
    P.click = { x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height, age: 0, on: 1 };
    P.mode = (P.mode + 1) % MODES.length;
    $('#lensName').textContent = MODES[P.mode];
    cursorLabel.textContent = 'SCAN · ' + MODES[P.mode].toUpperCase();
  });

  const starsEl = $('#stars'), wantedEl = $('#wanted');
  const starSVG = '<svg viewBox="0 0 16 16"><path d="M8 1.2l2 4.3 4.7.5-3.5 3.2 1 4.6L8 11.5l-4.2 2.3 1-4.6L1.3 6l4.7-.5z"/></svg>';
  starsEl.innerHTML = starSVG.repeat(5);
  const starNodes = $$('svg', starsEl);
  let lastStars = -1;
  const timerEl = $('#timer'), fpsEl = $('#fps'), cxEl = $('#cx'), cyEl = $('#cy');
  const t0 = performance.now();

  let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;

    // custom cursor follows everywhere
    ccx = lerp(ccx, cxp, 1 - Math.pow(.00002, dt));
    ccy = lerp(ccy, cyp, 1 - Math.pow(.00002, dt));
    cursor.style.transform = `translate3d(${ccx}px, ${ccy}px, 0)`;

    if (heroVisible) {
      const idle = now - P.lastMove > 3200;
      let tx = P.x, ty = P.y, hoverTarget = P.inside ? 1 : 0;
      if (idle && !reduce) {
        const s = now / 1000, wide = innerWidth >= 1100;
        tx = (wide ? .66 : .5) + Math.sin(s * .45) * (wide ? .17 : .3) + Math.sin(s * 1.1) * .04;
        ty = (wide ? .55 : .7) + Math.sin(s * .7 + 1.2) * (wide ? .16 : .2);
        hoverTarget = finePointer && wide ? .8 : .45;
      }
      const k = 1 - Math.pow(.0009, dt);
      P.sx = lerp(P.sx, tx, k);
      P.sy = lerp(P.sy, ty, k);
      P.hover = lerp(P.hover, hoverTarget, 1 - Math.pow(.02, dt));

      const vel = Math.hypot(P.sx - P.lx, P.sy - P.ly);
      P.lx = P.sx; P.ly = P.sy;
      const decay = Math.pow(.06, dt);
      for (let i = 0; i < TRAIL; i++) trail[i * 3 + 2] *= decay;
      if (vel > .0006) {
        trail[trailHead * 3] = P.sx; trail[trailHead * 3 + 1] = P.sy;
        trail[trailHead * 3 + 2] = Math.min(1, vel * 38);
        trailHead = (trailHead + 1) % TRAIL;
      }

      P.heat = clamp(P.heat - dt * .45, 0, 5.2);
      if (P.neverWanted) P.heat = 0;
      const stars = Math.min(5, Math.floor(P.heat));
      if (stars !== lastStars) {
        starNodes.forEach((s, i) => s.classList.toggle('on', i < stars));
        wantedEl.classList.toggle('is-hot', stars >= 4);
        lastStars = stars;
      }
      if (P.click.on) { P.click.age += dt; if (P.click.age > 1.2) P.click.on = 0; }

      if (gl && texOK) {
        const ei = 1 - Math.pow(1 - clamp((now - introT0) / 2200, 0, 1), 3);
        gl.uniform1f(U.uTime, (now - t0) / 1000);
        gl.uniform1f(U.uHover, P.hover * ei);
        gl.uniform1f(U.uMode, P.mode);
        gl.uniform1f(U.uPolice, clamp((P.heat - 3) / 1.6, 0, 1));
        gl.uniform1f(U.uIntro, ei);
        gl.uniform2f(U.uMouse, P.sx, P.sy);
        gl.uniform2f(U.uPar, P.sx - .5, P.sy - .5);
        gl.uniform3fv(U.uTrail, trail);
        gl.uniform4f(U.uClick, P.click.x, P.click.y, P.click.age, P.click.on);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      const el = now - t0, sec = Math.floor(el / 1000);
      timerEl.textContent = `${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}:${pad(Math.floor(el / 10) % 100)}`;
      cxEl.textContent = P.sx.toFixed(3);
      cyEl.textContent = P.sy.toFixed(3);
      fpsAcc += dt; fpsN++;
      if (now - fpsT > 500) { fpsEl.textContent = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; fpsT = now; }
    }
    requestAnimationFrame(frame);
  }

  function countUp() {
    $$('[data-count]').forEach((el, i) => {
      const to = parseFloat(el.dataset.count), dec = +el.dataset.dec || 0;
      const d0 = performance.now() + 700 + i * 120, dur = 1400;
      const tick = now => {
        const p = clamp((now - d0) / dur, 0, 1), e = 1 - Math.pow(1 - p, 4);
        el.textContent = (to * e).toFixed(dec);
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  // live-ish numbers
  const onlineEl = $('#onlineCount');
  let online = 4812;
  setInterval(() => { online = clamp(online + Math.round((Math.random() - .45) * 14), 4700, 5200); onlineEl.textContent = fmt(online); }, 2600);

  // status check countdown (5-minute cycle)
  const nextEls = [$('#nextCheck'), $('#nextCheck2')].filter(Boolean);
  const lastCheckEl = $('#lastCheck'), lastCheck2 = $('#lastCheck2');
  const cycle = 300;
  let left = 299, sinceMin = 3;
  setInterval(() => {
    left--;
    if (left < 0) { left = cycle - 1; sinceMin = 0; }
    if (left % 60 === 59 && left !== cycle - 1) sinceMin++;
    const txt = `${pad(Math.floor(left / 60))}:${pad(left % 60)}`;
    nextEls.forEach(n => n.textContent = txt);
    if (lastCheckEl) lastCheckEl.innerHTML = sinceMin === 0 ? 'now' : `${sinceMin}<small>m</small>`;
    if (lastCheck2) lastCheck2.textContent = sinceMin === 0 ? '<1m' : `${sinceMin}m`;
  }, 1000);

  // tapes
  const star4 = '<svg viewBox="0 0 14 14"><path d="M7 0l1.6 5.4L14 7l-5.4 1.6L7 14l-1.6-5.4L0 7l5.4-1.6z"/></svg>';
  $$('[data-tape]').forEach(t => {
    const parts = t.dataset.tape.split('✦').map(s => s.trim()).filter(Boolean);
    const h = parts.map(p => `${p}${star4}`).join('');
    const one = `<span>${h}${h}</span>`;
    t.innerHTML = one + one;
  });

  // magnetic buttons
  if (finePointer) $$('.magnetic').forEach(b => {
    b.addEventListener('pointermove', e => {
      const r = b.getBoundingClientRect();
      b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .18}px, ${(e.clientY - r.top - r.height / 2) * .28}px) skewX(var(--sk))`;
    });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  });

  /* ---------------- 05 · hero status panel + keys ---------------- */
  const menu = $('#menu');
  addEventListener('keydown', e => {
    const typing = e.target.matches('input, textarea, select');
    if (e.key === '/' && !typing) { e.preventDefault(); $('#q').focus(); return; }
    if (e.key === 'Escape' && lb.open) { closeLB(); return; }
    if (e.key === 'Escape' && openCard) { const c = openCard; closePop(c); $('[data-pop]', c).focus(); return; }
    if (lb.open) {
      if (e.key === 'ArrowRight') stepLB(1);
      if (e.key === 'ArrowLeft') stepLB(-1);
    }
  });

  menu.addEventListener('pointermove', e => {
    const r = menu.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    menu.style.setProperty('--ry', `${(px - .5) * 7}deg`);
    menu.style.setProperty('--rx', `${(.5 - py) * 6}deg`);
    menu.style.setProperty('--mx', `${px * 100}%`);
    menu.style.setProperty('--my', `${py * 100}%`);
  });
  menu.addEventListener('pointerleave', () => { menu.style.setProperty('--ry', '0deg'); menu.style.setProperty('--rx', '0deg'); });

  /* ---------------- 06 · header, progress, nav, reveal ---------------- */
  const hdr = $('#hdr'), progEl = $('#progress i');
  let lastY = scrollY;
  function onScroll() {
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    progEl.style.setProperty('--p', max > 0 ? y / max : 0);
    hdr.classList.toggle('is-scrolled', y > 40);
    hdr.classList.toggle('is-hidden', y > innerHeight && y > lastY + 4 && !document.body.classList.contains('nav-open'));
    if (y < lastY - 4) hdr.classList.remove('is-hidden');
    lastY = y;
  }
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // pause WebGL when hero is off screen
  new IntersectionObserver(([en]) => { heroVisible = en.isIntersecting; }, { threshold: 0 }).observe(hero);

  // active nav item
  const navLinks = $$('.nav a');
  const secs = navLinks.map(a => $(a.getAttribute('href'))).filter(Boolean);
  const navIO = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) navLinks.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === '#' + en.target.id));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  secs.forEach(s => navIO.observe(s));

  // reveal on scroll
  const revealSel = '.sec-head, .toolbar, .cheat, .kpi, .panel, .status-legend > div, .pick, .prose, .dossier, .why-card, .feat, .plan-step, .terminal, .err, .log-item, .faq-item, .promise, .final-inner, .ftr-top';
  const revealIO = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      revealIO.unobserve(en.target);
      if (en.target.classList.contains('terminal')) $$('.term-body li', en.target).forEach((li, i) => li.style.transitionDelay = `${.15 + i * .18}s`);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: .06 });
  if (!reduce) {
    $$(revealSel).forEach(el => {
      const sib = el.parentElement ? [...el.parentElement.children].filter(c => c.matches(revealSel)) : [];
      el.style.setProperty('--rd', `${Math.min(sib.indexOf(el), 6) * .07}s`);
      el.classList.add('rv');
      revealIO.observe(el);
    });
  } else $$('.terminal').forEach(t => t.classList.add('in'));

  // mobile nav
  const burger = $('#burger');
  burger.addEventListener('click', () => {
    const open = document.body.classList.toggle('nav-open');
    burger.setAttribute('aria-expanded', open);
  });
  $$('.mnav a').forEach(a => a.addEventListener('click', () => { document.body.classList.remove('nav-open'); burger.setAttribute('aria-expanded', false); }));

  /* ---------------- 07 · cheat listing ---------------- */
  const grid = $('#grid');
  const cards = $$('.cheat', grid);
  const chips = $$('.fchip');
  const sortBtns = $$('.sort button');
  const q = $('#q'), onlyOk = $('#onlyOk');
  const shownEl = $('#shown'), emptyEl = $('#empty');
  const state = { f: new Set(), sort: 'rec', q: '', ok: false };
  const dataOf = c => ({
    el: c,
    name: c.dataset.name.toLowerCase(),
    feats: c.dataset.features.split(' '),
    count: +c.dataset.nf,
    order: +c.dataset.order,
    updated: c.dataset.updated,
    status: c.dataset.status,
    text: c.textContent.toLowerCase().replace(/\s+/g, ' '),
  });
  const D = cards.map(dataOf);

  function apply(fromUser = true) {
    let n = 0;
    D.forEach(d => {
      const okF = [...state.f].every(f => d.feats.includes(f));
      const okQ = !state.q || d.text.includes(state.q);
      const okS = !state.ok || d.status === 'ok';
      const show = okF && okQ && okS;
      d.el.classList.toggle('is-hidden', !show);
      if (!show) closePop(d.el);
      $$('.cf-icons li', d.el).forEach(li => li.classList.toggle('is-hit', state.f.has(li.dataset.f)));
      if (show) n++;
    });
    const sorted = [...D].sort((a, b) => {
      if (state.sort === 'feat') return b.count - a.count || a.order - b.order;
      if (state.sort === 'upd') return b.updated.localeCompare(a.updated) || a.order - b.order;
      if (state.sort === 'az') return a.name.localeCompare(b.name);
      return a.order - b.order;
    });
    // FLIP animation for reordering
    const first = new Map(D.map(d => [d.el, d.el.getBoundingClientRect()]));
    sorted.forEach(d => grid.appendChild(d.el));
    if (fromUser && !reduce) D.forEach(d => {
      if (d.el.classList.contains('is-hidden')) return;
      const a = first.get(d.el), b = d.el.getBoundingClientRect();
      const dx = a.left - b.left, dy = a.top - b.top;
      if (!dx && !dy) return;
      d.el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
    shownEl.textContent = n;
    emptyEl.hidden = n > 0;
  }

  chips.forEach(ch => ch.addEventListener('click', () => {
    const f = ch.dataset.f;
    state.f.has(f) ? state.f.delete(f) : state.f.add(f);
    ch.setAttribute('aria-pressed', state.f.has(f));
    apply();
  }));
  sortBtns.forEach(b => b.addEventListener('click', () => {
    state.sort = b.dataset.sort;
    sortBtns.forEach(x => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-checked', x === b); });
    apply();
  }));
  let qT;
  q.addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(() => { state.q = q.value.trim().toLowerCase(); apply(false); }, 120); });
  onlyOk.addEventListener('change', () => { state.ok = onlyOk.checked; apply(); });
  function resetAll() {
    state.f.clear(); state.q = ''; state.ok = false; state.sort = 'rec';
    q.value = ''; onlyOk.checked = false;
    chips.forEach(c => c.setAttribute('aria-pressed', 'false'));
    sortBtns.forEach((x, i) => { x.classList.toggle('is-on', i === 0); x.setAttribute('aria-checked', i === 0); });
    apply();
  }
  $('#resetF').addEventListener('click', resetAll);
  $('#emptyReset').addEventListener('click', resetAll);

  // feature overlay on top of the card
  let openCard = null;
  function openPop(card) {
    if (openCard && openCard !== card) closePop(openCard);
    const pop = $('.cheat-pop', card), btn = $('[data-pop]', card);
    card.classList.add('pop-open');
    pop.removeAttribute('inert'); pop.setAttribute('aria-hidden', 'false');
    btn.setAttribute('aria-expanded', 'true');
    $('.pop-body', pop).scrollTop = 0;
    openCard = card;
    setTimeout(() => $('.pop-close', pop).focus({ preventScroll: true }), 60);
  }
  function closePop(card) {
    if (!card || !card.classList.contains('pop-open')) return;
    const pop = $('.cheat-pop', card);
    card.classList.remove('pop-open');
    pop.setAttribute('inert', ''); pop.setAttribute('aria-hidden', 'true');
    $('[data-pop]', card).setAttribute('aria-expanded', 'false');
    if (openCard === card) openCard = null;
  }
  grid.addEventListener('click', e => {
    const btn = e.target.closest('[data-pop]');
    if (btn) { const c = btn.closest('.cheat'); c.classList.contains('pop-open') ? closePop(c) : openPop(c); return; }
    const x = e.target.closest('.pop-close');
    if (x) { const c = x.closest('.cheat'); closePop(c); $('[data-pop]', c).focus({ preventScroll: true }); }
  });
  document.addEventListener('pointerdown', e => {
    if (openCard && !openCard.contains(e.target)) closePop(openCard);
  });

  // "Show cheats" from the features section
  $$('[data-filter]').forEach(b => b.addEventListener('click', () => {
    resetAll();
    const f = b.dataset.filter;
    state.f.add(f);
    const chip = chips.find(c => c.dataset.f === f);
    if (chip) chip.setAttribute('aria-pressed', 'true');
    apply(false);
    $('#cheats').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }));

  // flash card when jumping to it via #cheat-xxx links
  function flashFromHash() {
    const h = location.hash;
    if (!h.startsWith('#cheat-')) return;
    const c = $(h);
    if (!c) return;
    if (c.classList.contains('is-hidden')) resetAll();
    c.classList.remove('is-flash'); void c.offsetWidth; c.classList.add('is-flash');
  }
  addEventListener('hashchange', flashFromHash);

  /* ---------------- 08 · compare + risk list ---------------- */
  const cmp = $('.cmp');
  if (cmp) {
    cmp.addEventListener('pointerover', e => {
      const cell = e.target.closest('td, thead th');
      $$('.col-hi', cmp).forEach(c => c.classList.remove('col-hi'));
      if (!cell || cell.cellIndex === 0) return;
      const idx = cell.cellIndex;
      $$('tr', cmp).forEach(tr => tr.cells[idx] && tr.cells[idx].classList.add('col-hi'));
    });
    cmp.addEventListener('pointerleave', () => $$('.col-hi', cmp).forEach(c => c.classList.remove('col-hi')));
  }

  const riskList = $('#riskList');
  if (riskList) {
    const star = on => `<svg class="st${on ? ' on' : ''}" aria-hidden="true"><use href="#i-star"/></svg>`;
    riskList.innerHTML = [...D].sort((a, b) => (+a.el.dataset.risk) - (+b.el.dataset.risk) || a.order - b.order).map(d => {
      const r = +d.el.dataset.risk, slug = d.el.id.replace('cheat-', ''); const logo = d.el.querySelector('.cheat-logo');
      return `<li><img src="${logo ? logo.getAttribute('src') : ''}" alt="" width="28" height="28" loading="lazy"><a href="#cheat-${slug}">${d.el.dataset.name}</a><span class="risk" title="${r} of 3">${star(r > 0)}${star(r > 1)}${star(r > 2)}</span></li>`;
    }).join('');
  }

  /* ---------------- 09 · lightbox ---------------- */
  const lbEl = $('#lightbox'), lbImg = $('#lbImg'), lbCap = $('#lbCap');
  const lb = { open: false, i: 0, items: [], lastFocus: null };
  function openLB(i) {
    lb.items = $$('.cheat:not(.is-hidden) .cheat-shot');
    lb.i = clamp(i, 0, lb.items.length - 1);
    lb.lastFocus = document.activeElement;
    showLB();
    lbEl.hidden = false;
    requestAnimationFrame(() => lbEl.classList.add('is-open'));
    lb.open = true;
    document.documentElement.style.overflow = 'hidden';
    $('#lbClose').focus();
  }
  function showLB() {
    const b = lb.items[lb.i];
    lbImg.src = b.dataset.full;
    lbImg.alt = b.querySelector('img').alt;
    lbCap.innerHTML = `<span>${b.dataset.caption}</span><span>${pad(lb.i + 1)} / ${pad(lb.items.length)} · nex-tweaks.pages.dev</span>`;
  }
  function stepLB(d) { lb.i = (lb.i + d + lb.items.length) % lb.items.length; showLB(); }
  function closeLB() {
    lbEl.classList.remove('is-open');
    lb.open = false;
    document.documentElement.style.overflow = '';
    setTimeout(() => { lbEl.hidden = true; }, 350);
    if (lb.lastFocus) lb.lastFocus.focus();
  }
  grid.addEventListener('click', e => {
    const b = e.target.closest('.cheat-shot');
    if (!b) return;
    openLB($$('.cheat:not(.is-hidden) .cheat-shot').indexOf(b));
  });
  $('#lbClose').addEventListener('click', closeLB);
  $('#lbPrev').addEventListener('click', () => stepLB(-1));
  $('#lbNext').addEventListener('click', () => stepLB(1));
  lbEl.addEventListener('click', e => { if (e.target === lbEl) closeLB(); });

  /* ---------------- 10 · misc ---------------- */
  $('#toTop').addEventListener('click', () => scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }));
  // only one FAQ open at a time
  $$('.faq-item').forEach(d => d.addEventListener('toggle', () => {
    if (d.open) $$('.faq-item').forEach(o => { if (o !== d) o.open = false; });
  }));

  /* ---------------- boot ---------------- */
  apply(false);
  const glReady = initGL();
  const whenImg = () => imgReady ? (glReady && uploadTexture()) : setTimeout(whenImg, 40);
  whenImg();
  requestAnimationFrame(start);
  requestAnimationFrame(frame);
  if (location.hash) setTimeout(flashFromHash, 600);
})();
/* star raters + comment form */
document.querySelectorAll('[data-rater]').forEach(fs => {
  const stars = [...fs.querySelectorAll('.star')];
  const note = fs.parentElement.querySelector('[data-rater-note]');
  stars.forEach(s => s.addEventListener('click', e => {
    e.preventDefault();
    const val = +s.querySelector('input').value;
    stars.forEach(x => x.classList.toggle('is-on', +x.querySelector('input').value <= val));
    if (note) { note.textContent = `Thanks! Your ${val}-star rating was recorded.`; note.classList.add('is-ok'); }
    try { localStorage.setItem('rc_rate_' + fs.dataset.target, String(val)); } catch(e) {}
  }));
  // restore previous vote
  try {
    const v = +localStorage.getItem('rc_rate_' + fs.dataset.target);
    if (v) { stars.forEach(x => x.classList.toggle('is-on', +x.querySelector('input').value <= v));
             if (note) { note.textContent = `You voted ${v}★ earlier. Thanks!`; note.classList.add('is-ok'); } }
  } catch(e) {}
});
const cm = document.getElementById('cmform');
if (cm) cm.addEventListener('submit', e => {
  e.preventDefault();
  const st = document.getElementById('cmstatus');
  const bad = [...cm.querySelectorAll('[required]')].filter(f => f.type==='checkbox' ? !f.checked : !f.value.trim() || (f.type==='email' && !/^\S+@\S+\.\S+$/.test(f.value)));
  cm.querySelectorAll('.is-bad').forEach(f => f.classList.remove('is-bad'));
  if (bad.length) { bad.forEach(f => (f.closest('.fld, .fcheck') || f).classList.add('is-bad')); st.textContent='Please fill in the highlighted fields.'; st.dataset.state='err'; return; }
  st.textContent='Comment submitted — it will appear after moderation.'; st.dataset.state='ok'; cm.reset();
});
