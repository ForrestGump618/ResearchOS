// The dock stays mounted while hidden. Preserve the original trigger across
// project changes, without trapping focus or moving it on each chat update.
const triggers = new WeakMap<HTMLElement, HTMLElement>();

export function attachDeskFocus(panel: HTMLElement) {
  const dock = panel.closest<HTMLElement>(".agentContainer");
  if (!dock) return;
  let frame = 0;
  const sync = () => {
    cancelAnimationFrame(frame);
    if (dock.hidden) {
      const trigger = triggers.get(dock);
      triggers.delete(dock);
      const target =
        trigger?.isConnected && !trigger.closest("[hidden],[inert]")
          ? trigger
          : document.querySelector<HTMLElement>(".agentLaunch[aria-pressed]");
      target?.focus({ preventScroll: true });
      return;
    }
    const current = document.activeElement;
    if (
      current instanceof HTMLElement &&
      current !== document.body &&
      !dock.contains(current)
    )
      triggers.set(dock, current);
    frame = requestAnimationFrame(() => {
      if (!dock.hidden && panel.isConnected) {
        const input =
          panel.querySelector<HTMLElement>(
            ".agentInput textarea:not(:disabled)",
          ) ?? panel.querySelector<HTMLElement>("button:not(:disabled)");
        input?.focus({ preventScroll: true });
      }
    });
  };
  const observer = new MutationObserver(sync);
  observer.observe(dock, { attributes: true, attributeFilter: ["hidden"] });
  if (!dock.hidden) sync();
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
  };
}
