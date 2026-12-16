import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { asset } from '../SiteShell.jsx';
import { HeroBannerCopy } from '../HeroBannerCopy.jsx';
import { DepartureLoader } from './DepartureLoader.jsx';
import skyPlate from '../media/images/hero-bg.webp';
import './departure.css';

const DepartureCanvas = lazy(() => import('./DepartureCanvas.jsx'));
const cloudAssetBase = import.meta.env.BASE_URL + 'assets/flight/';
const cloudPlates = {
  sky: skyPlate,
  far: cloudAssetBase + 'cloud-distant-bank.webp',
  mid: cloudAssetBase + 'cloud-mid-wisps.webp',
  near: cloudAssetBase + 'cloud-foreground-mask.webp',
};
const cloudStyles = Object.fromEntries(
  Object.entries(cloudPlates).map(([layer, url]) => ['--departure-cloud-' + layer, 'url("' + url + '")']),
);

const clampAngle = (angle) => Math.min(.72, Math.max(-.72, angle));

function easeBetween(time, start, end) {
  const t = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function useMedia(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

class SceneBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onUnavailable();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function DepartureHero() {
  const compact = useMedia('(max-width: 719px)');
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  const stage = useRef(null);
  const intro = useRef(null);
  const drag = useRef(null);
  const motion = useRef({ progress: reduced ? 1 : 0, x: 0, y: 0, turn: 0, paused: false });
  const [sceneReady, setSceneReady] = useState(false);
  const [cloudsReady, setCloudsReady] = useState(false);
  const ready = sceneReady && cloudsReady;
  const [failed, setFailed] = useState(false);
  const [phase, setPhase] = useState(reduced ? 'cruise' : 'standby');
  const [visible, setVisible] = useState(true);
  const [paused, setPaused] = useState(false);

  const completeIntro = useCallback(() => {
    intro.current?.();
    intro.current = null;
    motion.current.progress = 1;
    stage.current?.style.removeProperty('--cloud-entry');
    stage.current?.style.removeProperty('--cloud-crossing');
    setPhase('cruise');
  }, []);

  const onReady = useCallback(() => setSceneReady(true), []);
  const onUnavailable = useCallback(() => {
    setFailed(true);
    completeIntro();
  }, [completeIntro]);

  useEffect(() => {
    if (reduced) {
      setSceneReady(false);
      completeIntro();
    }
  }, [reduced, completeIntro]);

  useEffect(() => {
    let active = true;
    const plates = Object.values(cloudPlates).map((url) => {
      const image = new Image();
      image.src = url;
      return image.decode();
    });
    Promise.allSettled(plates).then(() => {
      if (active) setCloudsReady(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!ready || failed || reduced || motion.current.progress === 1) return;
    setPhase('takeoff');

    const started = performance.now();
    let frame;
    const deadline = window.setTimeout(completeIntro, 3800);

    function stop() {
      cancelAnimationFrame(frame);
      window.clearTimeout(deadline);
    }

    function advance(now) {
      const elapsed = (now - started) / 1000;
      if (elapsed >= 3.55) {
        completeIntro();
        return;
      }
      motion.current.progress = elapsed / 3.55;
      stage.current.style.setProperty('--cloud-entry', easeBetween(elapsed, 1.83, 3.13));
      const crossing = easeBetween(elapsed, 1.48, 2.10) * (1 - easeBetween(elapsed, 2.10, 3.20));
      stage.current.style.setProperty('--cloud-crossing', crossing * .93);
      frame = requestAnimationFrame(advance);
    }

    intro.current = stop;
    frame = requestAnimationFrame(advance);
    return () => {
      stop();
      if (intro.current === stop) intro.current = null;
    };
  }, [ready, failed, reduced, completeIntro]);

  const cruising = phase === 'cruise';
  const showCanvas = !reduced && !failed;
  const canSteer = cruising && ready && showCanvas && !paused;

  function movePointer(event) {
    if (!canSteer || event.pointerType === 'touch' || drag.current) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * 2 / bounds.width - 1;
    const y = 1 - (event.clientY - bounds.top) * 2 / bounds.height;
    motion.current.x = x;
    motion.current.y = y;
    stage.current.style.setProperty('--cloud-pointer-x', (x * -13) + 'px');
    stage.current.style.setProperty('--cloud-pointer-y', (y * 7) + 'px');
  }

  function resetPointer() {
    motion.current.x = 0;
    motion.current.y = 0;
    stage.current.style.removeProperty('--cloud-pointer-x');
    stage.current.style.removeProperty('--cloud-pointer-y');
  }

  function togglePaused() {
    const next = !paused;
    motion.current.paused = next;
    if (next) resetPointer();
    setPaused(next);
  }

  return (
    <section
      className="departure"
      id="fleet"
      ref={stage}
      aria-label="Vestta departure"
      style={cloudStyles}
      data-phase={phase}
      data-ready={ready}
      data-motion={visible && !paused && !reduced ? 'running' : 'paused'}
      onPointerMove={movePointer}
      onPointerLeave={resetPointer}
    >
      <div className="departure-sky" aria-hidden="true" />
      <div className="departure-clouds" aria-hidden="true">
        <div className="departure-cloud-photo" />
        <div className="departure-cloud-bank departure-cloud-bank--far" />
        <div className="departure-cloud-bank departure-cloud-bank--mid" />
      </div>

      {cruising && (!ready || !showCanvas) && (
        <img className="departure-still" src={asset('hero_plane-2.webp')} alt="" width="1089" height="428" />
      )}

      {showCanvas && (
        <div className="departure-canvas" aria-hidden="true">
          <SceneBoundary onUnavailable={onUnavailable}>
            <Suspense fallback={null}>
              <DepartureCanvas motion={motion} compact={compact} visible={visible} paused={paused} onReady={onReady} onUnavailable={onUnavailable} />
            </Suspense>
          </SceneBoundary>
        </div>
      )}

      <div className="departure-foreground" aria-hidden="true">
        <div className="departure-cloud-bank departure-cloud-bank--near" />
      </div>
      <div className="departure-crossing" aria-hidden="true" />

      {phase === 'standby' ? <DepartureLoader onSkip={completeIntro} /> : !cruising ? (
        <div className="departure-boarding">
          <p className="departure-status" role="status">Preparing for take-off<span aria-hidden="true" /></p>
          <button type="button" className="departure-skip" onClick={completeIntro}>Skip intro</button>
        </div>
      ) : (
        <>
          {canSteer && (
            <div
              className="departure-steer"
              tabIndex={0}
              role="group"
              title="Drag to bank"
              aria-label="Aircraft view. Drag or use the arrow keys to bank."
              onKeyDown={(event) => {
                if (!['ArrowLeft', 'ArrowRight', 'Escape'].includes(event.key)) return;
                event.preventDefault();
                motion.current.turn = event.key === 'Escape' ? 0
                  : clampAngle(motion.current.turn + (event.key === 'ArrowLeft' ? -.19 : .19));
              }}
              onPointerDown={(event) => {
                if (event.button !== 0 || drag.current) return;
                drag.current = { id: event.pointerId, x: event.clientX, angle: motion.current.turn };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                const start = drag.current;
                if (start?.id === event.pointerId) {
                  motion.current.turn = clampAngle(start.angle + (event.clientX - start.x) * .006);
                }
              }}
              onLostPointerCapture={() => { drag.current = null; }}
              onDoubleClick={() => { motion.current.turn = 0; }}
            />
          )}

          <div className="departure-copy">
            <HeroBannerCopy playing={visible && !paused} />
          </div>

          {!reduced && (
            <button type="button" className="departure-motion" onClick={togglePaused}>
              {paused ? 'Resume motion' : 'Pause motion'}
            </button>
          )}
        </>
      )}
    </section>
  );
}
