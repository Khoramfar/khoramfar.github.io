const links = [...document.querySelectorAll('nav a[href^="#"]')];
const sections = links.map((link) => document.querySelector(link.hash));
let pending = false;

function updateNavigation() {
  const threshold = Math.min(window.innerHeight * 0.25, 144);
  let active = 0;
  sections.forEach((section, index) => {
    if (section.getBoundingClientRect().top <= threshold) active = index;
  });

  const page = document.documentElement;
  if (window.scrollY < 1) {
    active = 0;
  } else if (page.scrollHeight - window.innerHeight - window.scrollY < 3) {
    const last = sections.length - 1;
    // The final two anchors can share a scroll position on taller screens.
    active = location.hash === links[last - 1].hash ? last - 1 : last;
  }

  links.forEach((link, index) => {
    if (index === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  pending = false;
}

function scheduleNavigation() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(updateNavigation);
}

window.addEventListener('scroll', scheduleNavigation, { passive: true });
window.addEventListener('resize', scheduleNavigation);
window.addEventListener('hashchange', scheduleNavigation);
updateNavigation();

async function setUpGalleryMotion() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedMotion.matches) return;
  try {
    const { animate, inView } = await import('https://cdn.jsdelivr.net/npm/motion@14.14.0/+esm');
    const gallery = document.querySelector('.gallery');
    inView(gallery, () => {
      if (reducedMotion.matches) return;
      animate(gallery, { opacity: [0.78, 1], y: [7, 0] }, { duration: 0.35 });
    }, { amount: 0.2 });
  } catch {
    // The gallery stays visible if the animation library is unavailable.
  }
}

setUpGalleryMotion();
