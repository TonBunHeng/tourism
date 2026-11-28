import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initAppearance } from './utils/Theme';

// Apply saved appearance preferences synchronously before first paint
initAppearance();

const root = createRoot(document.getElementById('root'));

root.render(
  <StrictMode>
    <App />
  </StrictMode>
)