import { debounce, throttle } from "lib/throttle";

// ESM mode: the jest object is not a global.
const jest = (import.meta as unknown as { jest: typeof globalThis.jest }).jest;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("throttle", () => {
  test("runs immediately, then once more with the latest args", () => {
    const fn = jest.fn();
    const t = throttle(fn, 100);
    t(1);
    t(2);
    t(3);
    expect(fn.mock.calls).toEqual([[1]]);
    jest.advanceTimersByTime(100);
    expect(fn.mock.calls).toEqual([[1], [3]]); // the final scroll position is kept
  });

  test("cancel drops the pending trailing call", () => {
    const fn = jest.fn();
    const t = throttle(fn, 100);
    t(1);
    t(2);
    t.cancel();
    jest.advanceTimersByTime(200);
    expect(fn.mock.calls).toEqual([[1]]);
  });
});

describe("debounce", () => {
  test("runs once after the last call", () => {
    const fn = jest.fn();
    const d = debounce(fn, 100);
    d(1);
    jest.advanceTimersByTime(50);
    d(2);
    jest.advanceTimersByTime(99);
    expect(fn).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(fn.mock.calls).toEqual([[2]]);
  });
});
