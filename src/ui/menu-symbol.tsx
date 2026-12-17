/** Símbolos de la navegación principal (espadas, libro, estandarte, cofre, rueda, torre). */
const PATHS = {
  new: 'M3 3l4 1 12 13-2 2L4 7zM14 20l6-6m-2 4 3 3M14 8l3-4 4-1-1 4-4 3M9 14l-4 5-1-1 4-5m-4 1 6 6m-4-2-3 3',
  tutorial: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M6 9l3 1m6 0 3-1m-12 4 3 1m6 0 3-1',
  resume: 'M5 22V3h9l1 2h6l-3 4 3 5h-7l-1-2H5',
  load: 'M3 10V8c0-2 2-4 4-4h10c2 0 4 2 4 4v2zm0 0v9h18v-9M7 5v14M17 5v14m-7-9v4h4v-4',
  options: 'M10 2h4l1 3 2 1 3-1 2 4-3 2v2l3 2-2 4-3-1-2 1-1 3h-4l-1-3-2-1-3 1-2-4 3-2v-2L2 9l2-4 3 1 2-1zM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  gallery: 'M4 3h3v4h3V3h4v4h3V3h3v7l-3 2 1 7 2 2H4l2-2 1-7-3-2zM7 12h10M11 21v-5h2v5',
};

export function MenuSymbol({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
