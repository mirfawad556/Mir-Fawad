/**
 * Custom glowing emerald isometric SVG schematic diagrams for the 4 Section 02 cards.
 * Each SVG renders in viewBox="0 0 240 164" with solid crisp wireframe geometry and
 * layered `.svg-flow-pulse` overlay tracks for continuous stroke-dashoffset data pulses.
 */

interface IsoPoint {
  x: number;
  y: number;
}

function isoProject(
  cx: number,
  cy: number,
  x: number,
  y: number,
  z: number,
  scale = 1
): IsoPoint {
  const cos30 = 0.8660254;
  return {
    x: +(cx + (x - y) * cos30 * scale).toFixed(2),
    y: +(cy + (x + y) * 0.5 * scale - z * scale).toFixed(2),
  };
}

function pts(list: IsoPoint[]): string {
  return list.map((p) => `${p.x},${p.y}`).join(" ");
}

function buildIsoBoxSvg(
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  dz: number,
  scale = 1,
  topFill = "rgba(16, 185, 129, 0.14)",
  leftFill = "rgba(11, 64, 45, 0.34)",
  rightFill = "rgba(8, 38, 28, 0.42)",
  stroke = "#5eead4"
): string {
  const p = (x: number, y: number, z: number) => isoProject(cx, cy, x, y, z, scale);

  const t00 = p(0, 0, dz);
  const t10 = p(dx, 0, dz);
  const t11 = p(dx, dy, dz);
  const t01 = p(0, dy, dz);

  const b10 = p(dx, 0, 0);
  const b11 = p(dx, dy, 0);
  const b01 = p(0, dy, 0);

  return `
    <polygon points="${pts([t00, t10, t11, t01])}" fill="${topFill}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round" />
    <polygon points="${pts([t01, t11, b11, b01])}" fill="${leftFill}" stroke="${stroke}" stroke-width="1.15" stroke-linejoin="round" />
    <polygon points="${pts([t10, t11, b11, b10])}" fill="${rightFill}" stroke="${stroke}" stroke-width="1.15" stroke-linejoin="round" />
  `;
}

