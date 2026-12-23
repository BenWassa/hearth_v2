import React, { useLayoutEffect, useRef } from 'react';

const travel = 1700;
const swap = 2800; // the title has landed: caps swap to the real heading
const light = 3350; // after a short pause, the heading switches on
const bulbMs = 700;
// One piece at a time: the light, a beat, the subtitle, time to read it, then the wheel.
const details = light + bulbMs + 1000;
const wheel = details + 700 + 800;
const parchment = '#cbbfa8';
const settle = 'cubic-bezier(.18,.8,.22,1)';
const rise = [
  { opacity: 0, transform: 'translateY(12px)' },
  { opacity: 1, transform: 'none' },
];

export default function DirectorsSplash({ finish, index }) {
  const layer = useRef(null);

  useLayoutEffect(() => {
    const root = layer.current;
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const box = root.getBoundingClientRect();
    if (!root.animate || motion?.matches || !box.width) {
      finish();
      return;
    }

    const [art, shadow, line] = root.children;
    const header = root.nextElementSibling;
    const home = header.firstElementChild;
    const carousel = header.nextElementSibling;
    const animations = [];
    function play(el, frames, delay, duration, easing = settle) {
      const animation = el.animate(frames, {
        delay,
        duration,
        easing,
        fill: 'both',
      });
      animations.push(animation);
      return animation;
    }

    play(
      art,
      [{ transform: 'scale(1.09)' }, { transform: 'scale(1)' }],
      0,
      2900,
    );
    play(
      art,
      [
        { opacity: 0, easing: 'ease-out' },
        { opacity: 1, offset: 0.31 },
        { opacity: 1, offset: 0.58, easing: 'ease-in-out' },
        { opacity: 0 },
      ],
      0,
      2900,
      'linear',
    );
    play(
      shadow,
      [{ opacity: 0 }, { opacity: 1, offset: 0.65 }, { opacity: 0 }],
      travel,
      1050,
      'ease-in-out',
    );
    play(line, [{ opacity: 0 }, { opacity: 1 }], 0, 900, 'ease-out');

    // Measure both words before rotating so their spacing scales with the cover.
    const bounds = line.getBoundingClientRect();
    // Cap the length so the letters keep the cover's proportions on narrow phones.
    const length = Math.min(box.height * 0.775, box.width * 1.3);
    // One scale for both directions: the letters must never look stretched.
    const lineScale = length / bounds.width;
    const homeScale = parseFloat(getComputedStyle(home).fontSize) / 48;
    Array.from(line.children).forEach((word, i) => {
      const from = word.getBoundingClientRect();
      const to = home.children[i].getBoundingClientRect();
      const x =
        box.left + box.width * 0.07 + from.height * lineScale - from.left;
      const y =
        box.top +
        box.height * 0.93 -
        length +
        (from.left - bounds.left) * lineScale -
        from.top;
      const end = `translate(${to.left - from.left}px,${
        to.top - from.top
      }px) rotate(0deg) scale(${homeScale})`;
      play(
        word,
        [
          {
            transform: `translate(${x}px,${y}px) rotate(90deg) scale(${lineScale})`,
            letterSpacing: '.12em',
          },
          { transform: end, letterSpacing: '-.01em' },
        ],
        travel,
        1150,
        'cubic-bezier(.55,0,.15,1)',
      );
    });
    play(line, [{ opacity: 1 }, { opacity: 0 }], swap, 160, 'ease-in-out');
    // The heading appears in the same parchment colour, holds, then switches on
    // like a bulb: a warm flick, a small dip, an overexposed peak, then it settles.
    play(home, [{ opacity: 0 }, { opacity: 1 }], swap, 160, 'ease-in-out');
    const hold = light - swap;
    const total = hold + bulbMs;
    const at = (ms) => ms / total;
    const off = '0 0 0 rgba(251,191,36,0)';
    play(
      home,
      [
        { offset: 0, color: parchment, textShadow: off },
        { offset: at(hold), color: parchment, textShadow: off },
        {
          offset: at(hold + 110),
          color: '#e3c673',
          textShadow: '0 0 10px rgba(251,191,36,.35)',
        },
        { offset: at(hold + 200), color: '#9d8f6c', textShadow: off },
        {
          offset: at(hold + 340),
          color: '#ffe08a',
          textShadow:
            '0 0 26px rgba(251,191,36,.75), 0 0 6px rgba(252,211,77,.6)',
        },
        { offset: 1, color: '#fcd34d', textShadow: off },
      ],
      swap,
      total,
      'ease-out',
    );
    play(
      home.nextElementSibling,
      [{ opacity: 0 }, { opacity: 1 }],
      details,
      700,
    );
    play(header.lastElementChild, rise, details, 700);

    // Individual transforms compose with Embla's loop translation on each slide.
    const cards = carousel.querySelectorAll('[data-director-card]');
    cards.forEach((card, i) => {
      const offset = (i - index + cards.length) % cards.length;
      const order = offset === cards.length - 1 ? 0 : Math.min(offset + 1, 2);
      play(
        card.parentElement,
        [
          { opacity: 0, translate: '82% 14%', rotate: '13deg' },
          { opacity: 1, translate: '0% 0%', rotate: '0deg' },
        ],
        wheel + order * 90,
        1220,
      );
    });
    const last = play(
      carousel.querySelector('[data-director-fade]'),
      rise,
      wheel + 700,
      700,
    );
    last.onfinish = finish;
    window.addEventListener('resize', finish);
    motion?.addEventListener?.('change', finish);
    return () => {
      window.removeEventListener('resize', finish);
      motion?.removeEventListener?.('change', finish);
      last.onfinish = null;
      animations.forEach((animation) => animation.cancel());
    };
  }, [finish, index]);

  return (
    <div
      ref={layer}
      aria-hidden="true"
      onClick={finish}
      className="absolute inset-0 z-10 touch-none overflow-hidden"
    >
      <img
        src="/assets/collections/legendary-directors/splash.webp"
        alt=""
        onError={finish}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/80 to-transparent backdrop-brightness-50" />
      <div className="pointer-events-none absolute left-0 top-0 whitespace-nowrap text-[48px] font-bold leading-none tracking-[.12em] text-[#cbbfa8] [font-family:Georgia,serif]">
        <span className="inline-block origin-top-left">THE</span>{' '}
        <span className="inline-block origin-top-left">DIRECTORS</span>
      </div>
    </div>
  );
}
