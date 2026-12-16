import React, { createContext, useContext, useState, useCallback } from 'react';

const ToastContext = createContext(null);

/**
 * Global transient toast notification provider (auto-dismisses after 3s).
 * @param {{ children: import('react').ReactNode }} props
 */
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message) => {
    const id = Date.now();
    setToast({ id, message });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3000);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div
          key={toast.id}
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[200] bg-primary border border-primary-hover text-surface px-4 py-2.5 rounded-control text-[13.5px] font-semibold shadow-xl animate-[modalIn_0.2s_var(--ease-spring)]"
        >
          {toast.message}
        </div>
      )}
    </ToastContext.Provider>
  );
}

/**
 * Returns `{ showToast }` from `ToastContext`.
 */
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within a ToastProvider');
  return ctx;
}
