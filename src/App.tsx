import { useEffect, type CSSProperties } from 'react';
import toast, { Toaster, ToastBar } from 'react-hot-toast';
import { MainApp } from '@/components/MainApp';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { TooltipProvider } from '@/components/ui/Tooltip';
import { bindAudioUnlock } from '@/utils/appSound';

const toastBaseStyle: CSSProperties = {
  background: 'hsl(var(--popover))',
  color: 'hsl(var(--popover-foreground))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '8px',
  boxShadow: '0 4px 12px rgb(0 0 0 / 12%)',
  fontSize: '14px',
  fontWeight: '400',
};

function App() {
  useEffect(() => {
    bindAudioUnlock();
  }, []);

  return (
    <ErrorBoundary>
      <TooltipProvider delayDuration={300}>
        <MainApp />
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 2000,
            style: toastBaseStyle,
            loading: {
              duration: Number.POSITIVE_INFINITY,
            },
            success: {
              duration: 2000,
              iconTheme: {
                primary: '#16a34a',
                secondary: 'hsl(var(--popover))',
              },
            },
            error: {
              duration: 3000,
              iconTheme: {
                primary: 'hsl(var(--destructive))',
                secondary: 'hsl(var(--popover))',
              },
            },
          }}
        >
          {(t) => (
            <ToastBar toast={t}>
              {({ icon, message }) => {
                const dismissible = t.type !== 'loading';
                return (
                  <div
                    role={dismissible ? 'button' : undefined}
                    tabIndex={dismissible ? 0 : undefined}
                    onClick={() => {
                      if (dismissible) toast.dismiss(t.id);
                    }}
                    onKeyDown={(e) => {
                      if (!dismissible) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toast.dismiss(t.id);
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      cursor: dismissible ? 'pointer' : 'default',
                    }}
                    title={dismissible ? '点击关闭' : undefined}
                  >
                    {icon}
                    {message}
                  </div>
                );
              }}
            </ToastBar>
          )}
        </Toaster>
      </TooltipProvider>
    </ErrorBoundary>
  );
}

export default App;
