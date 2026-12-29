/* ==========================================================================
   roll-gallery.js — projects as framed prints on one line running into depth.
   Shows every project in window.GALLERY_PROJECTS (gallery-data.js).

   The page scroll position is the only state: scrolling, swiping, dragging
   sideways, the arrow keys and the project list all move the page, and the
   prints follow. Prints show `thumb`; the original `image` loads only in the
   detail view.
   ========================================================================== */
(() => {
  const byId = id => document.getElementById(id);
  const section = byId('gallery'), stage = byId('rollStage'), track = byId('rollTrack');
  if (!section || !stage || !track) return;

  // One project = one card: a repeated id, title or main image is skipped.
  const seen = new Set();
  const projects = (window.GALLERY_PROJECTS || []).filter(project => {
    const keys = ['id:' + project.id, 'title:' + project.title.trim().toLowerCase(), 'image:' + project.image];
    const repeated = keys.find(key => seen.has(key));
    if (repeated) console.warn(`gallery-data.js: "${project.title}" skipped, already listed (${repeated})`);
    else keys.forEach(key => seen.add(key));
    return !repeated;
  });
  const count = projects.length;
  if (!count) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const mix = (from, to, amount) => from + (to - from) * amount;

  /* ---------- STEP 1: one framed print per project ---------- */
  const cards = projects.map(project => {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'roll-card';
    element.dataset.project = project.id;
    element.setAttribute('aria-label', project.title);
    element.tabIndex = -1;                       // the stage itself takes the keys

    const image = document.createElement('img');
    image.src = project.thumb || project.image;
    image.alt = project.imageAlt || '';
    image.draggable = false;

    const edge = document.createElement('span'); // visible thickness of the print
    edge.className = 'roll-edge';

    element.append(image, edge);
    track.appendChild(element);
    const card = { element, image, ratio: 1.414 };
    const measure = () => {
      if (!image.naturalWidth) return;
      card.ratio = clamp(image.naturalWidth / image.naturalHeight, 0.66, 2.1);
      layout();
    };
    image.addEventListener('load', measure);
    return card;
  });

  /* ---------- STEP 2: layout, in pixels, from the stage size ---------- */
  let view = null;

  function layout() {
    const width = stage.clientWidth, height = stage.clientHeight;
    const narrow = width < 700, medium = !narrow && width < 1100;
    const print = narrow ? { width: width * 0.84, height: height * 0.42 }
                : medium ? { width: width * 0.68, height: height * 0.46 }
                         : { width: Math.min(width * 0.52, height * 0.9), height: height * 0.64 };
    view = {
      width, height, narrow,
      left: width * (narrow ? 0.075 : medium ? 0.2 : 0.39),       // left edge of the front print
      ground: height * (narrow ? 0.83 : 0.87),                    // line the prints stand on
      stepX: width * (narrow ? 0.13 : 0.1),
      stepZ: narrow ? 270 : 380,
      depth: narrow ? 1000 : 1500,                                // CSS perspective
      originX: width * 0.78,
      originY: -height * 0.25
    };
    const area = print.width * print.width / 1.414;               // equal area, own proportions
    cards.forEach(card => {
      let w = Math.min(print.width, Math.sqrt(area * card.ratio));
      let h = w / card.ratio;
      if (h > print.height) { h = print.height; w = h * card.ratio; }
      card.width = w;
      card.element.style.width = w + 'px';
      card.element.style.height = h + 'px';
      card.element.style.top = view.ground - h + 'px';
    });
    stage.style.perspective = view.depth + 'px';
    requestRender();
  }

  /* ---------- STEP 3: scroll position → project position (0 … count-1) ---------- */
  const scrollLength = () => Math.max(1, section.offsetHeight - stage.offsetHeight);
  const sectionTop = () => section.getBoundingClientRect().top + scrollY;
  const scrollForIndex = index => sectionTop() + scrollLength() * index / Math.max(1, count - 1);

  function targetPosition() {
    const raw = clamp((scrollY - sectionTop()) / scrollLength(), 0, 1) * (count - 1);
    // Ease between whole numbers, so each project rests in front for a moment.
    const whole = Math.floor(raw), part = raw - whole;
    return whole + part * part * (3 - 2 * part);
  }

  /* ---------- STEP 4: draw; the loop stops as soon as nothing moves ---------- */
  let position = 0, frame = 0, front = -1;
  let tilt = 0, tiltTarget = 0, lastTime = 0;

  function requestRender() { if (!frame && view) frame = requestAnimationFrame(render); }

  function render(time) {
    frame = 0;
    // Ease by elapsed time, so slow devices do not lag behind the scroll.
    const elapsed = clamp(time - lastTime, 8, 100) / 1000;
    lastTime = time;
    const target = targetPosition();
    position = reducedMotion ? target : mix(position, target, 1 - Math.exp(-9 * elapsed));
    tilt = mix(tilt, tiltTarget, 1 - Math.exp(-5 * elapsed));
    const settled = Math.abs(target - position) < 0.001 && Math.abs(tiltTarget - tilt) < 0.2;
    if (settled) position = target;

    stage.style.perspectiveOrigin = `${view.originX + tilt}px ${view.originY}px`;

    cards.forEach((card, index) => {
      // The line ends with the last project; passed prints do not come back.
      const place = index - position;
      const ahead = clamp(place, 0, 1), passed = clamp(-place, 0, 1.4);

      const x = view.left + Math.max(0, place) * view.stepX - passed * (card.width * 0.98 + view.width * 0.05);
      const z = -Math.max(0, place) * view.stepZ - ahead * 60 + passed * 170;
      const y = passed * view.height * 0.2;                       // a passed print sinks out of view
      const turn = -mix(9, 27, Math.max(ahead, Math.min(1, passed)));
      const far = 6.2;
      const visible = Math.min(clamp((1.4 - passed) / 0.4, 0, 1), clamp(far + 0.8 - place, 0, 1));

      const style = card.element.style;
      style.transform = `translate3d(${x}px,${y}px,${z}px) rotateY(${turn}deg)`;
      style.opacity = visible;
      style.visibility = visible < 0.01 ? 'hidden' : 'visible';
      card.image.style.filter = `brightness(${mix(1, 0.5, clamp(passed * 1.2 + Math.max(0, place) / 4 + ahead * 0.1, 0, 1))})`;
    });

    const nearest = clamp(Math.round(position), 0, count - 1);
    if (nearest !== front) showCaption(nearest);
    if (!settled) requestRender();
  }

  /* ---------- STEP 5: caption of the front project ---------- */
  const caption = byId('rollCaption');
  const two = number => String(number).padStart(2, '0');

  // A GIF replaces the still print once its project is nearly in front, so it
  // costs nothing on page load. Reduced motion keeps the still image.
  function animateNearby(index) {
    projects.forEach((project, i) => {
      if (!project.animateCard || reducedMotion || i < index || i > index + 1) return;
      project.animateCard = false;               // once is enough
      const gif = new Image();
      gif.addEventListener('load', () => { cards[i].image.src = project.image; });
      gif.src = project.image;
    });
  }

  function showCaption(index) {
    front = index;
    const project = projects[index];
    animateNearby(index);
    byId('rollKicker').textContent = project.kicker;
    byId('rollTitle').textContent = project.title;
    byId('rollCount').textContent = `${two(index + 1)} / ${two(count)}`;
    cards.forEach((card, i) => card.element.classList.toggle('is-active', i === index));
    if (!reducedMotion && caption.animate) {
      caption.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
        { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
  }

  /* ---------- STEP 6: controls ---------- */
  function goTo(index) {
    scrollTo({ top: scrollForIndex(clamp(index, 0, count - 1)), behavior: reducedMotion ? 'auto' : 'smooth' });
  }

  let drag = null, suppressClick = false;
  stage.addEventListener('pointerdown', event => {
    if (event.button) return;
    suppressClick = false;
    drag = { x: event.clientX, scroll: scrollY, moved: false };
  });
  addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' && !drag && view && !view.narrow && !reducedMotion) {
      tiltTarget = (event.clientX / view.width - 0.5) * 90;
      if (scrollY < sectionTop() + section.offsetHeight) requestRender();
    }
    if (!drag) return;
    const moved = event.clientX - drag.x;
    if (!drag.moved && Math.abs(moved) < 8) return;
    drag.moved = true;
    const perProject = view.width * (view.narrow ? 0.45 : 0.22);   // drag distance per project
    const wanted = drag.scroll - moved / perProject * scrollLength() / Math.max(1, count - 1);
    scrollTo({ top: clamp(wanted, sectionTop(), sectionTop() + scrollLength()), behavior: 'instant' });
  });
  const endDrag = () => {
    if (drag && drag.moved) { suppressClick = true; goTo(Math.round(targetPosition())); }
    drag = null;
  };
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', () => { drag = null; });     // the browser took over: vertical scroll

  stage.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight') { event.preventDefault(); goTo(front + 1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(front - 1); }
    if (event.key === 'Enter' && event.target === stage) openDetail(projects[front], cards[front].image);
  });
  stage.addEventListener('click', event => {
    if (suppressClick) { suppressClick = false; return; }
    const element = event.target.closest('.roll-card');
    const index = cards.findIndex(card => card.element === element);
    if (index >= 0) openDetail(projects[index], cards[index].image);
  });
  byId('rollOpen').addEventListener('click', () => openDetail(projects[front], cards[front].image));

  addEventListener('scroll', () => {
    document.body.classList.toggle('is-past-gallery', scrollY > sectionTop() + scrollLength() + 40);
    requestRender();
  }, { passive: true });
  new ResizeObserver(layout).observe(stage);

  /* ---------- STEP 7: detail view ---------- */
  const detail = byId('rollDetail'), detailFrame = byId('rollDetailFrame');
  const detailImage = byId('rollDetailImage'), altButton = byId('rollDetailAlt');
  let current = null, showingAlt = false, returnFocus = null, transition = null;

  function loadOriginal(source, placeholder) {
    // The thumbnail stays behind the original until that has arrived.
    detailFrame.style.backgroundImage = placeholder ? `url("${placeholder}")` : 'none';
    detailFrame.classList.add('is-loading');
    detailImage.src = source;
  }
  detailImage.addEventListener('load', () => {
    detailFrame.classList.remove('is-loading');
    detailFrame.style.backgroundImage = 'none';
  });
  detailImage.addEventListener('error', () => detailFrame.classList.remove('is-loading'));

  function linkLabel(url) {
    if (/^images\//.test(url)) return 'Open full image ↗';
    if (/^https:\/\/github\.com\/[^/]+\/?$/.test(url)) return 'GitHub profile ↗';
    return 'View repository ↗';
  }

  // Longer text of a project (`details`), below the buttons of the detail view.
  const detailMore = document.createElement('div');
  detailMore.className = 'roll-detail-more';
  detail.querySelector('.roll-detail-copy').append(detailMore);

  function fillDetails(sections = []) {
    detail.classList.toggle('has-details', sections.length > 0);
    detailMore.replaceChildren(...sections.flatMap(({ heading, text }) => {
      const title = document.createElement('h3'), body = document.createElement('p');
      title.textContent = heading;
      body.textContent = text;
      return [title, body];
    }));
  }

  function fillDetail(project) {
    current = project;
    showingAlt = false;
    detailImage.alt = project.imageAlt || project.title;
    loadOriginal(project.image, project.poster || project.thumb);
    byId('rollDetailKicker').textContent = project.category;
    byId('rollDetailTitle').textContent = project.title;
    byId('rollDetailDescription').textContent = project.description;
    byId('rollDetailTools').textContent = project.tools || '';
    byId('rollDetailTools').hidden = !project.tools;
    fillDetails(project.details);
    const link = byId('rollDetailLink');
    link.hidden = !project.link;
    if (project.link) { link.href = project.link; link.textContent = project.linkText || linkLabel(project.link); }
    altButton.hidden = !project.alt;
    if (project.alt) altButton.textContent = project.alt.label;
    detail.scrollTop = 0;
  }

  function openDetail(project, fromImage) {
    if (!project) return;
    returnFocus = document.activeElement;
    const show = () => {
      if (fromImage) fromImage.style.viewTransitionName = '';
      detailFrame.style.viewTransitionName = 'project-image';
      fillDetail(project);
      detail.classList.add('is-open');
      detail.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    };
    const ready = () => { detailFrame.style.viewTransitionName = ''; byId('rollDetailClose').focus({ preventScroll: true }); };

    // Where supported, the clicked print grows into the detail image.
    // Only one can run at a time, so a second click meanwhile opens directly.
    if (document.startViewTransition && fromImage && !reducedMotion && !transition && !document.hidden) {
      fromImage.style.viewTransitionName = 'project-image';
      transition = document.startViewTransition(show);
      transition.finished.finally(() => { transition = null; ready(); });
    } else { show(); ready(); }
  }

  function closeDetail() {
    if (!detail.classList.contains('is-open')) return;
    detail.classList.remove('is-open');
    detail.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    detailImage.removeAttribute('src');          // stops an unfinished download
    if (returnFocus) returnFocus.focus({ preventScroll: true });
  }

  function step(by) {
    const index = projects.indexOf(current);
    fillDetail(projects[(index + by + count) % count]);
  }

  altButton.addEventListener('click', () => {
    if (current.alt.modal) { openEnergyModal(); return; }        // defined in javascript.js
    showingAlt = !showingAlt;
    loadOriginal(showingAlt ? current.alt.image : current.image, showingAlt ? '' : current.thumb);
    detailImage.alt = (showingAlt ? current.alt.imageAlt : current.imageAlt) || current.title;
    altButton.textContent = showingAlt ? '← Back to overview' : current.alt.label;
  });
  byId('rollPrev').addEventListener('click', () => step(-1));
  byId('rollNext').addEventListener('click', () => step(1));
  byId('rollDetailClose').addEventListener('click', closeDetail);
  document.addEventListener('keydown', event => {
    if (!detail.classList.contains('is-open')) return;
    const energy = byId('energyModal');          // lies on top and handles its own keys
    if (energy && energy.style.display === 'flex') return;
    if (event.key === 'Escape') closeDetail();
    if (event.key === 'ArrowRight') step(1);
    if (event.key === 'ArrowLeft') step(-1);
    if (event.key === 'Tab') {                   // keep the focus inside the dialog
      const items = [...detail.querySelectorAll('a, button')].filter(item => !item.hidden);
      const edge = event.shiftKey ? items[0] : items[items.length - 1];
      if (document.activeElement === edge) {
        event.preventDefault();
        (event.shiftKey ? items[items.length - 1] : items[0]).focus();
      }
    }
  });

  /* ---------- STEP 8: list of all projects ---------- */
  const index = byId('rollIndex');
  if (index) {
    projects.forEach((project, i) => {
      const item = document.createElement('li'), button = document.createElement('button');
      const number = document.createElement('span'), title = document.createElement('strong'), kicker = document.createElement('small');
      number.textContent = two(i + 1);
      title.textContent = project.title;
      kicker.textContent = project.kicker;
      button.type = 'button';
      button.append(number, title, kicker);
      button.addEventListener('click', () => { closeIndex(); goTo(i); });
      item.append(button);
      byId('rollIndexList').append(item);
    });
    const closeIndex = () => { document.body.style.overflow = ''; index.close(); };
    byId('rollIndexOpen').addEventListener('click', () => {
      document.body.style.overflow = 'hidden';
      index.showModal();
      index.querySelectorAll('li button')[front].focus();
    });
    byId('rollIndexClose').addEventListener('click', closeIndex);
    index.addEventListener('cancel', () => { document.body.style.overflow = ''; });   // Esc
  }

  /* ---------- STEP 9: mark the current section in the navigation ---------- */
  const links = [...document.querySelectorAll('.site-nav a[href^="#"]')];
  let currentHash = '', atEnd = false;
  function markCurrent() {
    const hash = atEnd ? '#contact' : currentHash;
    links.forEach(link => {
      if (link.hash === hash) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }
  const watcher = new IntersectionObserver(entries => {
    entries.forEach(entry => { if (entry.isIntersecting) currentHash = '#' + entry.target.id; });
    markCurrent();
  }, { rootMargin: '-45% 0px -50% 0px' });
  // Contact is short: on tall screens the page ends before it reaches the middle
  const footer = document.querySelector('body > footer');
  if (footer) new IntersectionObserver(entries => {
    atEnd = entries[entries.length - 1].intersectionRatio >= .9;
    markCurrent();
  }, { threshold: [0, .9] }).observe(footer);
  links.forEach(link => { const target = document.querySelector(link.hash); if (target) watcher.observe(target); });

  /* ---------- STEP 10: start ---------- */
  section.style.setProperty('--steps', count - 1);
  layout();
  cards.forEach(card => { if (card.image.complete) card.image.dispatchEvent(new Event('load')); });
})();
