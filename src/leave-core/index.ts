/*
 * VENDORED VERBATIM from packages/manifest/src/leave/index.ts.
 * Never hand-edit this copy: change the monorepo package and re-run
 * `node scripts/sync-leave-core.mjs`.
 *
 * The only edits are import specifiers: `../leave-shape.js` becomes
 * `./leave-shape.ts`, and `.js` becomes `.ts`.
 */
/**
 * The pure leave core: no zod, no I/O, and no import but its own files and
 * `../leave-shape.js`, so an app can vendor it and its demo can never disagree
 * with the engine. Flat on purpose: the app's sync copies `leave/*.ts`.
 */
export * from './leave-shape.ts';
export * from './units.ts';
export * from './civil.ts';
export * from './count.ts';
export * from './entitlement.ts';
export { englandWales, englandWalesWith, ENGLAND_WALES_DEFAULT_DAYS, ENGLAND_WALES_LIMITS } from './preset-england-wales.ts';
export { germany, germanyWith, germanEntitlement, GERMANY_DEFAULT_DAYS, GERMANY_LIMITS, holdLimitDay } from './preset-germany.ts';
export * from './floors.ts';
export { france, franceWith, FRANCE_DEFAULT_DAYS, FRANCE_LIMITS } from './preset-france.ts';
export { denmark, denmarkWith, DENMARK_DEFAULT_DAYS, DENMARK_LIMITS } from './preset-denmark.ts';
export { czechia, czechiaWith, CZECHIA_DEFAULT_DAYS, CZECHIA_LIMITS } from './preset-czechia.ts';
export { earningYear, earningYearLots, type EarningYearRule } from './earning-year.ts';
export { unitedStates, US_DEFAULT_DAYS, US_LIMITS } from './preset-us.ts';
export * from './replay.ts';
export * from './state.ts';
export * from './deciders.ts';
export * from './told.ts';
export * from './away.ts';
export * from './notice-gate.ts';
export * from './close-line.ts';
