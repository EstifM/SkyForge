import { NoToneMapping, SRGBColorSpace, WebGLRenderer } from 'three';
import type { QualityProfile } from '../core/GameConfig';
import { outlineUniforms } from '../aircraft/AircraftModel';
import { retroUniforms } from './RetroShading';

/**
 * WebGL2 renderer wrapper: device pixel ratio caps per quality profile,
 * adaptive render scale driven by frame time, and the optional retro pixel filter.
 * Kept separate so a WebGPU backend can be introduced later.
 */
export class Renderer {
  readonly gl: WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  private profile: QualityProfile;
  renderScale = 1;
  private pixelFilter = 0;
  private frameEma = 16.7;
  private slowTime = 0;
  private fastTime = 0;
  width = 1;
  height = 1;

  constructor(canvas: HTMLCanvasElement, profile: QualityProfile) {
    this.canvas = canvas;
    this.profile = profile;
    this.gl = new WebGLRenderer({
      canvas,
      antialias: profile.antialias,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.gl.outputColorSpace = SRGBColorSpace;
    this.gl.toneMapping = NoToneMapping;
    this.gl.info.autoReset = true;
  }

  get effectivePixelRatio() {
    const dpr = Math.min(window.devicePixelRatio || 1, this.profile.maxPixelRatio);
    const base = dpr * this.renderScale;
    return this.pixelFilter > 0 ? Math.max(base / this.pixelFilter, 0.25) : base;
  }

  setPixelFilter(factor: number) {
    this.pixelFilter = factor;
    this.canvas.style.imageRendering = factor > 0 ? 'pixelated' : 'auto';
    this.applySize();
  }

  resize(w: number, h: number) {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    this.applySize();
  }

  private applySize() {
    this.gl.setPixelRatio(this.effectivePixelRatio);
    this.gl.setSize(this.width, this.height, true);
    const pr = this.gl.getPixelRatio();
    outlineUniforms.uResolution.value.set(this.width * pr, this.height * pr);
    outlineUniforms.uThickness.value = Math.max(1, 1.3 * pr);
    // keep dither cells ~1 CSS px so the pattern stays consistent across DPRs
    retroUniforms.uDitherScale.value = Math.max(1, Math.round(pr));
  }

  get drawingBufferHeight() {
    return this.height * this.gl.getPixelRatio();
  }

  /** Adjusts render scale to hold frame rate. Returns true if the size changed. */
  adapt(frameMs: number, dt: number): boolean {
    this.frameEma += (frameMs - this.frameEma) * 0.05;
    if (this.frameEma > 21) {
      this.slowTime += dt;
      this.fastTime = 0;
    } else if (this.frameEma < 15.5) {
      this.fastTime += dt;
      this.slowTime = 0;
    } else {
      this.slowTime = this.fastTime = 0;
    }
    if (this.slowTime > 1.5 && this.renderScale > this.profile.minRenderScale) {
      this.renderScale = Math.max(this.profile.minRenderScale, this.renderScale - 0.1);
      this.slowTime = 0;
      this.applySize();
      return true;
    }
    if (this.fastTime > 5 && this.renderScale < 1) {
      this.renderScale = Math.min(1, this.renderScale + 0.05);
      this.fastTime = 0;
      this.applySize();
      return true;
    }
    return false;
  }

  dispose() {
    this.gl.setAnimationLoop(null);
    this.gl.dispose();
  }
}
