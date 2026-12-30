/**
 * Coalesce concurrent async work (e.g. session refresh) into one in-flight promise.
 */
export const createSingleFlight = <T>() => {
  let inFlight: Promise<T> | null = null;

  return (run: () => Promise<T>): Promise<T> => {
    if (inFlight) return inFlight;
    inFlight = run().finally(() => {
      inFlight = null;
    });
    return inFlight;
  };
};