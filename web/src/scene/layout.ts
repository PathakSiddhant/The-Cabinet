/**
 * Floor plan of the Cabinet office, in metres. X runs east, Z runs south (towards the viewer).
 * The north row holds working offices, the south row holds rooms still waiting for a minister.
 * A corridor runs between them, and the pneumatic mail tube runs along it to the Post Room.
 */

export type Vec2 = [number, number];

export interface RoomSpec {
  id: string;
  label: string;
  /** min corner (x, z) and size (w, d) */
  at: Vec2;
  size: Vec2;
  floor: "parquet" | "baize" | "tile";
  owner?: string;
  vacant?: boolean;
}

export const FLOOR = { min: [-13.5, -9] as Vec2, max: [13.5, 9] as Vec2 };
export const WALL_H = 2.4;
export const LOW_WALL_H = 0.35;

export const ROOMS: RoomSpec[] = [
  { id: "outreach", label: "Outreach Bureau", at: [-13, -8.5], size: [10, 7.5], floor: "parquet", owner: "balthazar" },
  { id: "cabinet", label: "Cabinet Room", at: [-2.5, -8.5], size: [8.5, 7.5], floor: "baize" },
  { id: "vacant-1", label: "Vacant office", at: [6.5, -8.5], size: [6.5, 7.5], floor: "parquet", vacant: true },
  { id: "vacant-2", label: "Vacant office", at: [-13, 1.5], size: [10, 7], floor: "parquet", vacant: true },
  { id: "vacant-3", label: "Vacant office", at: [-2.5, 1.5], size: [8.5, 7], floor: "parquet", vacant: true },
  { id: "post", label: "Post Room", at: [6.5, 1.5], size: [6.5, 7], floor: "tile" },
];

/** Balthazar's stations in world space, with the yaw he faces while working there. */
export const BALTHAZAR_STATIONS: Record<string, { at: Vec2; face: number; label: string }> = {
  desk: { at: [-10.6, -6.4], face: Math.PI, label: "Research desk" },
  writing: { at: [-6.9, -6.4], face: Math.PI, label: "Writing table" },
  archive: { at: [-11.6, -3.2], face: -Math.PI / 2, label: "Ledger cabinet" },
  inspection: { at: [-7.9, -3.1], face: Math.PI / 2, label: "Review lamp" },
  mailroom: { at: [-4.6, -2.4], face: Math.PI / 2, label: "Outbox" },
  library: { at: [-4.7, -6.6], face: Math.PI / 2 + 0.6, label: "Letter archive" },
  lounge: { at: [-9.2, -4.6], face: 0.4, label: "Perch" },
};

/** Where furniture sits (world space). Stations above are in front of these. */
export const FURNITURE = {
  researchDesk: [-10.6, -7.5] as Vec2,
  writingTable: [-6.9, -7.4] as Vec2,
  ledgerCabinet: [-12.45, -3.2] as Vec2,
  reviewTable: [-7.0, -3.1] as Vec2,
  outbox: [-3.75, -2.4] as Vec2,
  letterShelf: [-3.75, -6.6] as Vec2,
  perch: [-9.2, -4.6] as Vec2,
  cabinetTable: [1.75, -4.75] as Vec2,
  postbox: [11.2, 6.6] as Vec2,
};

/** The mail tube: from Balthazar's outbox, up, along the corridor, down into the Post Room. */
export const TUBE_POINTS: [number, number, number][] = [
  [-3.75, 1.05, -2.4],
  [-3.75, 2.1, -2.4],
  [-3.2, 2.25, -0.4],
  [0, 2.25, 0],
  [6, 2.25, 0],
  [9.4, 2.25, 0.2],
  [10.6, 2.25, 3.2],
  [11.2, 2.25, 5.6],
  [11.2, 1.6, 6.6],
];
