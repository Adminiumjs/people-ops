/**
 * Whose desk the demo shows (T08): one person of the sample for each of the
 * desk's sides. An unknown `who` is the first, never an error.
 */
import { DESK_NAV } from "../desk/nav.ts";

export const PERSONAS = ["maya", "jonas", "priya"] as const;
export type Persona = (typeof PERSONAS)[number];

export const personaOf = (who: string | null): Persona => (PERSONAS as readonly string[]).includes(who ?? "") ? (who as Persona) : PERSONAS[0];

/** The screen `?view=<path>` names, or null: the person's own first screen. */
export const entryForPathOf = (path: string | null): string | null => DESK_NAV.find((entry) => entry.path === path)?.view ?? null;
