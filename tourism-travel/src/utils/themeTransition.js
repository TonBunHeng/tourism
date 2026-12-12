import { flushSync } from 'react-dom';

let activeTransition = null;
let requestId = 0;

// Reveal the new theme from the clicked control without changing its palette.
export const runThemeTransition = (updateTheme, event) => {
  const id = ++requestId;
  activeTransition?.skipTransition();

  const root = document.documentElement;
  const update = () => {
    if (id === requestId) flushSync(updateTheme);
  };

  if (
    !document.startViewTransition ||
    !root.animate ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    update();
    return;
  }

  // Keyboard activation has no pointer position; use the button's center.
  const rect = event?.currentTarget?.getBoundingClientRect();
  const usePointer = event?.detail > 0 && Number.isFinite(event.clientX) && Number.isFinite(event.clientY);
  const x = usePointer ? event.clientX : rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const y = usePointer ? event.clientY : rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  root.classList.add('theme-transition');
  let transition;
  try {
    transition = document.startViewTransition(update);
  } catch {
    root.classList.remove('theme-transition');
    update();
    return;
  }
  activeTransition = transition;

  transition.ready.then(() => {
    if (id !== requestId) return;
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      {
        duration: 600,
        easing: 'cubic-bezier(.76,.32,.29,.99)',
        pseudoElement: '::view-transition-new(root)',
      },
    );
  }).catch(() => {
    // A hidden tab or interrupted transition should still apply the theme.
    transition.skipTransition();
  });

  const cleanup = () => {
    if (activeTransition === transition) {
      activeTransition = null;
      root.classList.remove('theme-transition');
    }
  };
  transition.finished.then(cleanup, cleanup);
};
