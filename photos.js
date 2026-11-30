(() => {
  const strip = document.querySelector('.photo-strip');
  const track = strip.querySelector('.photo-track');
  const thumbnails = [...strip.querySelectorAll('a')];
  const controls = document.querySelector('.photo-gallery-controls');
  const dots = [...controls.querySelectorAll('.photo-dots i')];
  const pageButtons = [...controls.querySelectorAll('button')];
  const mobile = window.matchMedia('(width < 640px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const dialog = document.querySelector('.photo-viewer');
  const close = dialog.querySelector('.viewer-close');
  const previous = dialog.querySelector('.viewer-prev');
  const next = dialog.querySelector('.viewer-next');
  const stage = dialog.querySelector('.viewer-stage');
  const cardLayer = dialog.querySelector('.viewer-cards');
  const captionContent = dialog.querySelector('.viewer-caption-content');
  const caption = dialog.querySelector('.viewer-caption');
  const counter = dialog.querySelector('.viewer-counter');
  const wideViewer = window.matchMedia('(width >= 900px)');

  const pageSize = 5;
  let page = 0;
  let active = 0;
  let opener;
  let touchStart;
  let closing = false;
  let preloading = false;

  function showPage(index) {
    page = index;
    track.classList.toggle('second-page', page === 1);
    dots.forEach((dot, index) => dot.classList.toggle('current', index === page));
    pageButtons[0].setAttribute('aria-disabled', page === 0);
    pageButtons[1].setAttribute('aria-disabled', page === 1);
    thumbnails.forEach((link, index) => {
      link.tabIndex = mobile.matches || Math.floor(index / pageSize) === page ? 0 : -1;
    });
  }

  function updateMobilePagination() {
    if (!mobile.matches) return;
    const secondPage = thumbnails[pageSize].offsetLeft - thumbnails[0].offsetLeft;
    showPage(Number(strip.scrollLeft >= secondPage - thumbnails[0].offsetWidth / 2));
  }

  pageButtons.forEach((button, index) => {
    button.addEventListener('click', () => showPage(index));
  });
  strip.addEventListener('scroll', updateMobilePagination, { passive: true });
  window.addEventListener('resize', updateMobilePagination);
  mobile.addEventListener('change', () => {
    if (mobile.matches) {
      const start = thumbnails[page * pageSize].offsetLeft - thumbnails[0].offsetLeft;
      strip.scrollTo({ left: start, behavior: 'instant' });
    } else {
      strip.scrollTo({ left: 0, behavior: 'instant' });
    }
    showPage(page);
  });
  strip.classList.add('is-paged');
  controls.hidden = false;
  showPage(0);

  if (typeof dialog.showModal !== 'function') return;

  const cards = thumbnails.map((link, index) => {
    const thumbnail = link.querySelector('img');
    const description = thumbnail.alt;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'viewer-card';
    card.setAttribute('aria-label', `View photo ${index + 1}: ${description}`);
    card.style.setProperty('--photo-thumb', `url("${thumbnail.src}")`);
    card.tabIndex = -1;
    card.addEventListener('click', () => showPhoto(index));

    const photo = document.createElement('img');
    photo.alt = '';
    photo.width = 900;
    photo.height = 1600;
    photo.decoding = 'async';
    photo.dataset.src = link.href;
    card.append(photo);
    return { card, description, photo, ready: null };
  });
  cardLayer.append(...cards.map(({ card }) => card));

  function loadPhoto(entry, priority) {
    const { photo } = entry;
    photo.fetchPriority = priority;
    if (entry.ready) return entry.ready;

    entry.ready = new Promise((resolve) => {
      const finish = () => {
        if (photo.naturalWidth) photo.classList.add('is-loaded');
        photo.onload = photo.onerror = null;
        resolve();
      };
      photo.onload = photo.onerror = finish;
      photo.src = photo.dataset.src;
    });
    return entry.ready;
  }

  async function preloadNext() {
    if (!dialog.open || closing || preloading || !cards[active].photo.complete) return;

    // Rebuild the order around the current card after every background request.
    const nearToFar = cards
      .map((entry, index) => ({ entry, distance: Math.abs(index - active) }))
      .filter(({ entry }) => !entry.ready)
      .sort((a, b) => a.distance - b.distance);
    const nextEntry = nearToFar[0]?.entry;
    if (!nextEntry) return;

    preloading = true;
    await loadPhoto(nextEntry, 'low');
    preloading = false;
    preloadNext();
  }

  // Each entry is the distance in card widths, scale, opacity, and stacking order.
  const desktopSlots = [
    { name: 'active', distance: 0, scale: 1, opacity: 1, order: 10 },
    { name: 'near', distance: .98, scale: .62, opacity: .42, order: 5 },
    { name: 'outer', distance: 1.62, scale: .54, opacity: .22, order: 3 },
    { name: 'offstage', distance: 2.25, scale: .45, opacity: 0, order: 1 },
  ];

  function positionCards() {
    if (!dialog.open) return;
    const width = cards[active].card.offsetWidth || 340;
    stage.style.setProperty('--viewer-arrow-offset', `${width / 2 + 28}px`);

    cards.forEach(({ card }, index) => {
      const offset = index - active;
      const desktop = wideViewer.matches;
      const slot = desktopSlots[Math.min(Math.abs(offset), desktopSlots.length - 1)];
      const centered = offset === 0;
      const preview = desktop && (slot.name === 'near' || slot.name === 'outer');
      const distance = desktop ? Math.sign(offset) * slot.distance : offset * 1.05;

      card.dataset.slot = centered || desktop ? slot.name : 'offstage';
      card.style.setProperty('--card-x', `${distance * width}px`);
      card.style.setProperty('--card-scale', centered || desktop ? slot.scale : .9);
      card.style.setProperty('--card-opacity', centered || desktop ? slot.opacity : 0);
      card.style.setProperty('--card-order', centered || desktop ? slot.order : 1);

      if (card === document.activeElement && !preview) close.focus({ preventScroll: true });
      card.tabIndex = preview ? 0 : -1;
      card.setAttribute('aria-hidden', String(!centered && !preview));
      if (centered) card.setAttribute('aria-current', 'true');
      else card.removeAttribute('aria-current');
    });
  }

  function updateCaption(index) {
    const animate = dialog.open && !reducedMotion.matches;
    captionContent.parentElement.querySelector('.viewer-caption-outgoing')?.remove();
    captionContent.getAnimations().forEach((animation) => animation.cancel());
    if (animate) {
      const outgoing = captionContent.cloneNode(true);
      outgoing.classList.add('viewer-caption-outgoing');
      outgoing.removeAttribute('aria-live');
      outgoing.setAttribute('aria-hidden', 'true');
      captionContent.after(outgoing);
      outgoing.animate([{ opacity: 1 }, { opacity: 0 }], 200).finished
        .then(() => outgoing.remove(), () => outgoing.remove());
    }

    caption.textContent = cards[index].description;
    counter.textContent = `${index + 1} / ${cards.length}`;
    if (animate) captionContent.animate([{ opacity: 0 }, { opacity: 1 }], 200);
  }

  function showPhoto(index) {
    if (closing || index < 0 || index >= cards.length || (dialog.open && index === active)) return;
    if (index !== active) cards[active].photo.fetchPriority = 'low';
    active = index;
    loadPhoto(cards[index], 'high').then(preloadNext);
    updateCaption(index);
    previous.setAttribute('aria-disabled', index === 0);
    next.setAttribute('aria-disabled', index === cards.length - 1);
    positionCards();
  }

  window.addEventListener('resize', positionCards);

  thumbnails.forEach((link, index) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      showPhoto(index);
      dialog.showModal();
      positionCards();
      requestAnimationFrame(() => {
        if (!dialog.open || closing) return;
        // Resolve the initial opacity before starting the transition.
        getComputedStyle(dialog).opacity;
        dialog.classList.add('is-visible');
      });
    });
  });

  async function closeViewer() {
    if (closing) return;
    closing = true;
    dialog.classList.remove('is-visible');
    await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished));
    dialog.close();
  }

  previous.addEventListener('click', () => showPhoto(active - 1));
  next.addEventListener('click', () => showPhoto(active + 1));
  close.addEventListener('click', closeViewer);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeViewer();
  });
  dialog.addEventListener('close', () => {
    closing = false;
    touchStart = undefined;
    opener?.focus({ preventScroll: true });
  });
  dialog.addEventListener('click', (event) => {
    if (!event.target.closest('button, .viewer-meta')) closeViewer();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    showPhoto(active + (event.key === 'ArrowLeft' ? -1 : 1));
  });

  dialog.addEventListener('touchstart', (event) => {
    touchStart = event.touches.length === 1 ? event.touches[0] : undefined;
  }, { passive: true });
  dialog.addEventListener('touchcancel', () => { touchStart = undefined; });
  dialog.addEventListener('touchend', (event) => {
    if (!touchStart) return;
    const end = event.changedTouches[0];
    const x = end.clientX - touchStart.clientX;
    const y = end.clientY - touchStart.clientY;
    touchStart = undefined;
    if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.4) showPhoto(active + (x < 0 ? 1 : -1));
  }, { passive: true });
})();
