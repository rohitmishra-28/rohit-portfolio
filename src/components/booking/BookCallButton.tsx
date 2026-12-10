"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import styles from "./BookCallButton.module.css";

// "Book a 15-min intro call": opens a dialog that lists open slots from the
// booking Worker (workers/booking) and books one without leaving the site.
// The Worker creates the Google Calendar event and Meet link; Google emails
// the visitor the invite.

type Slots = { timeZone: string; slotMinutes: number; slots: string[] };
type Booked = { start: string; end: string; meetLink: string | null };
type Step =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "pick" }
  | { kind: "details" }
  | { kind: "done"; booked: Booked };

type Props = {
  api: string;
  label: string;
  email: string;
  className?: string;
  dataAnim?: string;
  children?: ReactNode;
};

// "London time", "Kolkata time": the visitor's city from their IANA zone.
const visitorZone = () => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  const city = zone.split("/").pop()?.replace(/_/g, " ").replace(/^Calcutta$/, "Kolkata");
  return city && zone.includes("/") ? `${city} time` : zone || "local time";
};
const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA"); // YYYY-MM-DD, visitor's zone
const formatDay = (iso: string, long = false) =>
  new Date(iso).toLocaleDateString(undefined, long ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "short", day: "numeric", month: "short" });
/** Marks a sideways-scrolling row that has more to its right (for the edge fade). */
const markOverflow = (el: HTMLElement | null) => {
  if (el) el.dataset.more = String(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
};
const formatTime = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export function BookCallButton({ api, label, email, className, dataAnim, children }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [step, setStep] = useState<Step>({ kind: "loading" });
  const [slots, setSlots] = useState<string[]>([]);
  const [day, setDay] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const base = api.replace(/\/+$/, "");

  const loadSlots = async (message: string | null = null) => {
    setStep({ kind: "loading" });
    setNotice(message);
    try {
      const res = await fetch(`${base}/slots`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data: Slots = await res.json();
      setSlots(data.slots);
      setDay(data.slots[0] ? dayKey(data.slots[0]) : null);
      setStart(null);
      setStep({ kind: "pick" });
    } catch {
      setStep({ kind: "error", message: "The calendar couldn’t be loaded just now." });
    }
  };

  const open = () => {
    dialogRef.current?.showModal();
    document.documentElement.dataset.dialogOpen = "";
    if (step.kind !== "done") void loadSlots();
  };

  const close = () => {
    dialogRef.current?.close();
    delete document.documentElement.dataset.dialogOpen;
  };

  const onClosed = () => {
    delete document.documentElement.dataset.dialogOpen;
    if (step.kind === "done") {
      setStep({ kind: "loading" });
      setStart(null);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!start || sending) return;
    const form = new FormData(event.currentTarget);
    setSending(true);
    setFieldErrors({});
    setNotice(null);
    try {
      const res = await fetch(`${base}/book`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          start,
          name: form.get("name"),
          email: form.get("email"),
          topic: form.get("topic"),
          company: form.get("company"),
          website: form.get("website"),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStep({ kind: "done", booked: data as Booked });
      } else if (res.status === 422 && data.fields) {
        setFieldErrors(data.fields);
      } else if (data.error === "already_booked") {
        setNotice(
          `You already have an intro call booked for ${formatDay(data.start, true)} at ${formatTime(data.start)}. Check your email for the invite.`,
        );
      } else if (data.error === "slot_unavailable") {
        await loadSlots("That time was just taken. Please pick another one.");
      } else {
        setNotice("Something went wrong and the call wasn’t booked. Please try again, or email me instead.");
      }
    } catch {
      setNotice("Something went wrong and the call wasn’t booked. Please try again, or email me instead.");
    } finally {
      setSending(false);
    }
  };

  const days = [...new Set(slots.map(dayKey))];
  const times = slots.filter((s) => dayKey(s) === day);

  return (
    <>
      <button type="button" data-anim={dataAnim} className={className} onClick={open} aria-haspopup="dialog">
        {label}
        {children}
      </button>

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby={titleId}
        onClose={onClosed}
        onClick={(event) => event.target === event.currentTarget && close()}
      >
        <div className={styles.panel}>
          <header className={styles.head}>
            <p className={styles.eyebrow}>15-min intro call · Google Meet</p>
            <h2 id={titleId} className={styles.title}>
              {step.kind === "done" ? "You’re booked in." : step.kind === "details" ? "A little about you" : "Pick a time"}
            </h2>
            <button type="button" className={styles.close} onClick={close} aria-label="Close">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </header>

          <div className={styles.body} aria-live="polite">
            {notice && <p className={styles.notice}>{notice}</p>}

            {step.kind === "loading" && <p className={styles.muted}>Finding open times…</p>}

            {step.kind === "error" && (
              <div className={styles.stack}>
                <p>{step.message}</p>
                <div className={styles.row}>
                  <button type="button" className={styles.primary} onClick={() => loadSlots()}>
                    Try again
                  </button>
                  <a className={styles.secondary} href={`mailto:${email}?subject=${encodeURIComponent("Intro call")}`}>
                    Email me instead
                  </a>
                </div>
              </div>
            )}

            {step.kind === "pick" && slots.length === 0 && (
              <div className={styles.stack}>
                <p>There are no open times in the next few weeks. Drop me an email and we’ll find one.</p>
                <a className={styles.primary} href={`mailto:${email}?subject=${encodeURIComponent("Intro call")}`}>
                  Email me
                </a>
              </div>
            )}

            {step.kind === "pick" && slots.length > 0 && (
              <div className={styles.stack}>
                <p className={styles.lede}>
                  A quick call on Google Meet to get to know each other and talk about what you need.
                </p>
                <div
                  className={styles.days}
                  role="group"
                  aria-label="Day"
                  ref={markOverflow}
                  onScroll={(event) => markOverflow(event.currentTarget)}
                >
                  {days.map((key) => {
                    const first = new Date(slots.find((s) => dayKey(s) === key)!);
                    return (
                      <button
                        key={key}
                        type="button"
                        className={styles.day}
                        aria-pressed={key === day}
                        onClick={() => {
                          setDay(key);
                          setStart(null);
                        }}
                      >
                        <span className={styles.weekday}>{first.toLocaleDateString(undefined, { weekday: "short" })}</span>
                        <span className={styles.date}>{first.toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
                      </button>
                    );
                  })}
                </div>
                <div className={styles.times} role="group" aria-label={day ? `Times on ${formatDay(times[0] ?? "", true)}` : "Times"}>
                  {times.map((iso) => (
                    <button key={iso} type="button" className={styles.time} aria-pressed={iso === start} onClick={() => setStart(iso)}>
                      {formatTime(iso)}
                    </button>
                  ))}
                </div>
                <p className={styles.zone}>Times are shown in your time zone ({visitorZone()}).</p>
                <div className={styles.footer}>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={!start}
                    onClick={() => {
                      setNotice(null);
                      setStep({ kind: "details" });
                    }}
                  >
                    {start ? `Continue with ${formatTime(start)}` : "Choose a time"}
                  </button>
                </div>
              </div>
            )}

            {step.kind === "details" && start && (
              <form className={styles.stack} onSubmit={submit} noValidate>
                <div className={styles.chosen}>
                  <span>
                    <strong>{formatDay(start, true)}</strong> at <strong>{formatTime(start)}</strong>, 15 minutes
                  </span>
                  <button type="button" className={styles.link} onClick={() => setStep({ kind: "pick" })}>
                    Change
                  </button>
                </div>

                <Field label="Your name" name="name" error={fieldErrors.name} autoComplete="name" required />
                <Field label="Email" name="email" type="email" error={fieldErrors.email} autoComplete="email" required hint="The invite and Meet link go here." />
                <Field label="Company or website" name="company" autoComplete="organization" optional />
                <Field label="What would you like to discuss?" name="topic" error={fieldErrors.topic} multiline required hint="A line or two about your project or role." />

                {/* Honeypot: hidden from people, irresistible to bots. */}
                <div className={styles.trap} aria-hidden="true">
                  <label>
                    Website <input name="website" tabIndex={-1} autoComplete="off" />
                  </label>
                </div>

                <div className={styles.footer}>
                  <button type="submit" className={styles.primary} disabled={sending}>
                    {sending ? "Booking…" : "Confirm booking"}
                  </button>
                </div>
              </form>
            )}

            {step.kind === "done" && (
              <div className={styles.stack}>
                <p className={styles.confirm}>
                  <strong>{formatDay(step.booked.start, true)}</strong> at <strong>{formatTime(step.booked.start)}</strong>
                </p>
                <p>
                  A calendar invite with the Google Meet link is on its way to your inbox. Looking forward to speaking
                  with you.
                </p>
                <div className={styles.row}>
                  <button type="button" className={styles.primary} onClick={close}>
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}

function Field({
  label,
  name,
  type = "text",
  error,
  hint,
  multiline,
  required,
  optional,
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  error?: string;
  hint?: string;
  multiline?: boolean;
  required?: boolean;
  optional?: boolean;
  autoComplete?: string;
}) {
  const id = useId();
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined;
  const props = {
    id,
    name,
    required,
    autoComplete,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    className: styles.input,
  };
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
        {optional && <span className={styles.optional}> (optional)</span>}
      </label>
      {multiline ? <textarea rows={3} maxLength={1000} {...props} /> : <input type={type} maxLength={120} {...props} />}
      {hint && !error && (
        <span id={`${id}-hint`} className={styles.hint}>
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-error`} className={styles.error}>
          {error}
        </span>
      )}
    </div>
  );
}
