(() => {
  const find = selector => document.querySelector(selector);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const menu = find('.menu');
  const nav = find('nav');
  // "Get the app" opens the iPhone link; on an Android phone it opens Google Play.
  if (/Android/i.test(navigator.userAgent)) find('#get-app').href = 'https://play.google.com/store/apps/details?id=com.dailydoses.lockwords';
  function showMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('open', open);
    if (open) nav.querySelector('a').focus({preventScroll:true});
  }
  menu.addEventListener('click', () => showMenu(!nav.classList.contains('open')));
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) showMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('open')) {
      showMenu(false);
      menu.focus();
    }
  });
  document.addEventListener('focusin', event => {
    if (!nav.contains(event.target) && !menu.contains(event.target)) showMenu(false);
  });

  const widget = find('.word');
  const words = [
    ['el bosque', 'the forest', 'assets/flower.svg'],
    ['el sendero', 'the trail', 'assets/sprout.svg'],
    ['la colina', 'the hill', 'assets/bud.svg'],
    ['el sol', 'the sun', 'assets/bloom.svg'],
  ];
  let index = 0;
  let timer;
  const visibility = new IntersectionObserver(([entry]) => {
    clearInterval(timer);
    if (!entry.isIntersecting) return;
    timer = setInterval(async () => {
      if (document.hidden || reduced.matches || !widget.animate) return;
      await widget.animate([{opacity:1},{opacity:0,transform:'translateY(-6px)'}],220).finished;
      index = (index + 1) % words.length;
      const [es,en,plant] = words[index];
      widget.querySelector('strong').textContent = es;
      widget.querySelector('span').textContent = en;
      widget.querySelector('img').src = plant;
      widget.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],320);
    },6500);
  });
  visibility.observe(widget);

  function onView(target, run) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || entry.intersectionRatio < .45) return;
      observer.disconnect();
      if (!reduced.matches) run();
    }, {threshold:[0,.45]});
    observer.observe(target);
  }
  const growth = find('.growth');
  onView(growth, () => growth.classList.add('play'));

  // English practice deck with Spanish meanings.
  const deck = [
    ['suitcase','maleta','I packed my suitcase last night.','Hice la maleta anoche.','assets/03-suitcase.webp'],
    ['umbrella','paraguas','Can I borrow your umbrella?','¿Me prestas tu paraguas?','assets/04-umbrella.webp'],
    ['tip','propina','We left a tip for the waiter.','Le dejamos una propina al camarero.','assets/01-tip.webp'],
    ['deadline','fecha límite','The deadline is Friday.','La fecha límite es el viernes.','assets/02-deadline.webp']
  ];
  const card = find('.card'), flip = find('.flip'), listen = find('.listen');
  let current = 0, busy = false, drag = null, hint = null, swiped = false;
  const status = find('.status');
  const setFace = back => {
    flip.setAttribute('aria-pressed',String(back));
    find('.front').setAttribute('aria-hidden',String(back));
    find('.back').setAttribute('aria-hidden',String(!back));
    const [term,meaning,example,translation] = deck[current];
    flip.setAttribute('aria-label', (back ? [term,meaning,example,translation].join('. ') : term) + '. Flip card');
  };
  setFace(false);
  function render() {
    const [term,meaning,example,translation,picture] = deck[current];
    find('.art').src = picture;
    document.querySelectorAll('.term').forEach(el => el.textContent = term);
    find('.meaning').textContent = meaning;
    find('.example').textContent = example;
    find('.translated').textContent = translation;
    flip.style.transition = 'none';
    setFace(false);
    void flip.offsetWidth;
    flip.style.transition = '';
  }
  onView(card, () => {
    if (!card.animate || busy || drag || current || flip.matches(':focus')) return;
    hint = card.animate([
      {transform:'none'}, {transform:'translateX(-21px) rotate(-3deg)'},
      {transform:'none'}, {transform:'translateX(21px) rotate(3deg)'}, {transform:'none'}
    ], {duration:1800,delay:500,easing:'ease-in-out'});
  });
  const stopHint = () => hint?.cancel();
  reduced.addEventListener('change',stopHint);
  async function moveCard(direction) {
    if (busy) return;
    busy = true;
    drag = null;
    stopHint();
    const term = deck[current][0];
    if (!reduced.matches && card.animate) {
      await card.animate([{transform:card.style.transform || 'none',opacity:1},
        {transform:'translateX(' + direction*48 + '%) rotate(' + direction*11 + 'deg)',opacity:0}],
        {duration:220,easing:'ease-out'}).finished;
    }
    card.style.transform = '';
    current = (current + 1) % deck.length;
    render();
    status.textContent = term + (direction < 0 ? ' marked hard. ' : ' remembered. ') + 'Next word, ' + deck[current][0];
    if (!reduced.matches && card.animate) {
      await card.animate([{transform:'translateY(10px) scale(.96)', opacity:.35},{transform:'none',opacity:1}],190).finished;
    }
    busy = false;
  }
  document.querySelectorAll('[data-side]').forEach(button =>
    button.addEventListener('click', () => moveCard(Number(button.dataset.side))));
  flip.addEventListener('click', event => {
    if (busy || (swiped && event.detail)) return;
    stopHint();
    setFace(flip.getAttribute('aria-pressed') !== 'true');
  });
  flip.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      moveCard(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  flip.addEventListener('pointerdown', event => {
    if (busy || event.button !== 0 || !event.isPrimary) return;
    stopHint();
    swiped = false;
    flip.setPointerCapture(event.pointerId);
    drag = {start:event.clientX,id:event.pointerId};
  });
  flip.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = Math.max(-110,Math.min(110,event.clientX - drag.start));
    if (Math.abs(dx) > 7) swiped = true;
    if (swiped && !reduced.matches) card.style.transform = 'translateX(' + dx + 'px) rotate(' + dx*.085 + 'deg)';
  });
  flip.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.start;
    drag = null;
    if (Math.abs(dx) >= 54) moveCard(Math.sign(dx));
    else card.style.transform = '';
  });
  flip.addEventListener('pointercancel', () => {drag = null;card.style.transform = '';});
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) listen.hidden = true;
  listen.addEventListener('click', () => {
    if (busy) return;
    stopHint();
    speechSynthesis.cancel();
    const voice = new SpeechSynthesisUtterance(deck[current][0]);
    voice.lang = 'en-US';
    voice.rate = .86;
    voice.onstart = () => listen.classList.add('playing');
    voice.onend = () => listen.classList.remove('playing');
    voice.onerror = event => {
      listen.classList.remove('playing');
      if (['interrupted','canceled'].includes(event.error)) return;
      status.textContent = 'Pronunciation unavailable on this device.';
      status.classList.remove('sr');
      setTimeout(() => status.classList.add('sr'),3000);
    };
    speechSynthesis.speak(voice);
  });
})();
