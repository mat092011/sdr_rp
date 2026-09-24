import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BRAND } from '../../../i18n';
import { useMediaQuery } from '../../../hooks/useMediaQuery';

const FILM_SRC = '/features/overview.mp4';
/* The overview film's outro begins at 17s and takes 480ms to settle. The button
   is only fully visible once that entrance has finished. */
const DEMO_HOTSPOT_START_S = 17.4;

export function ProductFilmSection({ demoHref = '/demo' }: { demoHref?: string }) {
  const { t } = useTranslation('landing');
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const shouldPlay = useRef(false);
  const wasPinned = useRef(false);
  const [prepared, setPrepared] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [manualPlayback, setManualPlayback] = useState(false);
  const [demoHotspotReady, setDemoHotspotReady] = useState(false);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  useEffect(() => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    if (!section || !sticky) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const bounds = section.getBoundingClientRect();
      const top = parseFloat(getComputedStyle(sticky).top) || 0;
      // The whole sticky frame must have arrived, and must still be pinned.
      setPinned(bounds.top <= top + 1 && bounds.bottom >= top + sticky.offsetHeight - 1);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const resize = new ResizeObserver(schedule);
    resize.observe(sticky);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    measure();

    // Fetch metadata near the section, without starting an offscreen decoder.
    const near = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setPrepared(true);
        near.disconnect();
      }
    }, { rootMargin: '100% 0px' });
    near.observe(section);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      near.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const syncDemoHotspot = () => {
      setDemoHotspotReady(video.currentTime >= DEMO_HOTSPOT_START_S);
    };
    video.addEventListener('timeupdate', syncDemoHotspot);
    video.addEventListener('seeked', syncDemoHotspot);
    video.addEventListener('loadedmetadata', syncDemoHotspot);
    syncDemoHotspot();
    return () => {
      video.removeEventListener('timeupdate', syncDemoHotspot);
      video.removeEventListener('seeked', syncDemoHotspot);
      video.removeEventListener('loadedmetadata', syncDemoHotspot);
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (pinned && !wasPinned.current && video.readyState >= HTMLMediaElement.HAVE_METADATA) {
      video.currentTime = 0;
      setDemoHotspotReady(false);
    }
    wasPinned.current = pinned;

    const syncPlayback = () => {
      shouldPlay.current = prepared && pinned && (!reducedMotion || manualPlayback)
        && document.visibilityState === 'visible';
      if (!shouldPlay.current) {
        video.pause();
        return;
      }
      void video.play().then(() => {
        // A pending play may resolve after scrolling away or hiding the tab.
        if (!shouldPlay.current) video.pause();
      }).catch(() => {});
    };
    syncPlayback();
    document.addEventListener('visibilitychange', syncPlayback);
    return () => {
      shouldPlay.current = false;
      video.pause();
      document.removeEventListener('visibilitychange', syncPlayback);
    };
  }, [pinned, prepared, reducedMotion, manualPlayback]);

  const toggleSound = () => {
    const video = videoRef.current;
    if (!video) return;
    const enable = !soundOn;
    video.muted = !enable;
    setSoundOn(enable);
    if (enable) {
      setManualPlayback(true);
      // Preserve the browser's user gesture and let listeners hear the whole call.
      if (video.readyState >= HTMLMediaElement.HAVE_METADATA) video.currentTime = 0;
      setDemoHotspotReady(false);
      if (pinned) {
        void video.play().then(() => {
          if (!shouldPlay.current) video.pause();
        }).catch(() => {});
      }
    }
  };

  return (
    <section ref={sectionRef} id="product-film" className="mkt-film" aria-labelledby="product-film-title" data-pinned={pinned || undefined}>
      <div ref={stickyRef} className="mkt-film-sticky">
        <div className="mkt-film-head">
          <div>
            <p className="mkt-features-eyebrow">{t('film.label')}</p>
            <h2 id="product-film-title" className="mkt-features-headline">
              {t('film.headlineLine1')}<br />
              <span className="mkt-accent">{t('film.headlineLine2')}</span>
            </h2>
          </div>
          <p id="product-film-description" className="mkt-film-lead">{t('film.description')}</p>
        </div>

        <div className="mkt-film-stage">
          <div className="mkt-film-player">
            <video
              ref={videoRef}
              className="mkt-film-media"
              src={prepared ? FILM_SRC : undefined}
              poster="/features/overview-poster.webp"
              muted={!soundOn}
              playsInline
              preload="metadata"
              disablePictureInPicture
              disableRemotePlayback
              aria-label={t('film.videoLabel', { brand: BRAND })}
              aria-describedby="product-film-description"
            />
            {demoHotspotReady && (
              <a
                href={demoHref}
                className="mkt-film-demo-hotspot"
                aria-label={t('common:actions.tryFree')}
              />
            )}
          </div>
        </div>

        <div className="mkt-film-dock">
          <p className="mkt-film-caption">{t('film.flow')}</p>
          <button
            type="button"
            className="mkt-film-sound"
            data-sound-on={soundOn || undefined}
            onClick={toggleSound}
            aria-label={t(soundOn ? 'film.mute' : 'film.unmute')}
          >
            <span className="mkt-film-sound-icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5 6 9H3v6h3l5 4V5Z" />
                {soundOn ? <><path d="M15 8a6 6 0 0 1 0 8" /><path d="M18 5a10 10 0 0 1 0 14" /></> : <path d="m16 9 5 6m0-6-5 6" />}
              </svg>
            </span>
            <span className="mkt-film-sound-copy">
              <strong>{t(soundOn ? 'film.mute' : 'film.unmute')}</strong>
              <small>{t(soundOn ? 'film.soundOn' : 'film.soundInvite')}</small>
            </span>
            {!soundOn && <span className="mkt-film-sound-arrow" aria-hidden="true">↗</span>}
          </button>
        </div>
      </div>
    </section>
  );
}
