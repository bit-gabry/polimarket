import { useState, useRef, useEffect, useCallback } from 'react';
import { useToast } from '../contexts/ToastContext';

/**
 * Copies text to the browser clipboard and manages transient feedback + toast notification.
 * @param {number} [feedbackMs=1800]
 * @returns {{ copied: boolean, copy: (text: string, messages?: { successMessage?: string, errorMessage?: string }) => Promise<boolean> }}
 */
export function useClipboard(feedbackMs = 1800) {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const copy = useCallback(
    async (
      text,
      {
        successMessage = 'Copiato negli appunti',
        errorMessage = 'Impossibile copiare negli appunti',
      } = {}
    ) => {
      if (!text) return false;
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        if (successMessage) showToast(successMessage);
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setCopied(false), feedbackMs);
        return true;
      } catch {
        if (errorMessage) showToast(errorMessage);
        return false;
      }
    },
    [feedbackMs, showToast]
  );

  return { copied, copy };
}
