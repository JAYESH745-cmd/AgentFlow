type BackEvent = { stopImmediatePropagation(): void };
type GuardHistory = { state: unknown; pushState(data: unknown, unused: string, url?: string | URL | null): void; back(): void };
type GuardEnvironment = {
  history: GuardHistory;
  location: { href: string };
  addEventListener(type: 'popstate', listener: (event: BackEvent) => void, capture?: boolean): void;
  removeEventListener(type: 'popstate', listener: (event: BackEvent) => void, capture?: boolean): void;
  setTimeout(handler: () => void, timeout: number): number;
  clearTimeout(id: number): void;
};

// A same-URL history entry gives the app a chance to ask before traversing
// away. The listener is installed in capture phase before the Next.js router.
export function installBrowserBackGuard(env: GuardEnvironment, shouldLeave: () => boolean, skipCleanup: () => boolean) {
  const url = env.location.href;
  const marker = `agentflow-${Math.random().toString(36).slice(2)}`;
  let inserted = false;
  let bypass = false;
  const push = () => { env.history.pushState({ agentFlowGuard: marker }, '', url); inserted = true; };
  const timer = env.setTimeout(push, 0);
  const onPop = (event: BackEvent) => {
    if (!inserted || bypass) return;
    event.stopImmediatePropagation();
    inserted = false;
    if (shouldLeave()) {
      bypass = true;
      env.history.back();
    } else {
      push();
    }
  };
  env.addEventListener('popstate', onPop, true);
  return () => {
    env.clearTimeout(timer);
    env.removeEventListener('popstate', onPop, true);
    const state = env.history.state as { agentFlowGuard?: string } | null;
    if (inserted && !skipCleanup() && env.location.href === url && state?.agentFlowGuard === marker) env.history.back();
  };
}
