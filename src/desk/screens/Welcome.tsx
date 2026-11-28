/**
 * Welcome (comp E04, markup 163-199, script 1327-1339): once, on a person's
 * first visit from day one. It is shown until they press "Go to Home", which
 * stamps their own `employment.welcomed` (the one value their role may write
 * there), so it is never shown again on any device (P1a-F23).
 */
import { useMe, useRun } from "../env.tsx";
import { useDeskT } from "../i18n/index.ts";
import { go } from "../store.ts";
import { Icon } from "../ui.tsx";
import { firstNameOf } from "./home/parts.tsx";

export function Welcome({ onDone }: { onDone: () => void }) {
  const t = useDeskT();
  const me = useMe();
  const { busy, run } = useRun();
  const finish = async () => {
    const employment = me.employment;
    if (employment !== null) await run((d) => d.saveOwn("employment", employment.id, { welcomed: true }, { seen: { welcomed: employment["welcomed"] ?? false } }));
    onDone();
    go("home");
  };
  return (
    <div className="pd-wl">
      <h2 className="pd-h-greet">{t("me.welcome.hello", { first: firstNameOf(me.employee) })}</h2>
      <p className="pd-wl-sub">{t("me.welcome.sub")}</p>
      <div className="pd-wl-grid">
        <section className="pd-me-card">
          <h3 className="pd-me-h">{t("me.welcome.can")}</h3>
          <ul className="pd-wl-list">
            {(["me.welcome.c1", "me.welcome.c2", "me.welcome.c3", "me.welcome.c4"] as const).map((key) => (
              <li key={key} className="pd-wl-item">
                <Icon name="check" size={15} />
                {t(key)}
              </li>
            ))}
          </ul>
        </section>
        <section className="pd-me-card">
          <h3 className="pd-me-h">{t("me.welcome.see")}</h3>
          <ul className="pd-wl-list">
            {(["me.welcome.s1", "me.welcome.s2", "me.welcome.s3"] as const).map((key) => (
              <li key={key} className="pd-wl-item">
                <Icon name="eye" size={15} />
                {t(key)}
              </li>
            ))}
          </ul>
          <button type="button" className="pd-h-why" onClick={() => go("records")}>
            {t("me.records")}
            <Icon name="chevron-right" size={14} flip />
          </button>
        </section>
      </div>
      <button type="button" className="pd-me-save" disabled={busy} onClick={() => void finish()} data-autofocus="">
        {t("me.welcome.go")}
      </button>
    </div>
  );
}
