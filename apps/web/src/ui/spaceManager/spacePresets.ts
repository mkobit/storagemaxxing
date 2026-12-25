import type { StorageSystem } from "@storagemaxxing/catalog/StorageSystem";
import { GOLDEN_PATH_SYSTEM } from "@storagemaxxing/catalog/goldenPath";
import { DEFAULT_STARTER_DRAWER } from "../starterDrawer";

export type SpacePresetId =
  | "custom"
  | "ikea-alex"
  | "ikea-storklinta"
  | "packout-deep"
  | "starter-drawer";

export interface SpacePreset {
  readonly id: SpacePresetId;
  readonly label: string;
  readonly summary: string;
  readonly name: string;
  /** An empty system compares all systems. */
  readonly system: StorageSystem | "";
  readonly width: string;
  readonly depth: string;
  readonly height: string;
  readonly backClearance: string;
  readonly hasStarterBins: boolean;
}

export const SPACE_PRESETS: readonly SpacePreset[] = [
  {
    id: "custom",
    label: "Custom",
    summary: "Enter your own dimensions",
    name: "",
    system: "",
    width: "",
    depth: "",
    height: "",
    backClearance: "",
    hasStarterBins: false,
  },
  {
    id: "ikea-alex",
    label: "IKEA Alex",
    summary: "11 1/2 × 20 1/2 × 2 3/4 in",
    name: "IKEA Alex",
    system: GOLDEN_PATH_SYSTEM,
    width: "11 1/2",
    depth: "20 1/2",
    height: "2 3/4",
    backClearance: "",
    hasStarterBins: true,
  },
  {
    id: "ikea-storklinta",
    label: "IKEA STORKLINTA",
    summary: "Estimate: 24 × 15 3/4 × 6 in. Measure first.",
    name: "STORKLINTA (estimate)",
    system: "",
    width: "24",
    depth: "15 3/4",
    height: "6",
    backClearance: "",
    hasStarterBins: false,
  },
  {
    id: "packout-deep",
    label: "Packout Deep",
    summary: "16 1/4 × 12 1/2 × 5 in",
    name: "Packout Deep",
    system: GOLDEN_PATH_SYSTEM,
    width: "16 1/4",
    depth: "12 1/2",
    height: "5",
    backClearance: "",
    hasStarterBins: true,
  },
  {
    id: "starter-drawer",
    label: DEFAULT_STARTER_DRAWER.spaceName,
    summary: `${DEFAULT_STARTER_DRAWER.spaceSize} × ${DEFAULT_STARTER_DRAWER.spaceSize} × 2 in`,
    name: DEFAULT_STARTER_DRAWER.spaceName,
    system: GOLDEN_PATH_SYSTEM,
    width: String(DEFAULT_STARTER_DRAWER.spaceSize),
    depth: String(DEFAULT_STARTER_DRAWER.spaceSize),
    height: "2",
    backClearance: "",
    hasStarterBins: true,
  },
];

export const findSpacePreset = (id: SpacePresetId): SpacePreset | undefined =>
  SPACE_PRESETS.find((preset) => preset.id === id);
