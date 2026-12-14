import type { HTMLAttributes } from 'react';

const controls = 'button, a, input, label, select, textarea, summary, [role="button"], [role="link"], [contenteditable="true"], [data-row-ignore]';

export function rowAction(label: string, activate: () => void): HTMLAttributes<HTMLElement> {
  return {
    tabIndex: 0,
    'aria-label': label,
    onClick(event) {
      if (event.defaultPrevented || !(event.target instanceof Element)
          || !event.currentTarget.contains(event.target) || event.target.closest(controls)) return;
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed && selection.containsNode(event.currentTarget, true)) return;
      activate();
    },
    onKeyDown(event) {
      if (event.target !== event.currentTarget || event.repeat || event.defaultPrevented) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        activate();
      }
    },
  };
}
