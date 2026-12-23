// Old Town: the shared plan. Every helper module in this folder builds to these numbers.
//
//   z = -31  ─────────────── Marrow Street ───────────────────────────────────────
//            N1   N2   N3   N4   │alley│  N5      N6   N7   N8
//   z = -17  ──────────────────  │     │  Okafor ───────────────
//            W1 │yard│ CW-N │T│CN-W    │  (shop)  │ CE-N │yard│ E1
//   z =  -2  ═══ cross alley ══╗ LANTERN COURT ╔══ cross alley ═══
//   z =   2  ═════════════════╝  (-76..-44,    ╚═════════════════
//            W2 │yard│ CW-S │CS-W  -10..10)  │yard│Pell's│ CE-S │yard│ E2
//   z =  17  ──────────────────  │alley│  ──────────────────────
//            S1   S2   S3   S4   │     │  S5      S6   S7   S8
//   z =  31  ─────────────── Harbor Street ───────────────────────────────────────
//
// The player's route in Mission 1: the van on Harbor Street (x -100), the jammed shutter at (-60, 31),
// north up Lantern Alley, the court gate at z = 10, the court, Okafor Salvage & Supply on its north side.
export const L = 0.15;                              // lot level (kit.LOT)
export const RECT = [-112, -31, -9, 31];
export const AX0 = -62, AX1 = -58, AX = -60;        // Lantern Alley
export const CZ0 = -2, CZ1 = 2;                     // cross alley
export const COURT = [-76, -10, -44, 10];
export const ROOF3 = L + 10.3;                      // roof of a three-storey walk-up over a shop (the roof route)

export const OKAFOR = [-58, -20, -44, -10], OKAFOR_H = 3.8;
export const PELL = [-52, 10, -44, 17], PELL_H = 3.4;
export const TOWER = [-76, -17, -72.8, -10];        // the apartment stairwell
export const YARD = [-58, 10, -52, 17];             // the service yard off Lantern Alley

// Mission 1 landmarks (also registered as anchors in meta.js)
export const BARRIER_X = -107;
export const VAN = [-99.6, 0, 39.4];
export const CASE = [-103.3, 0, 40.9];
export const LOCK = [-61.4, L + 1.22, 10.12];
export const TERMINAL = [-65.6, L, -3.2];

// Palette: brick and soot, with awnings and paint as the accents.
export const AWN = { red: '#7a2a22', green: '#2f5d50', navy: '#26384f', ochre: '#a8782a', plum: '#5a2f4a', teal: '#1f5f66', cream: '#b9ae93' };
