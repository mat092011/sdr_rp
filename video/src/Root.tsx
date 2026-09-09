import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Composition, continueRender, delayRender } from 'remotion';

import { Stage } from './Stage';
import { WIDTH, HEIGHT, FPS, DURATION, NARROW_WIDTH, NARROW_HEIGHT } from './timing';
import { CallsScene } from './scenes/CallsScene';
import { ReportScene } from './scenes/ReportScene';
import { ResearchScene } from './scenes/ResearchScene';
import { GenerateScene } from './scenes/GenerateScene';
import { CallsNarrow, ReportNarrow, ResearchNarrow, GenerateNarrow } from './scenes/narrow';

/**
 * Four compositions, one template.
 *
 * Everything that must not vary between them lives here — the box, the frame
 * rate, the length, the card's surface and the font gate. What varies is one
 * component per feature. That is the difference between a deck that reads as one
 * system and four clips that happen to be four seconds long.
 *
 * The ids are the delivery filenames: `cta-calls.webm` and friends.
 */
const SCENES = [
  { id: 'calls', Scene: CallsScene, Narrow: CallsNarrow },
  { id: 'report', Scene: ReportScene, Narrow: ReportNarrow },
  { id: 'research', Scene: ResearchScene, Narrow: ResearchNarrow },
  { id: 'generate', Scene: GenerateScene, Narrow: GenerateNarrow },
] as const;

/**
 * Holds the render open until the web fonts have actually arrived.
 *
 * Without this the first frames are captured in the fallback face and the type
 * jumps mid-clip — the same `display=swap` behaviour the page wants and a render
 * must not have. `document.fonts.ready` is the whole condition; Remotion will not
 * photograph the frame until `continueRender` runs.
 */
function FontGate({ children }: { children: ReactNode }) {
  const [handle] = useState(() => delayRender('Waiting for Geist'));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let live = true;
    void document.fonts.ready.then(() => {
      if (!live) return;
      setReady(true);
      continueRender(handle);
    });
    return () => {
      live = false;
    };
  }, [handle]);

  return ready ? <>{children}</> : null;
}

export function RemotionRoot() {
  return (
    <>
      {SCENES.map(({ id, Scene, Narrow }) => (
        <Fragment key={id}>
          <Composition
            id={id}
            durationInFrames={DURATION}
            fps={FPS}
            width={WIDTH}
            height={HEIGHT}
            component={() => (
              <Stage>
                <FontGate>
                  <Scene />
                </FontGate>
              </Stage>
            )}
          />
          {/* The phone's cut. Same fixtures, same components, fewer of them —
              `scenes/narrow.tsx` says what each story keeps and why. */}
          <Composition
            id={`${id}-narrow`}
            durationInFrames={DURATION}
            fps={FPS}
            width={NARROW_WIDTH}
            height={NARROW_HEIGHT}
            component={() => (
              <Stage>
                <FontGate>
                  <Narrow />
                </FontGate>
              </Stage>
            )}
          />
        </Fragment>
      ))}
      {/* One dark twin, so light-versus-dark is decided on two pictures rather
          than on an argument. Not part of the delivery set. */}
      <Composition
        id="calls-dark"
        durationInFrames={DURATION}
        fps={FPS}
        width={WIDTH}
        height={HEIGHT}
        component={() => (
          <Stage theme="dark">
            <FontGate>
              <CallsScene />
            </FontGate>
          </Stage>
        )}
      />
    </>
  );
}
