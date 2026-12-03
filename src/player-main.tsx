import './page-guard';
import { createRoot } from 'react-dom/client';
import PlayerApp from './PlayerApp.tsx';
import './index.css';

const rawIdx = Number(document.body.dataset.playerIndex ?? '0');
const playerIndex = Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx <= 4 ? rawIdx : 0;

createRoot(document.getElementById('root')!).render(
  <PlayerApp playerIndex={playerIndex} />,
);
