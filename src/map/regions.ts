/** Regiones conectadas por lados, igual que en los caminos que no cortan esquinas. */
export function terrainRegions(terrain: Uint8Array, width: number, passable: (terrain: number) => boolean): {
  region: Int32Array;
  sizes: number[];
} {
  const region = new Int32Array(terrain.length);
  const sizes = [0];
  const stack: number[] = [];
  for (let start = 0; start < terrain.length; start++) {
    if (region[start] || !passable(terrain[start])) continue;
    const id = sizes.length;
    let size = 0;
    region[start] = id;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop() as number;
      size++;
      const x = i % width;
      for (const j of [i - width, i + width, x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1]) {
        if (j < 0 || j >= terrain.length || region[j] || !passable(terrain[j])) continue;
        region[j] = id;
        stack.push(j);
      }
    }
    sizes.push(size);
  }
  return { region, sizes };
}
