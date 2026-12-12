import { useCallback, useState } from "react";

/**
 * A dialog's open state and what it's about. The subject stays while the
 * dialog animates closed, so its title doesn't blank, and each opening gets a
 * new key so the dialog starts with fresh fields.
 */
export function useDialog<T = undefined>(available = true) {
  const [state, setState] = useState<{ key: number; open: boolean; subject?: T }>({ key: 0, open: false });
  const hide = useCallback(() => setState((current) => ({ ...current, open: false })), []);
  const show = useCallback((subject?: T) => setState(({ key }) => ({ key: key + 1, open: true, subject })), []);
  // Forget the old subject on a downgrade so restoring access cannot reopen it.
  if (!available && state.open) setState({ key: state.key, open: false });
  return { ...state, hide, show };
}
