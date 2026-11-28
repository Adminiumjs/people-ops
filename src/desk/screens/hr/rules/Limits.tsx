/**
 * What a country's starting rules leave out (S50 b), as a list HR can open:
 * open where a country was just picked. `name` is the group's, where several
 * groups are listed together.
 */
import { useDeskT } from "../../../i18n/index.ts";
import { Latin } from "../../../ui.tsx";

export function Limits({ limits, open = false, name }: { limits: readonly string[]; open?: boolean; name?: string }) {
  const t = useDeskT();
  if (limits.length === 0) return null;
  return (
    <details className="pd-x-limits" open={open}>
      <summary>
        {name !== undefined && (
          <>
            <Latin>{name}</Latin>
            {" · "}
          </>
        )}
        {t("rules.limits.title")}
      </summary>
      <p className="pd-x-p pd-x-p--small">{t("rules.limits.lead")}</p>
      <ul>
        {limits.map((one) => (
          <li key={one}>{one}</li>
        ))}
      </ul>
    </details>
  );
}
