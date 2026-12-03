/**
 * Wraps an async task so only one run happens at a time: calls made while it's
 * running share that run; calls after it finishes start a new one.
 *
 * The lock is released with .finally() on the stored promise. A try/finally inside
 * an async function can run before the assignment when the task has nothing to
 * await, which would leave a finished promise as the lock and block every later run.
 */
export function singleFlight(task: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  return () => {
    if (running) return running;
    running = task().finally(() => {
      running = null;
    });
    return running;
  };
}
