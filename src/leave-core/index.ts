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
 * with the engine.
 */
export * from './leave-shape.ts';
