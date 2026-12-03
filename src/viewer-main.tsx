import './page-guard';
import { createRoot } from 'react-dom/client';
import ViewerApp from './ViewerApp.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<ViewerApp />);
