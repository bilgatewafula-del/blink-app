// src/index.js
import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import './index.css';
import App from './App';
import { registerServiceWorker } from './registerSW';
import './lib/prefs';
import './lib/pwa';

// Opened straight on an inner page (notification, shared link): put Home underneath,
// so the phone's Back button goes Home instead of closing the app.
const { pathname, search, hash } = window.location;
if (!window.history.state?.idx && /^\/(post|chats|profile|notifications|flash|discover)(\/|$)/.test(pathname)) {
  window.history.replaceState({ usr: null, key: 'default', idx: 0 }, '', '/');
  window.history.pushState({ usr: null, key: 'deeplink', idx: 1 }, '', pathname + search + hash);
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register service worker with smart update detection
registerServiceWorker();