/** Card 01: AI & RAG — user input -> translucent vector particle cube -> 3 retrieval nodes -> neural net */
function buildRagSchematic(): string {
  // Isometric cube centered around (100, 82)
  const cx = 100;
  const cy = 82;
  const r = 36;
  const dx = r * 0.866;
  const dy = r * 0.5;

  const top = `${cx},${cy - r} ${cx + dx},${cy - dy} ${cx},${cy} ${cx - dx},${cy - dy}`;
  const left = `${cx - dx},${cy - dy} ${cx},${cy} ${cx},${cy + r} ${cx - dx},${cy + dy}`;
  const right = `${cx},${cy} ${cx + dx},${cy - dy} ${cx + dx},${cy + dy} ${cx},${cy + r}`;

  const particles: Array<[number, number, number, string]> = [
    [92, 62, 1.5, "#a7f3d0"],
    [106, 56, 1.2, "#34d399"],
    [82, 74, 1.6, "#a7f3d0"],
    [98, 74, 1.9, "#ecfdf5"],
    [114, 70, 1.4, "#a7f3d0"],
    [88, 86, 1.2, "#34d399"],
    [104, 86, 1.7, "#a7f3d0"],
    [120, 82, 1.3, "#34d399"],
    [95, 97, 1.5, "#a7f3d0"],
    [110, 96, 1.2, "#ecfdf5"],
    [77, 89, 1.1, "#34d399"],
    [102, 108, 1.3, "#34d399"],
  ];

  const nnL1 = [58, 82, 106];
  const nnL2 = [50, 71, 93, 114];
  const nnL3 = [66, 82, 98];

  const nnEdges: string[] = [];
  for (const y1 of nnL1) {
    for (const y2 of nnL2) {
      nnEdges.push(
        `<line x1="188" y1="${y1}" x2="205" y2="${y2}" stroke="rgba(110, 231, 183, 0.36)" stroke-width="0.85" />`
      );
    }
  }
  for (const y2 of nnL2) {
    for (const y3 of nnL3) {
      nnEdges.push(
        `<line x1="205" y1="${y2}" x2="222" y2="${y3}" stroke="rgba(110, 231, 183, 0.36)" stroke-width="0.85" />`
      );
    }
  }

  return `
    <svg class="schematic-svg schematic-svg--rag" viewBox="0 0 240 164" fill="none" aria-hidden="true">
      <!-- Subtle perspective glow backdrop -->
      <ellipse cx="100" cy="84" rx="46" ry="42" fill="rgba(16, 185, 129, 0.08)" />

      <!-- User icon -->
      <circle cx="21" cy="73" r="5.5" stroke="#a7f3d0" stroke-width="1.25" fill="rgba(16, 185, 129, 0.1)" />
      <path d="M 11 93 C 11 84.5, 31 84.5, 31 93" stroke="#a7f3d0" stroke-width="1.25" stroke-linecap="round" />

      <!-- Entry arrow -->
      <path d="M 35 82 L 58 82" stroke="rgba(52, 211, 153, 0.65)" stroke-width="1.3" stroke-linecap="round" />
      <path class="svg-flow-pulse" d="M 35 82 L 58 82" stroke="#a7f3d0" stroke-width="1.5" stroke-linecap="round" />
      <path d="M 54 78.5 L 59 82 L 54 85.5" stroke="#a7f3d0" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />

      <!-- Translucent isometric vector cube -->
      <polygon points="${top}" fill="rgba(16, 185, 129, 0.16)" stroke="#6ee7b7" stroke-width="1.25" stroke-linejoin="round" />
      <polygon points="${left}" fill="rgba(12, 58, 42, 0.36)" stroke="#6ee7b7" stroke-width="1.25" stroke-linejoin="round" />
      <polygon points="${right}" fill="rgba(9, 44, 33, 0.44)" stroke="#a7f3d0" stroke-width="1.25" stroke-linejoin="round" />
      <!-- Back wireframe axes inside translucent cube -->
      <path d="M ${cx} ${cy - r} L ${cx} ${cy} M ${cx - dx} ${cy + dy} L ${cx} ${cy} M ${cx + dx} ${cy + dy} L ${cx} ${cy}" stroke="rgba(167, 243, 208, 0.25)" stroke-width="0.9" stroke-dasharray="2 2" />

      <!-- Glowing vector particles inside cube -->
      ${particles
        .map(
          ([x, y, rad, col], idx) =>
            `<circle class="svg-pulse-dot" style="--dot-delay:${(idx * 0.19).toFixed(2)}s" cx="${x}" cy="${y}" r="${rad}" fill="${col}" />`
        )
        .join("")}

      <!-- 3 retrieval output branches -->
      ${[66, 82, 98]
        .map(
          (y, idx) => `
        <path d="M 132 ${76 + idx * 6} L 154 ${y}" stroke="rgba(52, 211, 153, 0.55)" stroke-width="1.15" />
        <path class="svg-flow-pulse" style="--flow-delay:${(idx * 0.28).toFixed(2)}s" d="M 132 ${76 + idx * 6} L 154 ${y}" stroke="#a7f3d0" stroke-width="1.4" stroke-linecap="round" />
        <path d="M 150.5 ${y - 2.6} L 154.5 ${y} L 150.5 ${y + 2.6}" stroke="#a7f3d0" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" />
        <rect x="158" y="${y - 4.5}" width="9" height="9" rx="1.8" fill="rgba(16, 185, 129, 0.18)" stroke="#6ee7b7" stroke-width="1.15" />
        <line x1="167" y1="${y}" x2="188" y2="${nnL1[idx]}" stroke="rgba(110, 231, 183, 0.52)" stroke-width="1" />
      `
        )
        .join("")}

      <!-- Neural network graph -->
      ${nnEdges.join("")}
      <path class="svg-flow-pulse" d="M 188 82 L 205 71 L 222 82" stroke="#a7f3d0" stroke-width="1.2" stroke-linecap="round" />
      ${nnL1
        .map((y) => `<circle cx="188" cy="${y}" r="2.6" fill="#062218" stroke="#a7f3d0" stroke-width="1.15" />`)
        .join("")}
      ${nnL2
        .map((y) => `<circle cx="205" cy="${y}" r="2.6" fill="#062218" stroke="#6ee7b7" stroke-width="1.15" />`)
        .join("")}
      ${nnL3
        .map((y) => `<circle cx="222" cy="${y}" r="2.6" fill="#34d399" stroke="#a7f3d0" stroke-width="1.15" />`)
        .join("")}
    </svg>
  `;
}

