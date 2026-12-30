import { useSyncExternalStore } from "react";

const MOBILE_BREAKPOINT = 768;

const mediaQuery = () =>
  typeof window !== "undefined"
    ? window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    : null;

const subscribe = (onStoreChange: () => void) => {
  const mql = mediaQuery();
  if (!mql) return () => undefined;
  mql.addEventListener("change", onStoreChange);
  return () => mql.removeEventListener("change", onStoreChange);
};

const getSnapshot = () => {
  const mql = mediaQuery();
  return mql ? mql.matches : false;
};

const getServerSnapshot = () => false;

export function useIsMobile() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}