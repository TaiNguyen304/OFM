import './page-guard';
import { createRoot } from 'react-dom/client';
import ControllerApp from './ControllerApp.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<ControllerApp />);
