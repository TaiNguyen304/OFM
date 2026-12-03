import './page-guard';
import { createRoot } from 'react-dom/client';
import HostApp from './HostApp.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<HostApp />);
