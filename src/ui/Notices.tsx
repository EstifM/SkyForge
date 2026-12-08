import { useEffect, useState } from 'react';
import { useApp } from '../app/store';

interface Notice {
  id: number;
  text: string;
  tone: 'info' | 'warn' | 'danger';
}

/** Short-lived flight notifications (touchdown, crash cause, ...). */
export function Notices() {
  const engine = useApp((s) => s.engine);
  const [items, setItems] = useState<Notice[]>([]);
  useEffect(() => {
    if (!engine) return;
    let id = 0;
    const push = (n: Omit<Notice, 'id'>) => {
      const item = { ...n, id: ++id };
      setItems((list) => [...list.slice(-2), item]);
      window.setTimeout(() => setItems((list) => list.filter((x) => x.id !== item.id)), 2600);
    };
    const offs = [
      engine.events.on('notice', push),
      engine.combat.events.on('notice', push),
      engine.missions.events.on('notice', push),
      engine.combat.events.on('kill', (k) =>
        push({ text: `${k.name} destroyed · +${k.points}${k.combo > 1 ? ` ×${k.combo.toFixed(2)}` : ''} · +${k.xp} XP`, tone: 'info' }),
      ),
    ];
    return () => offs.forEach((f) => f());
  }, [engine]);
  return (
    <div className="notices mono">
      {items.map((n) => (
        <div key={n.id} className={`notice ${n.tone}`}>
          {n.text}
        </div>
      ))}
    </div>
  );
}
