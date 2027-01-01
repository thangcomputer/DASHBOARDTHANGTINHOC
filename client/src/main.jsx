import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SWRConfig } from 'swr';
import './index.css';
import './styles/giasutinhoc24h-tokens.css';
import './styles/dewdropStudentTheme.css';
import './styles/giasutinhoc24h-dewdrop.css';
import './styles/darkMode.css';
import './styles/ui-system.css';
import App from './App.jsx';
import { BrowserRouter } from 'react-router-dom';
import { initTelemetry } from './utils/telemetry';
import { applyReduceMotionAttribute } from './utils/motionPreference';

initTelemetry();
applyReduceMotionAttribute();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SWRConfig value={{
      keepPreviousData: true,
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
      shouldRetryOnError: false,
      dedupingInterval: 30_000,
      focusThrottleInterval: 60_000,
    }}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </SWRConfig>
  </StrictMode>,
);
