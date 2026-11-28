/**
 * The app's section in Adminium's console. The work happens on the desk; the
 * console has the Overview (T08, `overview.ts`) and one plain list.
 */
import { l, titles } from "./labels.ts";
import { OVERVIEW_LAYOUT } from "./overview.ts";

export const NAV_GROUPS = [{ key: "people", label: l("People"), order: 1 }];

export const pages = (): Record<string, unknown>[] => [
  {
    ref: "hr-overview",
    template: "page-dashboard",
    title: { key: "mft.hr.page.overview", fallback: "Overview" },
    titles: titles("Overview"),
    nav: { group: "overview", icon: "layout-dashboard", order: 0 },
    config: { layout: OVERVIEW_LAYOUT },
  },
  {
    ref: "hr-departments",
    template: "page-crud",
    title: { key: "mft.hr.page.departments", fallback: "Departments" },
    titles: titles("Departments"),
    nav: { group: "people", icon: "building-2", order: 1 },
    bindings: { rows: "departments" },
  },
];
