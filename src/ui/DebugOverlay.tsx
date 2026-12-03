import { useEffect, useState } from 'react';
import { useApp } from '../app/store';
import type { DebugInfo } from '../game/core/Telemetry';

export function DebugOverlay() {
  const engine = useApp((s) => s.engine);
  const [info, setInfo] = useState<DebugInfo | null>(null);
  useEffect(() => engine?.events.on('debug', setInfo), [engine]);
  if (!info) return null;
  return (
    <pre className="debug mono">
      {`FPS      ${info.fps.toFixed(0)}
FRAME    ${info.frameMs.toFixed(2)} ms (cpu)
CALLS    ${info.drawCalls}
TRIS     ${(info.triangles / 1000).toFixed(1)}k
QUALITY  ${info.quality.toUpperCase()} @ ${(info.renderScale * 100).toFixed(0)}%
POS      ${info.x.toFixed(0)}, ${info.y.toFixed(0)}, ${info.z.toFixed(0)}
SPEED    ${info.speed.toFixed(1)} m/s
ALT      ${info.altitude.toFixed(0)} m  GND ${info.groundHeight.toFixed(0)} m
COLL     ${info.collision}`}
    </pre>
  );
}
