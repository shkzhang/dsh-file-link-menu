(() => {
  // 1. Interactive Showcase Tabs
  const tabs = [...document.querySelectorAll('.stage-tab[aria-controls]')];
  const panels = new Map(
    tabs.map((tab) => [tab, document.getElementById(tab.getAttribute('aria-controls'))]),
  );
  const caption = document.getElementById('stage-caption');

  function activate(target) {
    for (const [tab, panel] of panels) {
      const active = tab === target;
      tab.setAttribute('aria-selected', String(active));
      if (panel) panel.hidden = !active;
    }
    if (caption && target.dataset.caption) caption.textContent = target.dataset.caption;
  }

  for (const tab of tabs) tab.addEventListener('click', () => activate(tab));

  // 2. Native Interactive Click-Star CTA Animation Loop
  const starScene = document.getElementById('star-anim-scene');
  if (starScene) {
    const starBtn = starScene.querySelector('.star-btn-live');
    const countEl = starScene.querySelector('.star-count-pill');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let timers = [];
    let loopTimer = null;

    const triggerBurst = () => {
      starScene.classList.remove('is-bursting');
      void starScene.offsetWidth;
      starScene.classList.add('is-bursting');
    };

    const setPhase = (phase) => {
      starScene.setAttribute('data-phase', phase);
      if (countEl) countEl.textContent = phase === 'starred' ? '★ +1' : '★';
    };

    const runCycle = () => {
      timers.forEach(clearTimeout);
      timers = [];
      setPhase('idle');
      starScene.classList.remove('is-bursting');
      timers.push(setTimeout(() => setPhase('aim'), 420));
      timers.push(setTimeout(() => setPhase('press'), 1080));
      timers.push(
        setTimeout(() => {
          setPhase('starred');
          triggerBurst();
        }, 1260),
      );
      timers.push(setTimeout(() => setPhase('idle'), 3200));
    };

    if (!reduced) {
      runCycle();
      loopTimer = setInterval(runCycle, 3700);
      starScene.addEventListener('mouseenter', () => {
        clearInterval(loopTimer);
        timers.forEach(clearTimeout);
        setPhase('starred');
        triggerBurst();
      });
      starScene.addEventListener('mouseleave', () => {
        clearInterval(loopTimer);
        runCycle();
        loopTimer = setInterval(runCycle, 3700);
      });
    } else {
      setPhase('starred');
    }

    if (starBtn) {
      starBtn.addEventListener('click', () => {
        setPhase('starred');
        triggerBurst();
      });
    }
  }

  // 3. Image Zoom Lightbox
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = lightbox?.querySelector('img');
  if (lightbox && lightboxImg) {
    document.querySelectorAll('img[data-zoomable]').forEach((img) => {
      img.addEventListener('click', () => {
        lightboxImg.src = img.src;
        lightboxImg.alt = img.alt;
        lightbox.hidden = false;
      });
    });
    lightbox.addEventListener('click', () => {
      lightbox.hidden = true;
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !lightbox.hidden) lightbox.hidden = true;
    });
  }
})();
