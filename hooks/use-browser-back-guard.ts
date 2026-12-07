'use client';
import { useEffect, useRef } from 'react';
import { installBrowserBackGuard } from '@/lib/browser-back-guard';

export function useBrowserBackGuard(active: boolean, busy: boolean) {
  const busyRef = useRef(busy);
  const navigating = useRef(false);
  useEffect(() => { busyRef.current = busy; }, [busy]);
  useEffect(() => {
    if (!active) { navigating.current = false; return; }
    return installBrowserBackGuard(window, () => !busyRef.current && window.confirm('Leave this page and discard unsaved changes?'), () => navigating.current);
  }, [active]);
  return navigating;
}
