import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Discard the legacy shared login instead of copying it into every new tab.
localStorage.removeItem('accessToken');

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
