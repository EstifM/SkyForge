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
    return engine.events.on('notice', (n) => {
      const item = { ...n, id: ++id };
      setItems((list) => [...list.slice(-2), item]);
      window.setTimeout(() => setItems((list) => list.filter((x) => x.id !== item.id)), 2600);
    });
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
