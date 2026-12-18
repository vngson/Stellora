const paths: Record<string, string> = {
  map: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15",
  history: "M3 12a9 9 0 1 0 3-7 M3 4v6h6 M12 7v5l4 2",
  pin: "M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0z M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  shield: "M12 2l8 4v6c0 5-8 10-8 10s-8-5-8-10V6z M8 12l3 3 5-6",
  users:
    "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M18 8a3 3 0 0 1 0 6 M20 21v-2a3 3 0 0 0-2-3",
  phone:
    "M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2 M10 18h4",
  bell: "M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10 M10 21h4",
  settings:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2",
  moon: "M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11z",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2",
  search: "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M15 15l6 6",
  battery: "M3 7h16v10H3z M21 10v4 M6 10v4 M9 10v4 M12 10v4",
  clock: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M12 6v6l4 2",
  target:
    "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16 M12 2v4 M12 18v4 M2 12h4 M18 12h4 M12 10v4 M10 12h4",
  nav: "M3 11l18-8-8 18-2-8z",
  external: "M13 3h8v8 M21 3l-10 10 M10 3H3v18h18v-7",
  refresh: "M20 7a9 9 0 1 0 1 10 M20 3v5h-5",
  plus: "M12 5v14 M5 12h14",
  minus: "M5 12h14",
  fit: "M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6",
  home: "M3 10l9-7 9 7v11H3z M9 21v-8h6v8",
  check: "M4 12l5 5L20 6",
  layers: "M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5",
  chevron: "M9 5l7 7-7 7",
};
export default function Icon({ name }: { name: string }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name] || paths.pin} />
    </svg>
  );
}
