import {
  eventId,
  projectId,
  type EventId,
  type ProjectId,
} from "@storagemaxxing/domain/Ids";

/** The random values and the clock, which the pure packages do not have. */
export type PlanEnvironment = {
  readonly newEventId: () => EventId;
  readonly newProjectId: () => ProjectId;
  /** The prefix of the IDs that one command makes. Not empty. */
  readonly newIdSeed: () => string;
  /** The time now, in ISO 8601. */
  readonly now: () => string;
};

const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const CHARACTERS = `${LETTERS}0123456789`;

/** 256 is not a multiple of 36, but a small bias has no effect on an ID. */
const randomText = (length: number, characters = CHARACTERS): string =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(length)),
    (byte) => characters[byte % characters.length],
  ).join("");

/**
 * An ID of 12 characters has about 62 random bits. A seed is short, because it
 * is in each ID of a shared link. Two equal seeds do no harm: a command skips
 * the IDs that the project has.
 */
export const browserPlanEnvironment = (): PlanEnvironment => ({
  newEventId: () => eventId(randomText(12)),
  newProjectId: () => projectId(randomText(12)),
  newIdSeed: () => `${randomText(1, LETTERS)}${randomText(3)}`,
  now: () => new Date().toISOString(),
});
