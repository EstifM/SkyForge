import { useEffect, useRef, useState } from 'react';
import { useApp } from '../app/store';

const KEY = 'skyforge.portraitOk';

/**
 * On a phone held upright, asks the player to turn it sideways (landscape gives the
 * controls room at the sides instead of over the view). Pauses the game while shown,
 * and can be skipped to play in portrait anyway.
 */
export function RotateHint() {
  const setPaused = useApp((s) => s.setPaused);
  const [portrait, setPortrait] = useState(() => matchMedia('(orientation: portrait)').matches);
  const [skipped, setSkipped] = useState(() => sessionStorage.getItem(KEY) === '1');

  useEffect(() => {
    const mq = matchMedia('(orientation: portrait)');
    const on = () => setPortrait(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const show = portrait && !skipped;
  const wasShown = useRef(false);
  useEffect(() => {
    if (show) {
      setPaused(true);
      wasShown.current = true;
    } else if (wasShown.current) {
      // turned sideways (or skipped): carry on flying
      setPaused(false);
      wasShown.current = false;
    }
  }, [show, setPaused]);

  if (!show) return null;
  return (
    <div className="screen rotate-hint">
      <div className="rotate-card">
        <div className="rotate-phone" aria-hidden="true" />
        <h2 className="mono">TURN YOUR PHONE SIDEWAYS</h2>
        <p>Flying works best in landscape: the controls sit at the sides and you get the whole sky.</p>
        <button
          className="btn ghost small"
          onClick={() => {
            sessionStorage.setItem(KEY, '1');
            setSkipped(true);
          }}
        >
          Play in portrait anyway
        </button>
      </div>
    </div>
  );
}
