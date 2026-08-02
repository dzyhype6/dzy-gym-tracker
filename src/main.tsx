import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { AppStoreProvider } from './store/AppStore.tsx';
import { ToastProvider } from './components/Toast.tsx';
import { registerServiceWorker } from './pwa.ts';
import './styles/app.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root container missing from index.html');

createRoot(container).render(
  <StrictMode>
    <AppStoreProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </AppStoreProvider>
  </StrictMode>,
);

registerServiceWorker();
