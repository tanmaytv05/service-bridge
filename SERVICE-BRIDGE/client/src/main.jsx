import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './AuthContext.jsx';
import { LanguageProvider } from './i18n/LanguageContext.jsx';
import './styles.css';

window.__sbInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  window.__sbInstallPrompt = event;
  window.dispatchEvent(new CustomEvent('sb-install-ready'));
});
window.addEventListener('appinstalled', () => {
  window.__sbInstallPrompt = null;
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js').catch((error) => {
      console.warn('ServiceBridge service worker could not be registered:', error.message);
    });
  });
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <LanguageProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </LanguageProvider>
  </BrowserRouter>
);
