export type Queue = {
  order: number[];
  position: number;
  shuffle: boolean;
  repeat: "off" | "all" | "one";
};

function shuffleAfter(queue: Queue): Queue {
  const order = [...queue.order];
  const start = queue.position + 1;
  for (let i = order.length - 1; i > start; i--) {
    const j = start + Math.floor(Math.random() * (i - start + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { ...queue, order, shuffle: true };
}

export function makeQueue(count: number, first: number, shuffle: boolean): Queue {
  const order = Array.from({ length: count }, (_, index) => index);
  const position = order[first] ?? 0;
  const queue: Queue = { order, position, shuffle: false, repeat: "off" };
  if (!shuffle) return queue;

  // A fresh queue has no history. Include every other track in the shuffle.
  if (position > 0) [order[0], order[position]] = [order[position], order[0]];
  return shuffleAfter({ ...queue, position: 0 });
}

export function setShuffle(queue: Queue, enabled: boolean): Queue {
  if (queue.shuffle === enabled) return queue;
  if (enabled) return shuffleAfter(queue);

  const current = queue.order[queue.position];
  return { ...makeQueue(queue.order.length, current, false), repeat: queue.repeat };
}

export function advance(queue: Queue, direction: 1 | -1, automatic = false): Queue | null {
  const count = queue.order.length;
  if (!count) return null;
  if (automatic && queue.repeat === "one") return queue;

  const next = queue.position + direction;
  if (automatic && queue.repeat === "off" && (next < 0 || next >= count)) return null;
  return { ...queue, position: (next + count) % count };
}
