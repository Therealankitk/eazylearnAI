import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'react-hot-toast';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <App />
        <Toaster
          position={window.matchMedia('(min-width: 768px)').matches ? 'top-right' : 'top-center'}
          containerStyle={{ top: 20, right: 20 }}
          toastOptions={{
            duration: 3500,
            style: {
              background: 'var(--float)',
              color: 'var(--ink)',
              border: '1px solid var(--float-border)',
              borderRadius: '12px',
              boxShadow: 'var(--shadow-lg)',
              backdropFilter: 'blur(20px)',
              fontWeight: 600,
              fontSize: '14px',
              padding: '10px 14px',
            },
            success: { iconTheme: { primary: 'var(--success)', secondary: 'var(--surface)' } },
            error: { iconTheme: { primary: 'var(--danger)', secondary: 'var(--surface)' } },
          }}
        />
      </AuthProvider>
    </ThemeProvider>
  </StrictMode>
);
