import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

// StrictMode replays effects in development; legacy page effects issue duplicate database requests.
ReactDOM.createRoot(document.getElementById('root')!).render(
  import.meta.env.DEV ? (
    <App />
  ) : (
    <React.StrictMode>
      <App />
    </React.StrictMode>
  )
);
