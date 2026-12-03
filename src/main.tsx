import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { saves } from './game/progression/SaveManager';
import './styles/global.css';

// load the player profile before the first render so menus show real progress
void saves.load().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