/** Card 02: Full-Stack — isometric browser UI -> central server block -> DB cylinder & service nodes */
function buildFullStackSchematic(): string {
  // Top tilted UI browser window (isometric flat slab)
  const browser = buildIsoBoxSvg(120, 44, 46, 36, 4.5, 1, "rgba(16, 185, 129, 0.20)", "rgba(11, 64, 45, 0.45)", "rgba(8, 38, 28, 0.55)", "#a7f3d0");
  // Inner wireframe cards inside the browser top face
  const wP0 = isoProject(120, 44, 6, 8, 4.7);
  const wP1 = isoProject(120, 44, 40, 8, 4.7);
  const wPane1 = [
    isoProject(120, 44, 7, 14, 4.7),
    isoProject(120, 44, 21, 14, 4.7),
    isoProject(120, 44, 21, 29, 4.7),
    isoProject(120, 44, 7, 29, 4.7),
  ];
  const wPane2 = [
    isoProject(120, 44, 25, 14, 4.7),
    isoProject(120, 44, 39, 14, 4.7),
    isoProject(120, 44, 39, 29, 4.7),
    isoProject(120, 44, 25, 29, 4.7),
  ];

  // Middle server block
  const server = buildIsoBoxSvg(114, 92, 34, 26, 13, 1, "rgba(16, 185, 129, 0.16)", "rgba(11, 64, 45, 0.48)", "rgba(8, 36, 26, 0.56)", "#6ee7b7");
  const led1 = isoProject(114, 92, 6, 26, 7);
  const led2 = isoProject(114, 92, 11, 26, 7);

  // Bottom worker service boxes on right
  const svc1 = buildIsoBoxSvg(112, 134, 22, 18, 8, 1);
  const svc2 = buildIsoBoxSvg(160, 120, 22, 18, 7, 1);

  return `
    <svg class="schematic-svg schematic-svg--fullstack" viewBox="0 0 240 164" fill="none" aria-hidden="true">
      <ellipse cx="120" cy="88" rx="64" ry="52" fill="rgba(16, 185, 129, 0.06)" />

      <!-- Isometric Browser UI Top -->
      ${browser}
      <line x1="${wP0.x}" y1="${wP0.y}" x2="${wP1.x}" y2="${wP1.y}" stroke="rgba(167, 243, 208, 0.55)" stroke-width="0.9" />
      <polygon points="${pts(wPane1)}" fill="rgba(52, 211, 153, 0.1)" stroke="rgba(167, 243, 208, 0.5)" stroke-width="0.85" />
      <polygon points="${pts(wPane2)}" fill="rgba(52, 211, 153, 0.08)" stroke="rgba(167, 243, 208, 0.5)" stroke-width="0.85" />

      <!-- Bidirectional links: Browser <-> Server -->
      <path d="M 96 63 L 96 77 M 140 63 L 140 77" stroke="rgba(52, 211, 153, 0.65)" stroke-width="1.2" />
      <path class="svg-flow-pulse" d="M 96 63 L 96 77 M 140 77 L 140 63" stroke="#a7f3d0" stroke-width="1.45" stroke-linecap="round" />
      <path d="M 93 73.5 L 96 77.5 L 99 73.5 M 137 66.5 L 140 62.5 L 143 66.5" stroke="#a7f3d0" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" />

      <!-- Central Server Block -->
      ${server}
      <circle class="svg-pulse-dot" cx="${led1.x}" cy="${led1.y}" r="1.4" fill="#a7f3d0" />
      <circle cx="${led2.x}" cy="${led2.y}" r="1.4" fill="#34d399" />

      <!-- Database Cylinder (Left) -->
      <path d="M 42 103 L 42 132 A 20 8.5 0 0 0 82 132 L 82 103 Z" fill="rgba(11, 52, 38, 0.52)" stroke="#6ee7b7" stroke-width="1.2" />
      <ellipse cx="62" cy="103" rx="20" ry="8.5" fill="rgba(16, 185, 129, 0.22)" stroke="#a7f3d0" stroke-width="1.2" />
      <path d="M 42 113 A 20 8.5 0 0 0 82 113 M 42 123 A 20 8.5 0 0 0 82 123" stroke="rgba(110, 231, 183, 0.5)" stroke-width="1" />

      <!-- Bidirectional Link: DB <-> Server -->
      <path d="M 85 111 L 101 102" stroke="rgba(52, 211, 153, 0.65)" stroke-width="1.2" />
      <path class="svg-flow-pulse" style="--flow-delay:0.35s" d="M 85 111 L 101 102" stroke="#a7f3d0" stroke-width="1.45" stroke-linecap="round" />
      <path d="M 86 106.5 L 84 111.5 L 89.5 112" stroke="#a7f3d0" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" />

      <!-- Bottom Worker / API Nodes -->
      ${svc1}
      ${svc2}

      <!-- Links: Server <-> Worker Nodes -->
      <path d="M 122 111 L 122 126 M 139 103 L 158 114" stroke="rgba(52, 211, 153, 0.65)" stroke-width="1.2" />
      <path class="svg-flow-pulse" style="--flow-delay:0.55s" d="M 122 111 L 122 126 M 139 103 L 158 114" stroke="#a7f3d0" stroke-width="1.45" stroke-linecap="round" />
      <path d="M 119 122.5 L 122 126.5 L 125 122.5 M 153.5 114.5 L 158.5 114.5 L 156.5 110" stroke="#a7f3d0" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  `;
}

