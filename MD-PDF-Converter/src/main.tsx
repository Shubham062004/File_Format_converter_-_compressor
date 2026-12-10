import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { applyThemeToDocument, loadSavedThemeSelection } from './themes/themeManager.ts';

applyThemeToDocument(loadSavedThemeSelection());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
