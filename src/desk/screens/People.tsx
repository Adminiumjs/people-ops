/**
 * People (comp E35, markup 688-740, script 1658-1684) and a person's sheet
 * (E36, 1023-1043, 1685-1697).
 *
 * A colleague is the directory's columns a role may read (`DIRECTORY` in the
 * manifest's roles): a name, a job, a team, a place, a work e-mail and their
 * manager. Who is away today is the `away` door's answer, and says nothing of
 * why. Nothing private is shown, because nothing private is read.
 */
import { useId, useState, type CSSProperties } from "react";

import { useEnv, useRead } from "../env.tsx";
import { useZone } from "../format.ts";
import { useDeskT } from "../i18n/index.ts";
import { closeOverlay, openOverlay, useDesk } from "../store.ts";
import { dayIn } from "../time.ts";
import { Fig, Icon, Latin, PersonTile, Sheet, Skeleton } from "../ui.tsx";
import { text, type Row } from "../wire.ts";
import { SectionFailed } from "./home/parts.tsx";
import { awayToday, chainOf, filterPeople, jobOf, nameOf, orgRows, placeOf, teamNameOf, type Directory } from "./people/model.ts";
import { readPeople } from "./people/reads.ts";

export function People() {
  const { door } = useEnv();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const read = useRead((d) => readPeople(d, today), [today]);
  if (read.state === "loading") return <Skeleton height={240} />;
  if (read.state === "failed") return <SectionFailed onRetry={read.reload} />;
  return <PeopleView dir={read.value.dir} away={awayToday(read.value.away)} />;
}

export interface PeopleViewProps {
  dir: Directory;
  away: ReadonlySet<string>;
  /** Where the view starts (tests and the preview). */
  view?: "list" | "org";
  query?: string;
}

