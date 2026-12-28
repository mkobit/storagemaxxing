import { ProjectIdSchema, type ProjectId } from "@storagemaxxing/domain/Ids";
import {
  allDone,
  resultOf,
  withPlanDatabase,
  type IndexedDbApi,
  type PlanTransaction,
} from "./planDatabase";
import {
  isSameSave,
  parsePlanRecord,
  preparePlanWrite,
  readListedProject,
  readSavedPlan,
  type PlanRecord,
  type PlanWrite,
} from "./planRecord";
import type {
  ListedProject,
  ListResult,
  LoadResult,
  PlanStorage,
  RemoveResult,
  SavedPlan,
  SaveFailure,
  SaveRequest,
  SaveResult,
} from "./PlanStorage";

/** In the order of IndexedDB keys, a list comes after each number. */
const allEvents = ({ ranges }: PlanTransaction, id: ProjectId): IDBKeyRange =>
  ranges.bound([id], [id, []]);

const savedAtOf = ({ savedAt }: ListedProject): string => savedAt ?? "";

const list = async ({ plans }: PlanTransaction): Promise<ListResult> => {
  const [keys, records] = await Promise.all([
    resultOf(plans.getAllKeys()),
    resultOf(plans.getAll()),
  ]);
  return {
    ok: true,
    projects: keys
      .flatMap((key, index) => {
        const id = ProjectIdSchema.safeParse(key);
        return id.success ? [readListedProject(id.data, records[index])] : [];
      })
      .toSorted((a, b) => savedAtOf(b).localeCompare(savedAtOf(a))),
  };
};

const eventsOf = (
  { events, ranges }: PlanTransaction,
  id: ProjectId,
  { history }: PlanRecord,
): Promise<readonly unknown[]> =>
  history === null || history.eventCount === 0
    ? Promise.resolve([])
    : resultOf(
        events.getAll(
          ranges.bound(
            [id, history.firstSequence],
            [id, history.firstSequence + history.eventCount - 1],
          ),
        ),
      );

const load = async (
  transaction: PlanTransaction,
  id: ProjectId,
): Promise<LoadResult> => {
  const raw: unknown = await resultOf(transaction.plans.get(id));
  if (raw === undefined) return { ok: false, reason: "not-found" };
  const record = parsePlanRecord(raw);
  return readSavedPlan(
    id,
    record,
    record === null ? [] : await eventsOf(transaction, id, record),
  );
};

/** Why a save cannot write over `raw`, or `null` when it can. */
const refusal = (
  id: ProjectId,
  raw: unknown,
  saved: SavedPlan | null,
): SaveFailure | null => {
  if (saved === null) {
    return raw === undefined ? null : { ok: false, reason: "id-in-use" };
  }
  if (raw === undefined) return { ok: false, reason: "not-found" };
  const record = parsePlanRecord(raw);
  if (isSameSave(record, saved)) return null;
  const read = readSavedPlan(id, record, []);
  return read.ok ? { ok: false, reason: "conflict" } : read;
};

const write = (
  transaction: PlanTransaction,
  id: ProjectId,
  { record, firstSequence, keptCount, added }: PlanWrite,
): readonly IDBRequest[] => {
  const { plans, events, ranges } = transaction;
  const end = firstSequence + keptCount;
  return [
    plans.put(record, id),
    ...(keptCount === 0
      ? [events.delete(allEvents(transaction, id))]
      : [
          events.delete(ranges.bound([id], [id, firstSequence], false, true)),
          events.delete(ranges.bound([id, end], [id, []])),
        ]),
    ...added.map((text, index) => events.put(text, [id, end + index])),
  ];
};

const save = async (
  transaction: PlanTransaction,
  { plan, saved }: SaveRequest,
  prepared: PlanWrite,
): Promise<SaveResult> => {
  const { id } = plan.project;
  const raw: unknown = await resultOf(transaction.plans.get(id));
  const refused = refusal(id, raw, saved);
  if (refused !== null) return refused;
  await allDone(write(transaction, id, prepared));
  return { ok: true, saved: prepared.saved };
};

const remove = async (
  transaction: PlanTransaction,
  id: ProjectId,
): Promise<RemoveResult> => {
  const { plans, events } = transaction;
  if ((await resultOf(plans.getKey(id))) === undefined) {
    return { ok: false, reason: "not-found" };
  }
  await allDone([plans.delete(id), events.delete(allEvents(transaction, id))]);
  return { ok: true };
};

/** Save plans in the IndexedDB of a browser. */
export const createIndexedDbPlanStorage = (
  api: IndexedDbApi = globalThis,
): PlanStorage => ({
  list: () => withPlanDatabase(api, "readonly", list),
  load: (id) =>
    withPlanDatabase(api, "readonly", (transaction) => load(transaction, id)),
  save: async (request) => {
    const prepared = preparePlanWrite(request);
    return prepared === null
      ? { ok: false, reason: "invalid-data" }
      : withPlanDatabase(api, "readwrite", (transaction) =>
          save(transaction, request, prepared),
        );
  },
  remove: (id) =>
    withPlanDatabase(api, "readwrite", (transaction) =>
      remove(transaction, id),
    ),
});
