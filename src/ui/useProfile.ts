import { useSyncExternalStore } from 'react';
import { saves } from '../game/progression/SaveManager';

/** Re-renders when the saved profile changes; returns the live profile. */
export function useProfile() {
  useSyncExternalStore(saves.subscribe, saves.getRevision);
  return saves.profile;
}