/** Card 03: Production — code badge splitting into wireframe globe with orbital rings, LIVE pill, and twin racks */
function buildProductionSchematic(): string {
  const rackBack = buildIsoBoxSvg(185, 56, 13, 12, 34, 1, "rgba(16, 185, 129, 0.2)", "rgba(10, 48, 35, 0.55)", "rgba(7, 30, 22, 0.62)", "#6ee7b7");
  const rackFront = buildIsoBoxSvg(208, 72, 13, 12, 34, 1, "rgba(16, 185, 129, 0.24)", "rgba(10, 48, 35, 0.55)", "rgba(7, 30, 22, 0.62)", "#a7f3d0");

  return `
    <svg class="schematic-svg schematic-svg--production" viewBox="0 0 240 164" fill="none" aria-hidden="true">
      <ellipse cx="122" cy="82" rx="50" ry="44" fill="rgba(16, 185, 129, 0.08)" />

      <!-- Code Badge </> -->
      <rect x="14" y="68" width="32" height="24" rx="5" fill="rgba(12, 34, 26, 0.72)" stroke="#6ee7b7" stroke-width="1.25" />
      <text x="30" y="83.5" text-anchor="middle" fill="#a7f3d0" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">&lt;/&gt;</text>

      <!-- Forking Pipeline Branches -->
      <path d="M 46 80 L 55 80 L 55 66 L 88 66 M 55 80 L 55 95 L 88 95" stroke="rgba(52, 211, 153, 0.62)" stroke-width="1.2" stroke-linejoin="round" />
      <path class="svg-flow-pulse" d="M 46 80 L 55 80 L 55 66 L 88 66" stroke="#a7f3d0" stroke-width="1.45" stroke-linecap="round" />
      <path class="svg-flow-pulse" style="--flow-delay:0.4s" d="M 46 80 L 55 80 L 55 95 L 88 95" stroke="#a7f3d0" stroke-width="1.45" stroke-linecap="round" />
      <!-- Play Chevrons -->
      <polygon points="64,62.5 70,66 64,69.5" fill="rgba(167, 243, 208, 0.25)" stroke="#a7f3d0" stroke-width="0.95" />
      <polygon points="73,62.5 79,66 73,69.5" fill="rgba(167, 243, 208, 0.25)" stroke="#a7f3d0" stroke-width="0.95" />
      <polygon points="64,91.5 70,95 64,98.5" fill="rgba(167, 243, 208, 0.25)" stroke="#a7f3d0" stroke-width="0.95" />
      <polygon points="73,91.5 79,95 73,98.5" fill="rgba(167, 243, 208, 0.25)" stroke="#a7f3d0" stroke-width="0.95" />

      <!-- Wireframe Globe & Orbital Rings -->
      <circle cx="122" cy="80" r="28" fill="rgba(16, 185, 129, 0.14)" stroke="#6ee7b7" stroke-width="1.25" />
      <ellipse cx="122" cy="80" rx="13" ry="28" stroke="rgba(167, 243, 208, 0.45)" stroke-width="0.95" />
      <line x1="94" y1="80" x2="150" y2="80" stroke="rgba(167, 243, 208, 0.4)" stroke-width="0.95" />
      <path d="M 98 67 Q 122 74 146 67 M 98 93 Q 122 86 146 93" stroke="rgba(167, 243, 208, 0.35)" stroke-width="0.9" />

      <ellipse cx="122" cy="80" rx="39" ry="13" transform="rotate(-24 122 80)" stroke="#a7f3d0" stroke-width="1.15" />
      <ellipse cx="122" cy="80" rx="38" ry="12" transform="rotate(27 122 80)" stroke="rgba(110, 231, 183, 0.6)" stroke-width="1.05" />
      <circle class="svg-pulse-dot" cx="95" cy="59" r="2.2" fill="#ecfdf5" />
      <circle class="svg-pulse-dot" style="--dot-delay:0.45s" cx="151" cy="70" r="2.1" fill="#a7f3d0" />

      <!-- • LIVE Pill Badge -->
      <rect x="136" y="114" width="44" height="17" rx="5" fill="rgba(6, 26, 19, 0.88)" stroke="#6ee7b7" stroke-width="1.1" />
      <circle class="svg-pulse-dot" cx="145" cy="122.5" r="2.3" fill="#34d399" />
      <text x="163.5" y="125.6" text-anchor="middle" fill="#a7f3d0" font-family="JetBrains Mono, monospace" font-size="7.8" font-weight="600" letter-spacing="0.08em">LIVE</text>

      <!-- Globe -> Twin Server Racks -->
      <path d="M 150 75 L 170 62 M 150 82 L 191 82" stroke="rgba(52, 211, 153, 0.62)" stroke-width="1.15" />
      <path class="svg-flow-pulse" style="--flow-delay:0.25s" d="M 150 75 L 170 62 M 150 82 L 191 82" stroke="#a7f3d0" stroke-width="1.4" stroke-linecap="round" />

      <!-- Twin Server Racks -->
      ${rackBack}
      ${rackFront}
    </svg>
  `;
}

