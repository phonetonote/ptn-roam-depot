import React from "react";

// useState plus a second setter that only applies the last value it got once `wait` ms pass
// without another call. Returns [value, setDebounced, setNow]. Both setters keep their
// identity across renders, and a pending update is dropped on unmount.
export const useDebouncedState = <T>(
  initialState: T,
  wait: number
): [T, (value: T) => void, React.Dispatch<React.SetStateAction<T>>] => {
  const [value, setValue] = React.useState(initialState);
  const timeout = React.useRef<number>();

  React.useEffect(() => () => window.clearTimeout(timeout.current), []);

  const setDebounced = React.useCallback(
    (next: T) => {
      window.clearTimeout(timeout.current);
      timeout.current = window.setTimeout(() => setValue(() => next), wait);
    },
    [wait]
  );

  return [value, setDebounced, setValue];
};
