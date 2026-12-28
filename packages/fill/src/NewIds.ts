/**
 * `count` short IDs from `seed` that are not in `taken`. The IDs are in base 36
 * because long IDs make a shared link much longer.
 */
export const newIds = (
  seed: string,
  count: number,
  taken: ReadonlySet<string>,
): readonly string[] =>
  Array.from(
    { length: count + taken.size },
    (_, index) => `${seed}${index.toString(36)}`,
  )
    .filter((id) => !taken.has(id))
    .slice(0, count);
