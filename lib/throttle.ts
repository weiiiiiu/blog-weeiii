type Cancelable<A extends unknown[]> = ((...args: A) => void) & {
  cancel: () => void;
};

/**
 * Run at most once per `wait` ms. The last call in a window still runs at the
 * end of it, so the final scroll position is never lost.
 */
export function throttle<A extends unknown[]>(
  fn: (...args: A) => unknown,
  wait: number,
): Cancelable<A> {
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: A;

  const run = () => {
    timer = undefined;
    last = Date.now();
    fn(...pending);
  };
  const throttled = (...args: A) => {
    pending = args;
    const remaining = wait - (Date.now() - last);
    if (remaining <= 0) {
      clearTimeout(timer);
      run();
    } else {
      timer ??= setTimeout(run, remaining);
    }
  };
  throttled.cancel = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  return throttled;
}

/** Run `wait` ms after the last call. */
export function debounce<A extends unknown[]>(
  fn: (...args: A) => unknown,
  wait: number,
): Cancelable<A> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const debounced = (...args: A) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}
