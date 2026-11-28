/**
 * "Add to your calendar" on Me (A7, S48): the person's own calendar link, for
 * a calendar app to fetch and keep up to date. It holds only their own days,
 * each titled "Away", never a type, a reason or a link back: a sick day and a
 * holiday read alike, because the calendar is outside the company.
 *
 * The link is a key: whoever holds it reads the days, so the person can copy
 * it and get a new one, which stops the old link at once (asked first). A
 * server with no public address has no link to give, and the card says so in
 * plain words. Somebody who is no person of this company has no feed, and the
 * card is not drawn (the demo too: it has no server to fetch from).
 */
import { useId, useState } from "react";

import { useRead, useRun } from "../../env.tsx";
import { useDeskT } from "../../i18n/index.ts";
import { say, toast } from "../../store.ts";
import { Icon } from "../../ui.tsx";
import { feedView, readFeed, renewFeed } from "./feed.ts";

export function FeedCard() {
  const t = useDeskT();
  const ids = useId();
  const read = useRead((d) => readFeed(d), []);
  const { busy, run } = useRun();
  const [asking, setAsking] = useState(false);
  const [renewed, setRenewed] = useState<string | null | undefined>(undefined);
  const view = feedView(read.state === "ready" ? read.value : read.state === "failed" ? "failed" : "loading", renewed);
  if (view.kind === "hidden") return null;

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      toast(t("me.feedCopied"));
    } catch {
      // No clipboard (an older browser, a frame without the right): the link is selected for the person to copy.
      const input = document.getElementById(`${ids}-link`) as HTMLInputElement | null;
      input?.focus();
      input?.select();
      say(t("me.feedSelect"));
    }
  };
  const renew = () =>
    void run(async (d) => {
      const out = await renewFeed(d);
      if (!out.ok) return toast(t("shell.failed"), "danger");
      setAsking(false);
      setRenewed(out.value.link);
      toast(t("me.feedRenewed"));
    });

  return (
    <section aria-labelledby={`${ids}-h`} className="pd-me-card pd-me-feed">
      <h2 id={`${ids}-h`} className="pd-me-h">
        {t("me.feed")}
      </h2>
      <p className="pd-me-b pd-me-b--body">{t("me.feedB")}</p>
      <p className="pd-me-b">
        <Icon name="eye-off" size={13} />
        {t("me.feedAway")}
      </p>
      {view.kind === "loading" ? (
        <p className="pd-me-b pd-me-b--body" aria-busy="true">
          {t("me.feedLoading")}
        </p>
      ) : view.kind === "failed" ? (
        <p className="pd-me-b pd-me-b--body" role="status">
          {t("me.feedCant")}
        </p>
      ) : view.kind === "noAddress" ? (
        <p className="pd-me-feed-none" role="status">
          <Icon name="link-2-off" size={15} />
          <span>{t("me.feedNone")}</span>
        </p>
      ) : (
        <>
          <label htmlFor={`${ids}-link`} className="pd-me-label pd-me-feed-label">
            {t("me.feedLink")}
          </label>
          <input id={`${ids}-link`} className="pd-me-input pd-me-feed-link" dir="ltr" readOnly value={view.link} onFocus={(e) => e.currentTarget.select()} />
          <div className="pd-me-feed-btns">
            <button type="button" className="pd-me-save" onClick={() => void copy(view.link)}>
              {t("me.feedCopy")}
            </button>
            {!asking && (
              <button type="button" className="pd-me-ask" onClick={() => setAsking(true)}>
                <Icon name="calendar-sync" size={15} />
                {t("me.feedRenew")}
              </button>
            )}
          </div>
          {asking && (
            <div className="pd-me-feed-ask" role="group" aria-labelledby={`${ids}-ask`}>
              <p id={`${ids}-ask`} className="pd-me-b pd-me-b--body">
                {t("me.feedRenewAsk")}
              </p>
              <div className="pd-me-feed-btns">
                <button type="button" className="pd-me-save" disabled={busy} onClick={renew} data-autofocus="">
                  {t("me.feedRenewYes")}
                </button>
                <button type="button" className="pd-me-ask" onClick={() => setAsking(false)}>
                  {t("me.feedRenewNo")}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