export function PeopleView({ dir, away, view: startView = "list", query: startQuery = "" }: PeopleViewProps) {
  const t = useDeskT();
  const searchId = useId();
  const me = useDesk((s) => (s.session.kind === "ready" ? s.session.me : null));
  // The search, the team and the view stay as they were when a person's sheet closes (P1b-F25).
  const [query, setQuery] = useState(startQuery);
  const [team, setTeam] = useState("all");
  const [view, setView] = useState<"list" | "org">(startView);
  const mine = me === null ? [] : chainOf(me.employee, dir).map((p) => String(p.id));
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(mine));
  const list = filterPeople(dir, query, team);
  const teams = dir.departments.filter((d) => dir.people.some((p) => String(dir.positions.find((pos) => String(pos.id) === String(p["position_id"]))?.["department_id"]) === String(d.id)));

  return (
    <div className="pd-pp">
      <div className="pd-pp-top">
        <div className="pd-pp-search">
          <label htmlFor={searchId} className="pd-sr-only">
            {t("people.search")}
          </label>
          <span className="pd-pp-search-ic">
            <Icon name="search" size={16} />
          </span>
          <input id={searchId} type="search" className="pd-pp-input" value={query} placeholder={t("people.search")} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div role="group" aria-label={t("shell.nav.people")} className="pd-seg">
          {(["list", "org"] as const).map((one) => (
            <button key={one} type="button" className={`pd-seg-btn${view === one ? " pd-seg-btn--on" : ""}`} aria-pressed={view === one} onClick={() => setView(one)}>
              <Icon name={one === "list" ? "layout-grid" : "network"} size={15} />
              {t(one === "list" ? "people.list" : "people.org")}
            </button>
          ))}
        </div>
      </div>
      {view === "list" && (
        <div role="group" aria-label={t("people.team")} className="pd-pp-teams">
          {[{ id: "all", name: t("people.allTeams") }, ...teams.map((d) => ({ id: String(d.id), name: text(d["name"]) ?? "" }))].map((one) => (
            <button key={one.id} type="button" className={`pd-chip${team === one.id ? " pd-chip--on" : ""}`} aria-pressed={team === one.id} onClick={() => setTeam(one.id)}>
              {one.name}
            </button>
          ))}
        </div>
      )}
      {view === "list" ? (
        list.length === 0 ? (
          <p className="pd-pp-none">{t("people.none")}</p>
        ) : (
          <ul className="pd-pp-cards">
            {list.map((p) => (
              <li key={String(p.id)}>
                <button type="button" className="pd-pp-card" data-person={String(p.id)} onClick={() => openOverlay({ kind: "person", id: String(p.id) })}>
                  <PersonTile name={nameOf(p)} tint={text(p["tint"])} size={42} />
                  <span className="pd-pp-card-body">
                    <span className="pd-pp-name">
                      <Latin>{nameOf(p)}</Latin>
                    </span>
                    {jobOf(p, dir) !== null && <span className="pd-pp-role">{jobOf(p, dir)}</span>}
                    <span className="pd-pp-chips">
                      {teamNameOf(p, dir) !== null && <span className="pd-pp-chip">{teamNameOf(p, dir)}</span>}
                      {placeOf(p, dir) !== null && (
                        <span className="pd-pp-chip">
                          <Icon name="map-pin" size={11} />
                          <Latin>{placeOf(p, dir)}</Latin>
                        </span>
                      )}
                      {away.has(String(p.id)) && <span className="pd-pp-away">{t("people.away")}</span>}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : (
        <ul className="pd-pp-org">
          {orgRows(dir, open).map((row) => (
            <li key={String(row.person.id)} className="pd-pp-org-row" style={{ "--pd-depth": row.depth } as CSSProperties}>
              {row.kids > 0 ? (
                <button
                  type="button"
                  className="pd-pp-toggle"
                  aria-expanded={row.open}
                  aria-label={t("people.expand", { name: nameOf(row.person) })}
                  onClick={() =>
                    setOpen((was) => {
                      const next = new Set(was);
                      if (next.has(String(row.person.id))) next.delete(String(row.person.id));
                      else next.add(String(row.person.id));
                      return next;
                    })
                  }
                >
                  <Icon name={row.open ? "chevron-down" : "chevron-right"} size={16} flip={!row.open} />
                </button>
              ) : (
                <span aria-hidden="true" className="pd-pp-leaf" />
              )}
              <button type="button" className="pd-pp-org-open" data-person={String(row.person.id)} onClick={() => openOverlay({ kind: "person", id: String(row.person.id) })}>
                <PersonTile name={nameOf(row.person)} tint={text(row.person["tint"])} size={32} />
                <span className="pd-pp-org-who">
                  <span className="pd-pp-org-name">
                    <Latin>{nameOf(row.person)}</Latin>
                  </span>
                  {jobOf(row.person, dir) !== null && <span className="pd-pp-org-role">{jobOf(row.person, dir)}</span>}
                </span>
                {row.kids > 0 && (
                  <span className="pd-pp-org-count">
                    <Fig>{row.kids}</Fig>
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** E36: one colleague, as the directory shows them. The manager chain re-opens the sheet on that person. */
export function PersonSheet({ id }: { id: string }) {
  const { door } = useEnv();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const read = useRead((d) => readPeople(d, today), [today]);
  const titleId = useId();
  const t = useDeskT();
  const [shown, setShown] = useState(id);
  const person = read.state === "ready" ? (read.value.dir.people.find((p) => String(p.id) === shown) ?? null) : null;
  // Focus goes back to the card that opened it (P1b-F25).
  const close = () => {
    closeOverlay();
    requestAnimationFrame?.(() => document.querySelector<HTMLElement>(`[data-person="${CSS.escape(id)}"]`)?.focus());
  };
  return (
    <Sheet labelledBy={titleId} onClose={close}>
      <div className="pd-sk-head">
        <h2 id={titleId} className="pd-sk-title">
          {person === null ? t("shell.nav.people") : <Latin>{nameOf(person)}</Latin>}
        </h2>
        <button type="button" className="pd-sk-close" aria-label={t("shell.close")} onClick={close}>
          <Icon name="x" size={17} />
        </button>
      </div>
      {read.state === "loading" ? (
        <Skeleton height={160} />
      ) : read.state === "failed" ? (
        <SectionFailed onRetry={read.reload} />
      ) : person === null ? (
        <p className="pd-sk-body">{t("people.cantSee")}</p>
      ) : (
        <PersonBody person={person} dir={read.value.dir} away={awayToday(read.value.away).has(String(person.id))} onPerson={setShown} />
      )}
    </Sheet>
  );
}

export function PersonBody({ person, dir, away, onPerson }: { person: Row; dir: Directory; away: boolean; onPerson: (id: string) => void }) {
  const t = useDeskT();
  const job = jobOf(person, dir);
  const team = teamNameOf(person, dir);
  const place = placeOf(person, dir);
  const mail = text(person["work_email"]);
  const chain = chainOf(person, dir);
  return (
    <div className="pd-ps">
      <div className="pd-ps-head">
        <PersonTile name={nameOf(person)} tint={text(person["tint"])} size={56} />
        {/* One chip, and the job title once (P1b-F24). */}
        {away && <span className="pd-ps-away">{t("people.awayToday")}</span>}
      </div>
      <dl className="pd-ps-fields">
        {job !== null && (
          <div className="pd-ps-field">
            <dt>{t("people.title")}</dt>
            <dd>{job}</dd>
          </div>
        )}
        {team !== null && (
          <div className="pd-ps-field">
            <dt>{t("people.team")}</dt>
            <dd>{team}</dd>
          </div>
        )}
        {place !== null && (
          <div className="pd-ps-field">
            <dt>{t("people.location")}</dt>
            <dd>
              <Latin>{place}</Latin>
            </dd>
          </div>
        )}
        <div className="pd-ps-field">
          <dt>{t("people.mail")}</dt>
          <dd className={mail === null ? undefined : "pd-ps-mail"}>{mail === null ? t("people.noMail") : <bdi dir="ltr">{mail}</bdi>}</dd>
        </div>
      </dl>
      {chain.length > 0 && (
        <div>
          <h3 className="pd-ps-chain-h">{t("people.chain")}</h3>
          <ol className="pd-ps-chain">
            {chain.map((m) => (
              <li key={String(m.id)}>
                <button type="button" className="pd-ps-link" onClick={() => onPerson(String(m.id))}>
                  <PersonTile name={nameOf(m)} tint={text(m["tint"])} size={32} />
                  <span className="pd-ps-link-who">
                    <span className="pd-ps-link-name">
                      <Latin>{nameOf(m)}</Latin>
                    </span>
                    {jobOf(m, dir) !== null && <span className="pd-ps-link-role">{jobOf(m, dir)}</span>}
                  </span>
                  <Icon name="chevron-right" size={15} flip />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
