export interface PixelVoxelCell {
  x: number;
  y: number;
  normX: number;
  normY: number;
  charIndex: number;
  seed: number;
}

const PIXEL_GLYPHS: Record<string, readonly string[]> = {
  M: [
    "110000011",
    "111000111",
    "111101111",
    "110111011",
    "110010011",
    "110000011",
    "110000011",
    "110000011",
    "110000011",
    "110000011",
    "110000011",
  ],
  i: [
    "0110",
    "0110",
    "0000",
    "1110",
    "0110",
    "0110",
    "0110",
    "0110",
    "0110",
    "0110",
    "1111",
  ],
  r: [
    "000000",
    "000000",
    "000000",
    "110111",
    "111101",
    "110000",
    "110000",
    "110000",
    "110000",
    "110000",
    "110000",
  ],
  " ": [
    "00000",
    "00000",
    "00000",
    "00000",
    "00000",
    "00000",
    "00000",
    "00000",
    "00000",
    "00000",
    "00000",
  ],
  F: [
    "11111111",
    "11111111",
    "11000000",
    "11000000",
    "11111100",
    "11111100",
    "11000000",
    "11000000",
    "11000000",
    "11000000",
    "11000000",
  ],
  a: [
    "0000000",
    "0000000",
    "0000000",
    "0111110",
    "0000011",
    "0111111",
    "1100011",
    "1100011",
    "1100011",
    "1100111",
    "0111111",
  ],
  w: [
    "000000000",
    "000000000",
    "000000000",
    "110000011",
    "110000011",
    "110010011",
    "110111011",
    "110101011",
    "111101111",
    "011000110",
    "011000110",
  ],
  d: [
    "0000011",
    "0000011",
    "0000011",
    "0111111",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100011",
    "1100111",
    "0111111",
  ],
};

function hashSeed(index: number): number {
  const x = Math.sin(index * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates centered 3D lattice coordinates for a crisp pixel-format string.
 */
export function buildPixelWordmark(
  text = "Mir Fawad",
  cellStep = 0.088,
  letterGapCols = 2
): {
  cells: PixelVoxelCell[];
  width: number;
  height: number;
} {
  const rows = 11;
  const raw: { col: number; row: number; charIndex: number }[] = [];

  let colOffset = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const glyph = PIXEL_GLYPHS[ch] ?? PIXEL_GLYPHS[" "];
    const cols = glyph[0].length;

    for (let r = 0; r < rows; r++) {
      const line = glyph[r];
      for (let c = 0; c < cols; c++) {
        if (line[c] === "1") {
          raw.push({ col: colOffset + c, row: r, charIndex: i });
        }
      }
    }

    colOffset += cols + (ch === " " ? 0 : letterGapCols);
  }

  const totalCols = Math.max(1, colOffset - letterGapCols);
  const width = (totalCols - 1) * cellStep;
  const height = (rows - 1) * cellStep;

  const cells: PixelVoxelCell[] = raw.map((item, idx) => {
    const normX = totalCols > 1 ? item.col / (totalCols - 1) : 0.5;
    const normY = rows > 1 ? 1 - item.row / (rows - 1) : 0.5;
    return {
      x: (item.col - (totalCols - 1) / 2) * cellStep,
      y: ((rows - 1) / 2 - item.row) * cellStep,
      normX,
      normY,
      charIndex: item.charIndex,
      seed: hashSeed(idx + 1),
    };
  });

  return { cells, width, height };
}
