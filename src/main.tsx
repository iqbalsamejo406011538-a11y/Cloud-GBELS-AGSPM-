import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Check for SW updates periodically when online
      window.setInterval(() => {
        if (navigator.onLine) {
          registration.update().catch(() => {});
        }
      }, 60 * 60 * 1000);
    }
  });
}

// Google Maps Platform Quota / Auth Failure Tier-1 Listeners
if (typeof window !== 'undefined') {
  const win = window as Window & {
    gm_authFailure?: () => void;
    __gmpConsolePatched?: boolean;
  };

  win.gm_authFailure = () => {
    window.dispatchEvent(
      new CustomEvent('gmp-quota-exceeded', {
        detail: { reason: 'gm_authFailure' }
      })
    );
  };

  if (!win.__gmpConsolePatched) {
    win.__gmpConsolePatched = true;
    const origError = console.error.bind(console);
    console.error = (...args: any[]) => {
      try {
        const joined = args
          .map(a => (typeof a === 'string' ? a : a?.message || String(a || '')))
          .join(' ');
        if (
          joined.includes('OverQuotaMapError') ||
          joined.includes('QuotaExceededError') ||
          joined.includes('RESOURCE_EXHAUSTED')
        ) {
          window.dispatchEvent(
            new CustomEvent('gmp-quota-exceeded', {
              detail: { reason: joined }
            })
          );
        }
      } catch {
        // Ignore observer errors
      }
      origError(...args);
    };
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);

