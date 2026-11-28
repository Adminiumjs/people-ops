/**
 * The company handbook as anyone reads it (S25): each policy's newest
 * published version, the day it went out, what changed, and its file through
 * Adminium's door. A starter reads it before day one and is not asked to
 * confirm it (lane D: the starter holds no receipt); from day one the person's
 * own Documents (lane E's E38) asks for "I've read this".
 *
 * On this branch it stands in the Documents screen; when lane E's E38 lands
 * it is the part E38 shows a starter, whose receipts are none (F-D34).
 */
import { useEnv, useMe, useRead } from "../env.tsx";
import { useFmt } from "../format.ts";
import { useDeskT } from "../i18n/index.ts";
import { Latin, Skeleton } from "../ui.tsx";
import { Card, Empty, MonoChip, Page, Row, Rows } from "../hr/parts.tsx";
import { navKind } from "../nav.ts";
import { CantReach } from "./Status.tsx";
import { readPublished } from "./hr/documents/reads.ts";

export function Handbook() {
  const t = useDeskT();
  const fmt = useFmt();
  const { door } = useEnv();
  const me = useMe();
  const read = useRead((d) => readPublished(d), [me.employee.id]);
  const joiner = navKind(door.who().roles) === "joiner";
  if (read.state === "loading") return <Page main={<Skeleton height={240} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  return (
    <Page
      main={
        <Card icon="book-open" title={t("docs.handbook")} sub={joiner ? t("docs.handbookJoiner") : undefined}>
          {read.value.length === 0 ? (
            <Empty icon="book-open" tone="neutral" title={t("docs.handbookNone")} />
          ) : (
            <Rows label={t("docs.handbook")}>
              {read.value.map((p) => (
                <Row
                  key={String(p.id)}
                  icon="file-text"
                  title={<Latin>{p.title}</Latin>}
                  meta={p.version.summary === null ? undefined : <span dir="auto">{p.version.summary}</span>}
                  chips={
                    <>
                      <MonoChip dir="auto">{t("docs.version", { v: p.version.version })}</MonoChip>
                      {p.version.publishedOn !== null && <MonoChip dir="auto">{fmt.day(p.version.publishedOn)}</MonoChip>}
                    </>
                  }
                  btn={p.version.href === null ? undefined : t("docs.open")}
                  onBtn={() => p.version.href !== null && window.open(p.version.href, "_blank", "noopener")}
                />
              ))}
            </Rows>
          )}
        </Card>
      }
    />
  );
}
