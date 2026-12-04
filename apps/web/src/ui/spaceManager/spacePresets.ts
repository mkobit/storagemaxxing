import type { StorageSystem } from "@storagemaxxing/catalog/StorageSystem";
import { GOLDEN_PATH_SYSTEM } from "@storagemaxxing/catalog/goldenPath";
import { DEFAULT_STARTER_DRAWER } from "../starterDrawer";

export type SpacePresetId =
  "custom" | "ikea-alex" | "packout-deep" | "starter-drawer";

export interface SpacePreset {
  readonly id: SpacePresetId;
  readonly label: string;
  readonly summary: string;
  readonly name: string;
  readonly system: StorageSystem;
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
    system: GOLDEN_PATH_SYSTEM,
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
