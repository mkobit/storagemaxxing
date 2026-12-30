import { useCallback, useState } from "react";

/** The size of an element, and its place on the screen at each moment. */
export const useElementSize = () => {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState<DOMRectReadOnly | null>(null);

  const ref = useCallback((next: HTMLElement | null) => {
    setElement(next);
    if (next === null) return undefined;
    const observer = new ResizeObserver(() =>
      setSize(next.getBoundingClientRect()),
    );
    observer.observe(next);
    return () => observer.disconnect();
  }, []);

  return { ref, element, size };
};
