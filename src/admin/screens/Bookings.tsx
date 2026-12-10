"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useDraft } from "../store";
import { Icon } from "../ui/Icon";
import { Badge, Banner, Button, ButtonLink, Card, EmptyState, Page, Spinner, type Tone } from "../ui/primitives";
import styles from "./Bookings.module.css";

type Booking = {
  id: string;
  start: string | null;
  end: string | null;
  cancelled: boolean;
  name: string;
  email: string;
  company: string;
  topic: string;
  response: "accepted" | "declined" | "tentative" | "needsAction" | null;
  meetLink: string | null;
  calendarLink: string | null;
};

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; bookings: Booking[]; loadedAt: number };

/** How early the Join button turns primary. */
const JOIN_EARLY_MS = 10 * 60_000;
const REFRESH_MS = 5 * 60_000;

const RESPONSE: Record<string, { label: string; tone: Tone }> = {
  accepted: { label: "Accepted", tone: "success" },
  declined: { label: "Declined", tone: "critical" },
  tentative: { label: "Maybe", tone: "warning" },
  needsAction: { label: "Invite sent", tone: "default" },
};

/** Intro calls booked from the site, read from Google Calendar through the booking Worker. */
export function Bookings() {
  const { draft, github } = useDraft();
  const api = draft.site.bookingApi?.replace(/\/$/, "") ?? "";
  const [state, setState] = useState<State>({ status: "loading" });
  const [now, setNow] = useState(() => Date.now());

  const token = github?.token ?? "";
  const load = useCallback(() => {
    if (api && token) void fetchBookings(api, token).then(setState);
  }, [api, token]);

  useEffect(() => {
    load();
    const refresh = setInterval(load, REFRESH_MS);
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, [load]);

  const groups = useMemo(() => {
    if (state.status !== "ready") return null;
    const live = state.bookings.filter((b) => !b.cancelled && b.end && Date.parse(b.end) > now);
    const past = state.bookings.filter((b) => !b.cancelled && b.end && Date.parse(b.end) <= now).reverse();
    const cancelled = state.bookings.filter((b) => b.cancelled);
    return { next: live[0] ?? null, upcoming: live.slice(1), past, cancelled };
  }, [state, now]);

  const actions = (
    <>
      <ButtonLink href="https://calendar.google.com/calendar/r" external icon="external" label="Google Calendar" />
      <Button
        icon="refresh"
        label="Refresh"
        loading={state.status === "loading"}
        onClick={() => {
          setState((s) => (s.status === "ready" ? s : { status: "loading" }));
          load();
        }}
      />
    </>
  );

  if (!api) {
    return (
      <Page title="Bookings" subtitle="Intro calls booked from the site.">
        <Card>
          <EmptyState
            title="Booking isn’t turned on"
            action={<ButtonLink href="/admin/settings" variant="primary" label="Open Settings" />}
          >
            Add the intro call booking API in Settings to take bookings and see them here.
          </EmptyState>
        </Card>
      </Page>
    );
  }

  return (
    <Page title="Bookings" subtitle={`Intro calls booked from the site, in your time (${zoneLabel()}).`} actions={actions}>
      {state.status === "loading" && (
        <Card>
          <div className={styles.loading}>
            <Spinner label="Loading bookings" /> Loading bookings from Google Calendar…
          </div>
        </Card>
      )}

      {state.status === "error" && (
        <Banner tone="critical" title="Bookings couldn’t be loaded" actions={<Button label="Try again" onClick={load} />}>
          {state.message}
        </Banner>
      )}

      {groups && (
        <div className={styles.stack}>
          {groups.next ? (
            <NextCall booking={groups.next} now={now} />
          ) : (
            <Card>
              <EmptyState title="No upcoming calls">
                When someone books an intro call on the site, it shows up here with a button to join it.
              </EmptyState>
            </Card>
          )}

          {groups.upcoming.length > 0 && (
            <Card title="Later" description={`${groups.upcoming.length} more booked`} flush>
              <ul className={styles.list}>
                {groups.upcoming.map((b) => (
                  <Row key={b.id} booking={b} now={now} />
                ))}
              </ul>
            </Card>
          )}

          {groups.past.length > 0 && (
            <Card title="Past calls" description="The last 30 days" flush>
              <ul className={styles.list}>
                {groups.past.map((b) => (
                  <Row key={b.id} booking={b} now={now} />
                ))}
              </ul>
            </Card>
          )}

          {groups.cancelled.length > 0 && (
            <Card title="Cancelled" flush>
              <ul className={styles.list}>
                {groups.cancelled.map((b) => (
                  <Row key={b.id} booking={b} now={now} />
                ))}
              </ul>
            </Card>
          )}

          <p className={styles.footnote}>
            Updated {time(state.status === "ready" ? state.loadedAt : now)}. Refreshes every 5 minutes. To move or cancel a call, open it in Google
            Calendar: the guest is emailed the change.
          </p>
        </div>
      )}
    </Page>
  );
}

async function fetchBookings(api: string, token: string): Promise<State> {
  try {
    const res = await fetch(`${api}/bookings`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (res.status === 401) {
      return { status: "error", message: "The booking service didn’t accept your sign-in. Your GitHub token needs write access to the site’s repository." };
    }
    if (!res.ok) return { status: "error", message: `The booking service returned an error (${res.status}). Try again in a minute.` };
    const data = (await res.json()) as { bookings: Booking[] };
    return { status: "ready", bookings: data.bookings, loadedAt: Date.now() };
  } catch {
    return { status: "error", message: "Couldn’t reach the booking service. Check your connection and try again." };
  }
}

/* ---------- Pieces ---------- */

function NextCall({ booking: b, now }: { booking: Booking; now: number }) {
  const start = Date.parse(b.start ?? "");
  const end = Date.parse(b.end ?? "");
  const live = now >= start && now < end;
  const soon = now >= start - JOIN_EARLY_MS;
  return (
    <section className={styles.next} data-live={live || undefined}>
      <div className={styles.nextHead}>
        <Badge tone={live ? "success" : soon ? "warning" : "info"} dot>
          {live ? "Happening now" : `Next call · ${relative(start, now)}`}
        </Badge>
        {b.response && RESPONSE[b.response] && <Badge tone={RESPONSE[b.response].tone}>{RESPONSE[b.response].label}</Badge>}
      </div>
      <div className={styles.nextBody}>
        <div className={styles.nextMain}>
          <p className={styles.nextWhen}>
            {day(start)} · {time(start)}–{time(end)}
          </p>
          <h2 className={styles.nextName}>{b.name || b.email}</h2>
          <Who booking={b} />
          {b.topic && <p className={styles.topic}>{b.topic}</p>}
        </div>
        <div className={styles.nextActions}>
          {b.meetLink ? (
            <a className={styles.join} data-ready={soon || undefined} href={b.meetLink} target="_blank" rel="noreferrer">
              <Icon name="video" size={18} />
              Join Google Meet
            </a>
          ) : (
            <span className={styles.noLink}>No Meet link on this event</span>
          )}
          {b.calendarLink && <ButtonLink href={b.calendarLink} external variant="plain" icon="calendar" label="Open in Calendar" />}
        </div>
      </div>
    </section>
  );
}

function Row({ booking: b, now }: { booking: Booking; now: number }) {
  const start = Date.parse(b.start ?? "");
  const end = Date.parse(b.end ?? "");
  const upcoming = !b.cancelled && end > now;
  const response = b.response && RESPONSE[b.response];
  return (
    <li className={styles.row} data-muted={!upcoming || undefined}>
      <div className={styles.date} aria-hidden="true">
        <span className={styles.month}>{new Date(start).toLocaleDateString(undefined, { month: "short" })}</span>
        <span className={styles.dayNum}>{new Date(start).getDate()}</span>
      </div>
      <div className={styles.rowMain}>
        <p className={styles.rowTitle}>
          <span>{b.name || b.email}</span>
          {b.cancelled ? <Badge tone="critical">Cancelled</Badge> : upcoming && response && <Badge tone={response.tone}>{response.label}</Badge>}
        </p>
        <p className={styles.rowWhen}>
          {day(start)} · {time(start)}–{time(end)}
          {upcoming && ` · ${relative(start, now)}`}
        </p>
        <Who booking={b} />
        {b.topic && <p className={styles.topic}>{b.topic}</p>}
      </div>
      <div className={styles.rowActions}>
        {upcoming && b.meetLink && <ButtonLink href={b.meetLink} external icon="video" label="Join" />}
        {b.calendarLink && <ButtonLink href={b.calendarLink} external variant="plain" icon="calendar" iconOnly label="Open in Google Calendar" />}
      </div>
    </li>
  );
}

function Who({ booking: b }: { booking: Booking }) {
  const site = b.company && /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(b.company.replace(/^https?:\/\//, "")) ? b.company : null;
  return (
    <p className={styles.who}>
      {b.email && <a href={`mailto:${b.email}`}>{b.email}</a>}
      {b.company &&
        (site ? (
          <a href={/^https?:\/\//.test(site) ? site : `https://${site}`} target="_blank" rel="noreferrer">
            {b.company}
          </a>
        ) : (
          <span>{b.company}</span>
        ))}
    </p>
  );
}

/* ---------- Formatting ---------- */

const time = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

function day(ms: number) {
  const date = new Date(ms);
  const today = new Date();
  const diff = Math.round((startOfDay(date) - startOfDay(today)) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

function relative(start: number, now: number) {
  const mins = Math.round((start - now) / 60_000);
  if (mins <= 0) return "starting now";
  if (mins < 60) return `in ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `in ${hours} hour${hours === 1 ? "" : "s"}`;
  const days = Math.round(hours / 24);
  return `in ${days} day${days === 1 ? "" : "s"}`;
}

function zoneLabel() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  const city = zone === "Asia/Calcutta" || zone === "Asia/Kolkata" ? "India" : zone.split("/").pop()?.replace(/_/g, " ");
  return city ? `${city} time` : "local time";
}
