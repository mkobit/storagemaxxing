import type { Project } from "@storagemaxxing/domain/Project";
import { createStore } from "zustand/vanilla";

/** The open project, and the one before it, for an undo or a redo. */
const MAX_PROJECTS = 2;
const MAX_RESULTS = 256;

type ProjectResults<T> = {
  readonly project: Project;
  readonly results: ReadonlyMap<string, T>;
};

/**
 * Keep the results of a pure function of a project and a key.
 *
 * This is safe because a project is immutable: each change makes a new object.
 * Thus the same object always gives the same result. The key must contain all
 * other inputs. The cache has a fixed largest size and is never saved.
 */
export const cacheByProject = <T>(): ((
  project: Project,
  key: string,
  calculate: () => T,
) => T) => {
  const cache = createStore<{ readonly recent: readonly ProjectResults<T>[] }>(
    () => ({ recent: [] }),
  );
  const add = (project: Project, key: string, value: T): T => {
    const { recent } = cache.getState();
    const old = recent.find((item) => item.project === project);
    const others = recent.filter((item) => item.project !== project);
    const results = new Map(
      [...(old?.results ?? []), [key, value] as const].slice(-MAX_RESULTS),
    );
    cache.setState({
      recent: [{ project, results }, ...others].slice(0, MAX_PROJECTS),
    });
    return value;
  };
  return (project, key, calculate) => {
    const found = cache
      .getState()
      .recent.find((item) => item.project === project)
      ?.results.get(key);
    return found ?? add(project, key, calculate());
  };
};
