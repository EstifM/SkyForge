import { useEffect, useRef } from 'react';
import { AmbientLight, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three';
import { buildAirframe, disposeParts } from '../game/aircraft/AircraftModel';
import { AIRCRAFT, type AircraftId } from '../game/aircraft/AircraftRoster';

/** Slowly turning 3D view of a hangar aircraft, with its gear down. */
export function AircraftPreview({ id }: { id: AircraftId }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true });
    } catch {
      return; // no second WebGL context available: the stats still show
    }
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new Scene();
    scene.add(new HemisphereLight('#cfe8ff', '#3a4a3a', 1.4), new AmbientLight('#ffffff', 0.35));
    const sun = new DirectionalLight('#fff3dc', 2.2);
    sun.position.set(5, 8, 4);
    scene.add(sun);
    const def = AIRCRAFT[id];
    const parts = buildAirframe(def.stats.livery, def.shape);
    for (const g of parts.gear) g.visible = true;
    for (const ab of parts.afterburners) ab.visible = false;
    parts.strobe.visible = false;
    scene.add(parts.root);
    const camera = new PerspectiveCamera(32, 1, 0.5, 200);
    let raf = 0;
    const t0 = performance.now();
    const frame = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * renderer.getPixelRatio())) {
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(h, 1);
        camera.updateProjectionMatrix();
      }
      const t = (performance.now() - t0) / 1000;
      parts.root.rotation.y = 0.6 + t * 0.35;
      const d = 17.5 * def.shape.scale;
      camera.position.set(d * 0.9, d * 0.12, d * 0.55);
      camera.lookAt(0, -0.8, 0);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    };
    frame();
    return () => {
      cancelAnimationFrame(raf);
      disposeParts(parts);
      renderer.dispose();
    };
  }, [id]);

  return <canvas className="aircraft-preview" ref={ref} aria-label={`${AIRCRAFT[id].stats.name} preview`} />;
}
