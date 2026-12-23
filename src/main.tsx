import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Register offline-first service worker in production builds only
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Non-fatal in environments that restrict service workers
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
