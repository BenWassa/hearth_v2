import React, { useLayoutEffect, useRef } from 'react';

const travel = 1700;
const light = 2630;
const details = 2900;
const wheel = 3400;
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
    const length = box.height * 0.775;
    const thickness = box.width * 0.115;
    Array.from(line.children).forEach((word, i) => {
      const from = word.getBoundingClientRect();
      const to = home.children[i].getBoundingClientRect();
      const x = box.left + box.width * 0.07 + thickness - from.left;
      const y =
        box.top +
        box.height * 0.93 -
        length +
        ((from.left - bounds.left) * length) / bounds.width -
        from.top;
      const end = `translate(${to.left - from.left}px,${
        to.top - from.top
      }px) rotate(0deg) scale(${to.width / from.width},${
        to.height / from.height
      })`;
      play(
        word,
        [
          {
            transform: `translate(${x}px,${y}px) rotate(90deg) scale(${
              length / bounds.width
            },${thickness / from.height})`,
          },
          { transform: end },
        ],
        travel,
        1150,
        'cubic-bezier(.55,0,.15,1)',
      );
    });
    play(line, [{ opacity: 1 }, { opacity: 0 }], light, 190, 'ease-in');
    play(home, [{ opacity: 0 }, { opacity: 1 }], light, 220, 'ease-in-out');
    play(
      home.lastElementChild,
      [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }],
      light,
      650,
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
