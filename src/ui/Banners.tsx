import { useEffect, useState } from 'react';
import { useApp } from '../app/store';

interface Banner {
  id: number;
  kind: 'discovery' | 'feat' | 'course';
  title: string;
  sub: string;
  reward: string;
}

/** Discovery / feat / course-start announcements, queued one at a time. */
export function Banners() {
  const engine = useApp((s) => s.engine);
  const [queue, setQueue] = useState<Banner[]>([]);

  useEffect(() => {
    if (!engine) return;
    let id = 0;
    const push = (b: Omit<Banner, 'id'>) => setQueue((q) => [...q, { ...b, id: ++id }]);
    const ev = engine.exploration.events;
    const offs = [
      ev.on('discovery', (d) =>
        push({ kind: 'discovery', title: d.hidden ? `Secret found · ${d.name}` : `Discovered · ${d.name}`, sub: d.blurb, reward: `+${d.xp} XP  +${d.credits} CR` }),
      ),
      ev.on('feat', (f) => push({ kind: 'feat', title: `Feat · ${f.name}`, sub: '', reward: `+${f.xp} XP  +${f.credits} CR` })),
      ev.on('courseStart', (c) => push({ kind: 'course', title: `${c.name} · GO`, sub: 'Fly through every ring in order.', reward: '' })),
    ];
    return () => offs.forEach((f) => f());
  }, [engine]);

  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const t = window.setTimeout(() => setQueue((q) => q.slice(1)), current.kind === 'course' ? 1800 : 3600);
    return () => window.clearTimeout(t);
  }, [current]);

  if (!current) return null;
  return (
    <div className={`banner ${current.kind}`} key={current.id}>
      <div className="banner-title">{current.title}</div>
      {current.sub && <div className="banner-sub">{current.sub}</div>}
      {current.reward && <div className="banner-reward mono">{current.reward}</div>}
    </div>
  );
}
