const isObject = (value: unknown): value is object =>
  typeof value === "object" && value !== null;

const isSameObject = (a: object, b: object): boolean => {
  const left = new Map(Object.entries(a));
  const right = new Map(Object.entries(b));
  return (
    Array.isArray(a) === Array.isArray(b) &&
    [...new Set([...left.keys(), ...right.keys()])].every((key) =>
      isSameData(left.get(key), right.get(key)),
    )
  );
};

/**
 * Structural equality of plain data. Property order does not matter, and an
 * absent property equals a property that is `undefined`.
 */
export const isSameData = (a: unknown, b: unknown): boolean =>
  a === b || (isObject(a) && isObject(b) && isSameObject(a, b));
