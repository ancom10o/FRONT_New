import { useEffect, useRef } from 'react';

let openDialogs = 0;
let previousOverflow = '';

/** Keep keyboard focus inside the active dialog and restore it on close. */
export function useDialog<T extends HTMLElement = HTMLDivElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (openDialogs++ === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>(
      'button, input, select, textarea, a[href], [tabindex]'
    )).filter(element => !element.matches(':disabled, [tabindex="-1"], [type="hidden"]') && element.getClientRects().length);
    dialog.tabIndex = -1;
    const frame = requestAnimationFrame(() => {
      if (!dialog.contains(document.activeElement)) (focusable()[0] || dialog).focus();
    });
    const onKey = (event: KeyboardEvent) => {
      if (!dialog.contains(event.target as Node)) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        close.current();
      }
      if (event.key !== 'Tab') return;
      const fields = focusable();
      const first = fields[0];
      const last = fields[fields.length - 1];
      if (!first) { event.preventDefault(); dialog.focus(); }
      else if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    };
    dialog.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      dialog.removeEventListener('keydown', onKey);
      if (--openDialogs === 0) document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open]);
  return ref;
}
