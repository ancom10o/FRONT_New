import type { Change } from '../../components/common/ConfirmDialog';
import { fieldLabel, renderValue } from '../../components/common/profileFields';

export function profileChanges(before: Record<string, unknown> | null | undefined, after: Record<string, unknown>): Change[] {
  const changes: Change[] = [];
  for (const [key, value] of Object.entries(after)) {
    if (key === 'avatarUrl') continue;
    const oldValue = renderValue(before?.[key]);
    const newValue = renderValue(value);
    if (oldValue !== newValue) changes.push([fieldLabel(key), oldValue, newValue]);
  }
  return changes;
}
