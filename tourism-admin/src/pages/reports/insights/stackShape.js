import { createElement } from 'react';
import { Rectangle } from 'recharts';

// Bar `shape` for stacked columns: rounds the data end (4px) of whichever
// segment is on top in that column, so a column never ends square just
// because the last series happens to be zero there.
export function stackTopShape(keys, key) {
  const index = keys.indexOf(key);
  return function StackSegment(props) {
    const row = props.payload || {};
    const isTop = keys.slice(index + 1).every((k) => !Number(row[k]));
    if (!props.height) return null;
    return createElement(Rectangle, { ...props, radius: isTop ? [4, 4, 0, 0] : 0 });
  };
}
