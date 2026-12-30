import type React from "react";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import { BinActions } from "./BinActions";
import { moveAside, removeBin, turnBin } from "./binCommands";
import { overlappedBy, type Scene, type SceneBin } from "./plannerScene";

type SelectedBinProps = {
  readonly scene: Scene;
  /** Undefined: the user selected nothing. */
  readonly bin: SceneBin | undefined;
  readonly onChange: (command: PlanCommand) => void;
};

const asideOf = (scene: Scene, bin: SceneBin) => {
  const other = overlappedBy(scene, bin.id);
  if (other === null) return null;
  const command = moveAside(scene, other);
  return {
    command,
    name: other.name === bin.name ? `the other ${other.name}` : other.name,
    hasPlace: command.kind === "movePart",
  };
};

/** The actions of the selected bin as commands. */
export const SelectedBin: React.FC<SelectedBinProps> = ({
  scene,
  bin,
  onChange,
}) => {
  if (bin === undefined) {
    return <p>Drag a bin to move it. Tap it for more.</p>;
  }
  const aside = asideOf(scene, bin);
  return (
    <BinActions
      bin={bin}
      other={aside}
      onAside={() => aside && onChange(aside.command)}
      onTurn={() => onChange(turnBin(scene, bin))}
      onPin={() =>
        onChange({
          kind: "setPartPinned",
          placedPartId: bin.id,
          pinned: !bin.isPinned,
          keepOthers: true,
        })
      }
      onRename={(label) =>
        onChange({
          kind: "setPartLabel",
          placedPartId: bin.id,
          label: label === "" ? null : label,
        })
      }
      onRemove={() => onChange(removeBin(bin))}
    />
  );
};
