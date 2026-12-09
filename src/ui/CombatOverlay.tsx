import { useEffect, useRef } from 'react';
import { useApp } from '../app/store';
import { MAX_ENEMY_MARKERS } from '../game/combat/CombatHud';

const pct = (v: number) => `${(v * 100).toFixed(2)}%`;

/**
 * Combat HUD layer: target box with health and range, gun lead pipper, missile
 * lock ring, enemy indicators, hit/kill markers, damage flash, warnings, ammo
 * and score. Written imperatively from the engine's CombatHud snapshot.
 */
export function CombatOverlay() {
  const engine = useApp((s) => s.engine);
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const boxLabel = useRef<HTMLDivElement>(null);
  const boxHealth = useRef<HTMLDivElement>(null);
  const lockRing = useRef<HTMLDivElement>(null);
  const pipper = useRef<HTMLDivElement>(null);
  const marks = useRef<(HTMLDivElement | null)[]>([]);
  const hit = useRef<HTMLDivElement>(null);
  const vignette = useRef<HTMLDivElement>(null);
  const wMissile = useRef<HTMLDivElement>(null);
  const wLock = useRef<HTMLDivElement>(null);
  const wRearm = useRef<HTMLDivElement>(null);
  const ammoGun = useRef<HTMLSpanElement>(null);
  const ammoBox = useRef<HTMLDivElement>(null);
  const ammoSecLabel = useRef<HTMLSpanElement>(null);
  const ammoSec = useRef<HTMLSpanElement>(null);
  const lockText = useRef<HTMLSpanElement>(null);
  const scorePanel = useRef<HTMLDivElement>(null);
  const scoreText = useRef<HTMLDivElement>(null);
  const waveText = useRef<HTMLDivElement>(null);
  const bannerText = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!engine) return;
    const cache: Record<string, string> = {};
    const text = (el: HTMLElement | null, key: string, v: string) => {
      if (!el || cache[key] === v) return;
      cache[key] = v;
      el.textContent = v;
    };
    const show = (el: HTMLElement | null, key: string, on: boolean) => {
      const v = on ? '1' : '0';
      if (!el || cache[key] === v) return;
      cache[key] = v;
      el.style.display = on ? '' : 'none';
    };
    const cls = (el: HTMLElement | null, key: string, c: string, on: boolean) => {
      const v = on ? '1' : '0';
      if (!el || cache[`${key}.${c}`] === v) return;
      cache[`${key}.${c}`] = v;
      el.classList.toggle(c, on);
    };

    return engine.events.on('telemetry', () => {
      const h = engine.combat.hud;
      show(root.current, 'root', h.active);
      if (!h.active) return;

      // target box
      const t = h.target;
      show(box.current, 'box', t.present && t.visible);
      if (t.present && t.visible && box.current) {
        const size = t.off ? 0 : t.size;
        box.current.style.left = pct(t.sx);
        box.current.style.top = pct(t.sy);
        box.current.style.setProperty('--box', `${Math.max(26, size * window.innerHeight)}px`);
        cls(box.current, 'box', 'off', t.off);
        cls(box.current, 'box', 'locked', h.locked);
        const d = t.dist >= 1000 ? `${(t.dist / 1000).toFixed(1)}km` : `${Math.round(t.dist)}m`;
        text(boxLabel.current, 'label', `${t.name.toUpperCase()} · ${d}`);
        if (boxHealth.current) boxHealth.current.style.width = pct(t.health);
        if (lockRing.current) {
          lockRing.current.style.setProperty('--lock', String(h.lock));
          show(lockRing.current, 'ring', h.lock > 0 && !t.off);
        }
      }
      show(pipper.current, 'pipper', h.pipper.visible);
      if (h.pipper.visible && pipper.current) {
        pipper.current.style.left = pct(h.pipper.sx);
        pipper.current.style.top = pct(h.pipper.sy);
      }

      // enemy indicators (the targeted one is drawn by the box)
      for (let i = 0; i < MAX_ENEMY_MARKERS; i++) {
        const el = marks.current[i];
        const m = h.enemies[i];
        const on = i < h.enemyCount && m.visible && !m.targeted;
        show(el, `m${i}`, on);
        if (!on || !el) continue;
        el.style.left = pct(m.sx);
        el.style.top = pct(m.sy);
        cls(el, `m${i}`, 'off', m.off);
        cls(el, `m${i}`, 'ground', m.kind === 'ground');
      }

      // markers & flashes
      if (hit.current) {
        hit.current.style.opacity = h.hitFlash > 0 || h.killFlash > 0 ? '1' : '0';
        cls(hit.current, 'hit', 'kill', h.killFlash > 0);
      }
      if (vignette.current) vignette.current.style.opacity = (h.damageFlash * 1.4).toFixed(2);
      show(wMissile.current, 'wm', h.warnMissile);
      show(wLock.current, 'wl', h.warnLock);
      show(wRearm.current, 'wr', h.rearming);

      // ammo (on phones it only shows while engaged: a target in range, a lock, or firing)
      cls(ammoBox.current, 'eng', 'engaged', (t.present && t.dist < 2500) || h.lock > 0 || !!engine?.input.touch.guns);
      text(ammoGun.current, 'gun', String(h.guns));
      text(ammoSecLabel.current, 'secl', h.secondary);
      text(ammoSec.current, 'sec', `${h.secondaryAmmo}/${h.secondaryMax}`);
      cls(ammoGun.current, 'gunlow', 'low', h.guns < h.gunsMax * 0.15);
      cls(ammoSec.current, 'seclow', 'low', h.secondaryAmmo === 0);
      text(lockText.current, 'lock', h.secondary !== 'MSL' ? '' : h.locked ? 'LOCK' : h.lock > 0 ? 'SEEK' : '');

      // score / wave (dogfight) or kills (free flight)
      const df = h.mode === 'dogfight' || h.mode === 'survival';
      show(scorePanel.current, 'score', df || h.kills > 0);
      text(scoreText.current, 'scoretxt', `SCORE ${h.score}${h.combo > 1 ? `  ×${h.combo.toFixed(2)}` : ''}`);
      const wave = h.waveTotal ? `WAVE ${h.wave}/${h.waveTotal}` : `WAVE ${h.wave}`;
      text(waveText.current, 'wavetxt', df ? `${wave} · HOSTILES ${h.enemiesLeft}` : `KILLS ${h.kills}`);
      show(bannerText.current, 'banner', !!h.banner);
      text(bannerText.current, 'bannertxt', h.banner);
    });
  }, [engine]);

  return (
    <div className="combat" ref={root} style={{ display: 'none' }}>
      <div className="dmg-vignette" ref={vignette} />
      {Array.from({ length: MAX_ENEMY_MARKERS }, (_, i) => (
        <div
          key={i}
          className="emark"
          style={{ display: 'none' }}
          ref={(el) => {
            marks.current[i] = el;
          }}
        />
      ))}
      <div className="tbox" ref={box} style={{ display: 'none' }}>
        <i className="c tl" />
        <i className="c tr" />
        <i className="c bl" />
        <i className="c br" />
        <div className="lock-ring" ref={lockRing} />
        <div className="tbox-info mono">
          <div ref={boxLabel} />
          <div className="tbox-hp">
            <div ref={boxHealth} />
          </div>
        </div>
      </div>
      <div className="pipper" ref={pipper} style={{ display: 'none' }} />
      <div className="hitmark" ref={hit} />
      <div className="cwarn mono">
        <div className="warn danger show" ref={wMissile} style={{ display: 'none' }}>
          MISSILE
        </div>
        <div className="warn show" ref={wLock} style={{ display: 'none' }}>
          ENEMY LOCK
        </div>
        <div className="warn info show" ref={wRearm} style={{ display: 'none' }}>
          REARMING · REPAIRING
        </div>
      </div>
      <div className="ammo mono" ref={ammoBox}>
        <div>
          <label>GUN</label> <span ref={ammoGun} />
        </div>
        <div>
          <label><span ref={ammoSecLabel}>MSL</span></label> <span ref={ammoSec} /> <em ref={lockText} />
        </div>
      </div>
      <div className="score-panel mono" ref={scorePanel} style={{ display: 'none' }}>
        <div ref={scoreText} />
        <div className="dim" ref={waveText} />
      </div>
      <div className="wave-banner mono" ref={bannerText} style={{ display: 'none' }} />
    </div>
  );
}
