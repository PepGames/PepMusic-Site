const lines = {
  share: "M12 15V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2",
  shuffle: "M3 6h2.4c5.7 0 7.5 12 13 12H21m-3-3 3 3-3 3 M3 18h2.4c2.3 0 3.5-2 4-3m5-6c1-2 2.2-3 4-3H21m-3-3 3 3-3 3",
  repeat: "M3 11V9a4 4 0 0 1 4-4h13m-3-3 3 3-3 3 M21 13v2a4 4 0 0 1-4 4H4m3 3-3-3 3-3",
  one: "M3 11V9a4 4 0 0 1 4-4h13m-3-3 3 3-3 3 M21 13v2a4 4 0 0 1-4 4H4m3 3-3-3 3-3 M10 11l2.5-1.5v5",
  queue: "M3 5h18M3 11h10M3 17h10M17 13l5 3.5-5 3.5z",
  speaker: "M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6M19 6q6 6 0 12",
  muted: "M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5",
  close: "M6 6l12 12M18 6 6 18",
  up: "M5 15l7-7 7 7",
  down: "M5 9l7 7 7-7",
};

const shapes = {
  play: "M6.5 3.6c0-.9.9-1.3 1.7-.8l13.1 8.3c.7.4.7 1.4 0 1.8L8.2 21.2c-.8.5-1.7 0-1.7-.8z",
  pause: "M5 4h5v16H5zM14 4h5v16h-5z",
  previous: "M4 4h2.8v16H4zM20 4 7.5 12 20 20z",
  next: "M17.2 4H20v16h-2.8zM4 4l12.5 8L4 20z",
};

export function Icon({ name }: { name: keyof typeof lines | keyof typeof shapes }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {name in shapes ? <path fill="currentColor" d={shapes[name as keyof typeof shapes]} /> :
      <path d={lines[name as keyof typeof lines]} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" />}
  </svg>;
}
