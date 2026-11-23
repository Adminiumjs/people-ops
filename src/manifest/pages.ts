/**
 * The app's section in Adminium's console. The work happens on the desk; the
 * console gets its Overview in T08. Until then one plain list keeps the
 * manifest whole.
 */
import { l, titles } from "./labels.ts";

export const NAV_GROUPS = [{ key: "people", label: l("People"), order: 1 }];

export const pages = (): Record<string, unknown>[] => [
  {
    ref: "hr-departments",
    template: "page-crud",
    title: { key: "mft.hr.page.departments", fallback: "Departments" },
    titles: titles("Departments"),
    nav: { group: "people", icon: "building-2", order: 1 },
    bindings: { rows: "departments" },
  },
];
