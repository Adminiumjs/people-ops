/**
 * Sign-in slips (comp D23, 1256-1261): one per person handed a code on this
 * page, to print. The code is typed under "Have a code?" on the sign-in page
 * (S15p) and works once. The help line is the company's own, from Settings
 * (P2a-F30), never staff names.
 *
 * Slips live on this page only (they are a way in). The comp's QR square is
 * a placeholder; the slip prints the code to type instead (F-D5).
 */
import { useRead } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT } from "../../i18n/index.ts";
import { go } from "../../store.ts";
import { addDays, dayIn, dayStartIn } from "../../time.ts";
import { Latin } from "../../ui.tsx";
import { Btn, Btns, Card, Empty, P, Page } from "../../hr/parts.tsx";
import { text } from "../../wire.ts";
import { useHr } from "./store.ts";

/** Where a person types their code: Adminium's own sign-in page, on this server. */
const signInAddress = (): string => (typeof window === "undefined" ? "/login" : `${window.location.origin}/login`);

export function Slips() {
  const t = useDeskT();
  const fmt = useFmt();
  const slips = useHr((s) => s.slips);
  const settings = useRead((door) => door.rows("settings", { limit: 1 }), []);
  const zone = useZone();
  /** A slip mostly ends at a midnight, which reads as the end of the day before (`slipExpiry`). */
  const until = (at: number) => (dayStartIn(dayIn(at, zone), zone) === at ? t("slips.untilEnd", { day: fmt.day(addDays(dayIn(at, zone), -1)) }) : t("slips.until", { when: fmt.dayTime(at) }));
  const help = settings.state === "ready" ? text(settings.value[0]?.["help_line"]) : null;

  if (slips.length === 0)
    return (
      <Page
        main={
          <Card>
            <Empty icon="printer" title={t("slips.noneTitle")} tone="neutral">
              {t("slips.none")}
            </Empty>
            <Btns>
              <Btn icon="arrow-left" onClick={() => go("people")}>
                {t("slips.toPeople")}
              </Btn>
            </Btns>
          </Card>
        }
      />
    );

  return (
    <Page
      wide
      main={
        <>
          <Card>
            <P>{t("slips.intro")}</P>
            <P kind="small">{t("slips.kept")}</P>
            <Btns>
              <Btn kind="pri" icon="printer" onClick={() => window.print()}>
                {t("slips.print")}
              </Btn>
            </Btns>
          </Card>
          <Card print label={t("hr.nav.slips")}>
            <div className="pd-x-slips">
              {slips.map((one) => (
                <article key={one.row} className="pd-x-slip">
                  <strong className="pd-x-slip-name">
                    <Latin>{one.name}</Latin>
                  </strong>
                  {one.signInName !== null && (
                    <span className="pd-x-slip-field">
                      <span className="pd-x-kv-label">{t("slips.nameLabel")}</span>
                      <bdi className="pd-x-slip-code" dir="ltr">
                        {one.signInName}
                      </bdi>
                    </span>
                  )}
                  <span className="pd-x-slip-field">
                    <span className="pd-x-kv-label">{t("slips.codeLabel")}</span>
                    <bdi className="pd-x-slip-code pd-x-slip-code--big" dir="ltr">
                      {one.slip.short ?? one.slip.token}
                    </bdi>
                  </span>
                  <span className="pd-x-slip-how">{t("slips.how", { address: signInAddress() })}</span>
                  <span className="pd-x-slip-until">{until(one.slip.expiresAt)}</span>
                  {help !== null && <span className="pd-x-slip-help">{t("slips.help", { help })}</span>}
                </article>
              ))}
            </div>
          </Card>
        </>
      }
    />
  );
}
