import './page-guard';
import { createRoot } from 'react-dom/client';
import MonitorApp from './MonitorApp.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<MonitorApp />);
