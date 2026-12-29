(() => {
  const intro = document.getElementById('matrixIntro');
  const canvas = document.getElementById('matrixRain');
  const enter = document.getElementById('matrixEnter');
  if (!intro || !canvas || !enter) return;

  // Play the matrix intro on a fresh visit or reload, but not when coming
  // here from another page of this site.
  const navigation = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
  let cameFromOwnPage = false;
  try {
    cameFromOwnPage = !!document.referrer && new URL(document.referrer).origin === location.origin
      && !!navigation && navigation.type === 'navigate';
  } catch (error) { /* ignore */ }
  if (cameFromOwnPage) { intro.remove(); return; }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const glyphs = '01アイウエオカキクケコサシスセソタチツテトナニヌネノ<>/{}[];:+-*=%#';
  let width = 0, height = 0, columns = [], fontSize = 15, raf = 0, finished = false;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth; height = window.innerHeight;
    canvas.width = Math.floor(width * dpr); canvas.height = Math.floor(height * dpr);
    canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fontSize = width < 600 ? 12 : 15;
    columns = Array.from({ length: Math.ceil(width / fontSize) }, () => Math.random() * (height / fontSize));
    ctx.fillStyle = '#020603'; ctx.fillRect(0, 0, width, height);
  }

  function draw() {
    if (finished) return;
    ctx.fillStyle = 'rgba(2, 6, 3, 0.085)'; ctx.fillRect(0, 0, width, height);
    ctx.font = fontSize + 'px monospace';
    for (let i = 0; i < columns.length; i++) {
      const char = glyphs[Math.floor(Math.random() * glyphs.length)];
      const x = i * fontSize, y = columns[i] * fontSize;
      ctx.fillStyle = Math.random() > 0.975 ? '#d9ffd2' : (Math.random() > 0.82 ? '#78ff70' : '#18c83e');
      ctx.fillText(char, x, y);
      if (y > height && Math.random() > 0.975) columns[i] = 0;
      else columns[i] += 0.45 + Math.random() * 0.55;
    }
    raf = requestAnimationFrame(draw);
  }

  // Terminal-style reveal. Every letter holds its place from the start, so the
  // centred headline never shifts while it is being typed.
  const headline = document.getElementById('matrixHeadline');
  let typing = 0;
  function typeHeadline() {
    const letters = [];
    const words = headline.textContent.trim().split(/\s+/).map((word) => {
      const group = document.createElement('span');
      group.className = 'matrix-word';
      group.setAttribute('aria-hidden', 'true');
      for (const char of word) {
        const letter = document.createElement('span');
        letter.className = 'matrix-letter';
        letter.textContent = char;
        group.append(letter);
        letters.push(letter);
      }
      return group;
    });
    headline.replaceChildren(...words.flatMap((word, i) => (i ? [' ', word] : [word])));
    let shown = 0;
    const next = () => {
      if (shown) letters[shown - 1].classList.remove('is-cursor');
      letters[shown].classList.add('is-typed', 'is-cursor');
      shown += 1;
      if (shown < letters.length) typing = window.setTimeout(next, 35 + Math.random() * 30);
      else intro.classList.add('is-revealed');
    };
    intro.classList.add('is-typing');
    typing = window.setTimeout(next, 300);
  }

  function closeIntro() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(typing);
    document.body.style.overflow = '';
    intro.classList.add('is-leaving');
    window.setTimeout(() => intro.remove(), 900);
  }

  document.body.style.overflow = 'hidden';
  enter.focus({ preventScroll: true });
  resize();
  if (headline && !reducedMotion) typeHeadline();
  if (!reducedMotion) draw();
  else {
    ctx.fillStyle = '#020603'; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#18c83e'; ctx.font = '15px monospace';
    for (let i = 0; i < 160; i++) ctx.fillText(glyphs[Math.floor(Math.random() * glyphs.length)], Math.random() * width, Math.random() * height);
  }
  window.addEventListener('resize', resize, { passive: true });
  enter.addEventListener('click', closeIntro);
  window.setTimeout(closeIntro, reducedMotion ? (headline ? 2400 : 900) : 3400);
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeIntro(); });
})();
