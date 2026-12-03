import { levelFor, xpForLevel } from '../game/progression/SaveManager';
import { useProfile } from './useProfile';

export function ProfileChip() {
  const p = useProfile();
  const level = levelFor(p.xp);
  const lo = xpForLevel(level);
  const hi = xpForLevel(level + 1);
  const frac = (p.xp - lo) / (hi - lo);
  return (
    <div className="profile-chip mono" title={`${p.xp} XP total`}>
      <span className="lvl">LV {level}</span>
      <span className="xpbar">
        <span style={{ width: `${Math.round(frac * 100)}%` }} />
      </span>
      <span className="xp">
        {p.xp - lo}/{hi - lo} XP
      </span>
      <span className="cr">{p.credits} CR</span>
    </div>
  );
}
