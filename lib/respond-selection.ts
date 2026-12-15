import { selectedMessageRange } from "./highlights";

export const RESPOND_LABEL = "Respond";

export function mountRespondShortcut() {
  const onKeyDown = (event: KeyboardEvent) => {
    if (
      event.key !== "r" ||
      event.defaultPrevented ||
      event.isComposing ||
      event.repeat ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey
    ) {
      return;
    }

    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || target.closest("input, textarea, select"))
    ) {
      return;
    }
    if (!selectedMessageRange()) return;

    // Use the host's selection action so it supplies the correct message and
    // composer, then dismisses the menu just as it does on a pointer click.
    const buttons = document.querySelectorAll<HTMLButtonElement>(
      '[data-radix-popper-content-wrapper] [data-state="open"] button',
    );
    const actions = [...buttons].filter(
      (button) =>
        button.textContent?.trim() === RESPOND_LABEL &&
        !button.disabled &&
        button.getClientRects().length > 0,
    );
    if (actions.length !== 1) return;

    event.preventDefault();
    event.stopPropagation();
    actions[0].click();
  };

  document.addEventListener("keydown", onKeyDown, true);
  return () => document.removeEventListener("keydown", onKeyDown, true);
}
