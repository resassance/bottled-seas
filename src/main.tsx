import { createRoot } from 'react-dom/client';
import { androidApp } from './platform.ts';
import { App } from './ui/App.tsx';
import './ui/theme.css';

createRoot(document.getElementById('root')!).render(<App />);

if (import.meta.env.PROD && !androidApp && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js').catch(() => {});
}