/** Card 04: Hardware — glowing microchip IC surrounded by PCB traces, logic gates, and square wave monitor */
function buildHardwareSchematic(): string {
  const icX = 96;
  const icY = 60;
  const icS = 44;

  // Generate 4 pins on each edge of the IC
  const pinOffsets = [9, 18, 26, 35];
  const pins = pinOffsets
    .map(
      (off) => `
      <line x1="${icX + off}" y1="${icY - 6}" x2="${icX + off}" y2="${icY}" stroke="#a7f3d0" stroke-width="1.4" />
      <line x1="${icX + off}" y1="${icY + icS}" x2="${icX + off}" y2="${icY + icS + 6}" stroke="#a7f3d0" stroke-width="1.4" />
      <line x1="${icX - 6}" y1="${icY + off}" x2="${icX}" y2="${icY + off}" stroke="#a7f3d0" stroke-width="1.4" />
      <line x1="${icX + icS}" y1="${icY + off}" x2="${icX + icS + 6}" y2="${icY + off}" stroke="#a7f3d0" stroke-width="1.4" />
    `
    )
    .join("");

  const tracePaths = [
    // Upper left into logic gate -> pad
    "M 90 69 L 74 69 L 62 52 L 42 52",
    // Mid left traces
    "M 90 78 L 62 78 L 48 69 L 26 69",
    "M 90 86 L 56 86 L 44 96 L 24 96",
    // Lower left into logic gate -> pad
    "M 90 95 L 76 95 L 62 114 L 40 114",
    // Top vertical PCB traces
    "M 105 54 L 105 32 L 94 21 L 94 14",
    "M 114 54 L 114 26",
    "M 122 54 L 122 36 L 134 24",
    // Right PCB traces to oscilloscope & jumper pins
    "M 146 69 L 160 69 L 168 58 L 168 50",
    "M 146 78 L 184 78 L 194 69 L 214 69",
    "M 146 86 L 196 86 L 208 94 L 220 94",
    "M 146 95 L 166 95 L 178 112 L 196 112",
    // Bottom vertical traces
    "M 105 110 L 105 130 L 94 141",
    "M 114 110 L 114 146",
    "M 122 110 L 122 132 L 136 144",
    "M 131 110 L 131 124 L 146 134",
  ];

  const vias: Array<[number, number]> = [
    [26, 69],
    [24, 96],
    [94, 14],
    [114, 26],
    [134, 24],
    [214, 69],
    [220, 94],
    [94, 141],
    [114, 146],
    [136, 144],
    [146, 134],
  ];

  return `
    <svg class="schematic-svg schematic-svg--hardware" viewBox="0 0 240 164" fill="none" aria-hidden="true">
      <rect x="82" y="46" width="72" height="72" rx="18" fill="rgba(16, 185, 129, 0.08)" />

      <!-- Base PCB Circuit Traces -->
      ${tracePaths
        .map(
          (d) =>
            `<path d="${d}" stroke="rgba(52, 211, 153, 0.56)" stroke-width="1.15" stroke-linejoin="round" stroke-linecap="round" />`
        )
        .join("")}

      <!-- Animated Signal Pulses on Key Traces -->
      <path class="svg-flow-pulse" d="M 90 69 L 74 69 L 62 52 L 42 52" stroke="#a7f3d0" stroke-width="1.35" stroke-linecap="round" />
      <path class="svg-flow-pulse" style="--flow-delay:0.25s" d="M 146 69 L 160 69 L 168 58 L 168 50" stroke="#a7f3d0" stroke-width="1.35" stroke-linecap="round" />
      <path class="svg-flow-pulse" style="--flow-delay:0.5s" d="M 146 78 L 184 78 L 194 69 L 214 69" stroke="#a7f3d0" stroke-width="1.35" stroke-linecap="round" />
      <path class="svg-flow-pulse" style="--flow-delay:0.75s" d="M 114 110 L 114 146" stroke="#a7f3d0" stroke-width="1.35" stroke-linecap="round" />

      <!-- Logic Gate Symbols (Left Bus) -->
      <path d="M 28 45 L 36 45 A 7 7 0 0 1 36 59 L 28 59 Z" fill="rgba(8, 28, 20, 0.85)" stroke="#6ee7b7" stroke-width="1.15" />
      <path d="M 25 107 L 34 107 Q 43 114 34 121 L 25 121 Q 29 114 25 107 Z" fill="rgba(8, 28, 20, 0.85)" stroke="#6ee7b7" stroke-width="1.15" />

      <!-- Mini Square-Wave Oscilloscope Monitor (Top-Right) -->
      <rect x="158" y="18" width="58" height="32" rx="4" fill="rgba(5, 16, 12, 0.9)" stroke="#6ee7b7" stroke-width="1.15" />
      <path d="M 164 40 L 164 25 L 172 25 L 172 40 L 180 40 L 180 25 L 188 25 L 188 40 L 196 40 L 196 25 L 204 25 L 204 40 L 210 40" stroke="#34d399" stroke-width="1.25" stroke-linejoin="round" />
      <path class="svg-flow-pulse" d="M 164 40 L 164 25 L 172 25 L 172 40 L 180 40 L 180 25 L 188 25 L 188 40 L 196 40 L 196 25 L 204 25 L 204 40 L 210 40" stroke="#a7f3d0" stroke-width="1.45" stroke-linejoin="round" />

      <!-- Mini Jumper Header Block (Bottom-Right) -->
      <rect x="172" y="122" width="38" height="10" rx="2" fill="rgba(8, 28, 20, 0.85)" stroke="#6ee7b7" stroke-width="1.1" />
      ${[178, 184, 190, 196, 202]
        .map(
          (px) =>
            `<line x1="${px}" y1="118" x2="${px}" y2="136" stroke="#a7f3d0" stroke-width="1.15" />`
        )
        .join("")}

      <!-- Solder Vias -->
      ${vias
        .map(
          ([vx, vy], idx) =>
            `<circle class="svg-pulse-dot" style="--dot-delay:${(idx * 0.14).toFixed(2)}s" cx="${vx}" cy="${vy}" r="2.2" fill="#05130d" stroke="#a7f3d0" stroke-width="1.2" />`
        )
        .join("")}

      <!-- Central Microchip IC -->
      ${pins}
      <rect x="${icX}" y="${icY}" width="${icS}" height="${icS}" rx="5" fill="rgba(10, 32, 23, 0.88)" stroke="#a7f3d0" stroke-width="1.5" />
      <rect x="${icX + 8}" y="${icY + 8}" width="${icS - 16}" height="${icS - 16}" rx="3" fill="rgba(16, 185, 129, 0.14)" stroke="#6ee7b7" stroke-width="1.1" />
      <circle cx="${icX + 13}" cy="${icY + 13}" r="1.5" fill="#a7f3d0" />
    </svg>
  `;
}

/**
 * Hydrates each `.bento-schematic[data-schematic]` container inside the Section 02 cards
 * with its custom glowing isometric emerald SVG schematic.
 */
export function mountCardSchematics(cards: HTMLElement[]): void {
  const builders = [
    buildRagSchematic,
    buildFullStackSchematic,
    buildProductionSchematic,
    buildHardwareSchematic,
  ];

  cards.forEach((card, i) => {
    const slot = card.querySelector<HTMLElement>(".bento-schematic");
    const builder = builders[i % builders.length];
    if (slot && builder) {
      slot.innerHTML = builder();
    }
  });
}
