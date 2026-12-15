//! Small shared React hooks.
import { useEffect, useState } from "react";

/** Debounced copy of `value` — updates only after `delay` ms of quiet. */
export function useDebouncedValue<T>(value: T, delay = 200): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}
