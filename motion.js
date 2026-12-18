/* Subtle scroll motion: progress line, reveal-on-scroll, gentle image parallax,
   word-by-word text fill and number count-up. Configured per page through data
   attributes on the <script> tag. Everything is skipped (except the progress
   line) when the visitor prefers reduced motion, and content stays visible
   if this script never runs. */
(() => {
  const cfg = document.currentScript.dataset;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const accent = cfg.accent || '#20352b';
  const $$ = (sel) => (sel ? [...document.querySelectorAll(sel)] : []);

  const css = `
  .scroll-progress{position:fixed;top:0;left:0;right:0;height:2px;z-index:1000;pointer-events:none}
  .scroll-progress i{display:block;height:100%;background:${accent};transform-origin:0 50%;transform:scaleX(0)}
  .scroll-progress b{position:absolute;top:-6px;left:0;width:14px;height:14px;margin-left:-7px;opacity:0;transition:opacity .3s}
  .scroll-progress.on b{opacity:1}
  .motion .reveal{opacity:0;transform:translateY(22px);transition:opacity .9s ease,transform .9s cubic-bezier(.2,.7,.2,1);transition-delay:var(--d,0ms)}
  .motion .reveal.in{opacity:1;transform:none}
  .motion .fill-word{opacity:.22;transition:opacity .35s ease}
  .motion .fill-word.lit{opacity:1}`;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);

  // Progress line (optionally with a small rolling volleyball at its tip)
  const bar = document.createElement('div');
  bar.className = 'scroll-progress';
  bar.setAttribute('aria-hidden', 'true');
  const line = document.createElement('i');
  bar.append(line);
  let ball = null;
  if (cfg.ball !== undefined && !reduce) {
    ball = document.createElement('b');
    ball.innerHTML = `<svg viewBox="0 0 20 20" width="14" height="14"><circle cx="10" cy="10" r="9" fill="#fff" stroke="${accent}" stroke-width="1.6"/><path d="M10 1c-2 5-1 10 4 13M1.6 8c5-1 9 1 11 6M4 17c3-3 9-5 15-3" fill="none" stroke="${accent}" stroke-width="1.3"/></svg>`;
    bar.append(ball);
  }
  document.body.append(bar);

  if (reduce) {
    const upd = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      line.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    };
    addEventListener('scroll', upd, { passive: true });
    upd();
    return;
  }

  document.documentElement.classList.add('motion');

  // Reveal on scroll, with a small stagger between siblings
  const revealEls = $$(cfg.reveal);
  revealEls.forEach((el) => {
    el.classList.add('reveal');
    const sibs = [...el.parentElement.children].filter((c) => revealEls.includes(c));
    el.style.setProperty('--d', `${Math.min(sibs.indexOf(el), 4) * 90}ms`);
  });
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  revealEls.forEach((el) => io.observe(el));

  // Count-up numbers (first number in the element's first text node)
  const countIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      countIO.unobserve(e.target);
      const node = [...e.target.childNodes].find((n) => n.nodeType === 3 && /\d/.test(n.textContent));
      if (!node) return;
      const m = node.textContent.match(/\d+(\.\d+)?/);
      const target = parseFloat(m[0]);
      const dec = m[1] ? m[1].length - 1 : 0;
      const [pre, post] = [node.textContent.slice(0, m.index), node.textContent.slice(m.index + m[0].length)];
      const t0 = performance.now(), dur = 1300;
      const step = (t) => {
        const k = Math.min((t - t0) / dur, 1), ease = 1 - Math.pow(1 - k, 3);
        node.textContent = pre + (target * ease).toFixed(dec) + post;
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }, { threshold: 0.6 });
  $$(cfg.count).forEach((el) => countIO.observe(el));

  // Word-by-word fill: split text nodes into word spans, light them as the block scrolls through
  const fills = $$(cfg.fill).map((el) => {
    const words = [];
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3 && n.textContent.trim()) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part.trim()) { frag.append(part); return; }
            const s = document.createElement('x-w');
            s.className = 'fill-word';
            s.textContent = part;
            words.push(s);
            frag.append(s);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el);
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    return { el, words };
  });

  // Gentle parallax on images (uses the separate `translate`/`scale` properties
  // so it never fights hover transforms)
  const par = $$(cfg.parallax);
  par.forEach((img) => {
    img.parentElement.style.overflow = 'hidden';
    img.style.scale = '1.08';
    img.style.willChange = 'translate';
  });

  let ticking = false;
  const frame = () => {
    ticking = false;
    const vh = innerHeight;
    const max = document.documentElement.scrollHeight - vh;
    const p = max > 0 ? Math.min(Math.max(scrollY / max, 0), 1) : 0;
    line.style.transform = `scaleX(${p})`;
    if (ball) {
      const x = 7 + p * (innerWidth - 14);
      ball.style.transform = `translateX(${x}px) rotate(${x * 1.6}deg)`;
      bar.classList.toggle('on', scrollY > 40);
    }
    par.forEach((img) => {
      const r = img.parentElement.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh || !r.height) return;
      const offset = (r.top + r.height / 2 - vh / 2) / vh; // -1 .. 1
      img.style.translate = `0 ${(offset * -r.height * 0.06).toFixed(1)}px`;
    });
    fills.forEach(({ el, words }) => {
      const r = el.getBoundingClientRect();
      const k = Math.min(Math.max((vh * 0.88 - r.top) / (vh * 0.5), 0), 1);
      const lit = Math.round(k * words.length);
      words.forEach((w, i) => w.classList.toggle('lit', i < lit));
    });
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  frame();
})();
