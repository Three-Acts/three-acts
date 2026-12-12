import { useLayoutEffect, useRef } from "react";

/** A delayed response can remove the trigger Base UI already returned focus
 * to. Remember the previous visible order, including pending invitations. */
export function useMemberFocus(actions: string[], canInvite: boolean) {
  const heading = useRef<HTMLHeadingElement>(null);
  const invite = useRef<HTMLButtonElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const focused = useRef<string | undefined>(undefined);
  const previous = useRef({ actions, canInvite });

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { actions, canInvite };
    const id = focused.current;
    const index = id === undefined ? -1 : before.actions.indexOf(id);
    if ((index < 0 || (id && actions.includes(id))) && !(before.canInvite && !canInvite)) return;
    focused.current = undefined;
    const candidates = [...before.actions.slice(index + 1), ...before.actions.slice(0, index).reverse()];
    const restore = () => {
      // The user may already have tabbed into Search or another action.
      if (document.activeElement !== document.body) return;
      const adjacent = candidates.map((candidate) => buttons.current.get(candidate)).find(Boolean);
      (adjacent ?? invite.current ?? document.querySelector<HTMLElement>("[data-access-retry]") ?? heading.current)?.focus();
    };
    // A closing dialog releases its focus trap after this commit.
    restore();
    requestAnimationFrame(restore);
  }, [actions, canInvite]);

  function trigger(id: string) {
    return (button: HTMLButtonElement | null) => {
      if (!button) return;
      const remember = () => { focused.current = id; };
      button.addEventListener("focus", remember);
      buttons.current.set(id, button);
      return () => {
        button.removeEventListener("focus", remember);
        buttons.current.delete(id);
      };
    };
  }
  return { heading, invite, trigger };
}
