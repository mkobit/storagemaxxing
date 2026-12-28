import { createStore } from "zustand/vanilla";

/** Run asynchronous tasks one after the other, in the order of the calls. */
export const createTaskQueue = (): (<T>(
  task: () => Promise<T>,
) => Promise<T>) => {
  const queue = createStore<{ readonly last: Promise<unknown> }>(() => ({
    last: Promise.resolve(),
  }));
  return (task) => {
    const run = queue.getState().last.then(task);
    queue.setState({ last: run.catch(() => undefined) });
    return run;
  };
};
