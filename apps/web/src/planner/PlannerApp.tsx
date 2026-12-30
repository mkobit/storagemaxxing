import { Suspense, use, useState, useSyncExternalStore } from "react";
import type React from "react";
import type { SpaceId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import { IconButton } from "../ui/primitives/IconButton";
import { formatLength, plannerScene, type Scene } from "./plannerScene";
import { planReady, planStore } from "./plannerStore";
import { Workspace } from "./Workspace";
import styles from "./Planner.module.css";

const subscribe = (listener: () => void) => planStore.state.subscribe(listener);
const useOpenPlan = () =>
  useSyncExternalStore(subscribe, () => planStore.state.getState().open);

const DrawerTabs: React.FC<{
  readonly project: Project;
  readonly spaceId: SpaceId;
  readonly onSelect: (id: SpaceId) => void;
}> = ({ project, spaceId, onSelect }) => (
  <nav className={styles.drawers} aria-label="Drawers">
    {project.spaces.map((space) => {
      const count = plannerScene(project, space.id)?.problems.length ?? 0;
      return (
        <button
          key={space.id}
          type="button"
          aria-current={space.id === spaceId ? "page" : undefined}
          onClick={() => onSelect(space.id)}
        >
          {space.name}
          {count > 0 && (
            <span className={styles.count}>
              {count}
              <span className={styles.hidden}>
                {count === 1 ? " problem" : " problems"}
              </span>
            </span>
          )}
        </button>
      );
    })}
  </nav>
);

type OpenPlan = NonNullable<ReturnType<typeof useOpenPlan>>;

const Header: React.FC<{
  readonly open: OpenPlan;
  readonly spaceId: SpaceId;
  readonly scene: Scene;
  readonly onSelect: (id: SpaceId) => void;
}> = ({ open, spaceId, scene, onSelect }) => {
  const { history, project } = open.plan;
  const unit = project.displayUnit;
  return (
    <header className={styles.header}>
      <DrawerTabs project={project} spaceId={spaceId} onSelect={onSelect} />
      <h1 className={styles.title}>
        {`${formatLength(scene.width, unit)} × ${formatLength(scene.depth, unit)} ${unit}`}
      </h1>
      {open.save.kind === "failed" && (
        <span className={styles.unsaved} role="status">
          Not saved
        </span>
      )}
      <IconButton
        aria-label="Undo"
        disabled={history.cursor === 0}
        onClick={() => planStore.actions.undo()}
      >
        ↶
      </IconButton>
      <IconButton
        aria-label="Redo"
        disabled={history.cursor === history.events.length}
        onClick={() => planStore.actions.redo()}
      >
        ↷
      </IconButton>
    </header>
  );
};

const Planner: React.FC = () => {
  use(planReady);
  const open = useOpenPlan();
  const [chosenId, setChosenId] = useState<SpaceId | null>(null);
  const spaces = open?.plan.project.spaces ?? [];
  const space = spaces.find((item) => item.id === chosenId) ?? spaces[0];
  const scene =
    open && space ? plannerScene(open.plan.project, space.id) : null;
  if (open === null || scene === null) {
    return <p className={styles.message}>This plan has no drawer.</p>;
  }
  return (
    <>
      <Header
        open={open}
        spaceId={space.id}
        scene={scene}
        onSelect={setChosenId}
      />
      <Workspace
        key={space.id}
        project={open.plan.project}
        spaceId={space.id}
        scene={scene}
      />
    </>
  );
};

/** Dark is the default for new screens, so the class is on the planner. */
export const PlannerApp: React.FC = () => (
  <div className={`dark ${styles.planner}`}>
    <Suspense fallback={<p className={styles.message}>Loading...</p>}>
      <Planner />
    </Suspense>
  </div>
);
