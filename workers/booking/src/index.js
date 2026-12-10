/**
 * Intro call booking API for rohitkumarmishra.com.
 *
 *   GET  /slots  → open 15-minute slots for the next few weeks
 *   POST /book   → books one: creates the event in Rohit's Google Calendar
 *                  with a Google Meet link and emails the visitor an invite
 *   GET  /bookings → for the site's admin: intro calls booked through this
 *                  Worker (last 30 days and upcoming). Needs the admin's GitHub
 *                  token as a Bearer token, with write access to ADMIN_REPO.
 *
 * The site is static, so this Worker is the only part that talks to Google.
 * It signs in as Rohit with an OAuth refresh token (see ../README.md) and only
 * ever reads free/busy times and creates events.
 *
 * Availability is set in wrangler.toml [vars]; secrets (GOOGLE_CLIENT_ID,
 * GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN) with `wrangler secret put`.
 */

const GOOGLE = "https://www.googleapis.com/calendar/v3";
const SOURCE = "portfolio-intro-call"; // tags events this Worker created

const worker = {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    const { pathname } = new URL(request.url);
    try {
      if (request.method === "GET" && pathname === "/slots") {
        return json(await listSlots(env), 200, { ...cors, "Cache-Control": "no-store" });
      }
      if (request.method === "GET" && pathname === "/bookings") {
        if (!(await isAdmin(request, env))) return json({ error: "unauthorized" }, 401, cors);
        return json(await listBookings(env), 200, { ...cors, "Cache-Control": "no-store" });
      }
      if (request.method === "POST" && pathname === "/book") {
        const { status, body } = await book(request, env);
        return json(body, status, cors);
      }
      return json({ error: "not_found" }, 404, cors);
    } catch (error) {
      console.error(error);
      return json({ error: "server_error" }, 500, cors);
    }
  },
};

export default worker;

/* ---------- Settings ---------- */

function settings(env) {
  const num = (value, fallback) => (Number.isFinite(Number(value)) && value !== "" ? Number(value) : fallback);
  const [from, to] = String(env.WORK_HOURS || "13:30-18:30").split("-");
  return {
    calendarId: env.CALENDAR_ID || "primary",
    timeZone: env.TIMEZONE || "Asia/Kolkata",
    workDays: String(env.WORK_DAYS || "1,2,3,4,5").split(",").map(Number), // 0 = Sunday
    dayStart: minutes(from),
    dayEnd: minutes(to),
    slotMinutes: num(env.SLOT_MINUTES, 15),
    bufferMinutes: num(env.BUFFER_MINUTES, 10),
    minNoticeHours: num(env.MIN_NOTICE_HOURS, 12),
    horizonDays: num(env.HORIZON_DAYS, 21),
    maxPerDay: num(env.MAX_PER_DAY, 4),
    ownerName: env.OWNER_NAME || "Rohit Kumar Mishra",
  };
}

const minutes = (hhmm) => {
  const [h, m] = hhmm.trim().split(":").map(Number);
  return h * 60 + (m || 0);
};

/* ---------- Slots ---------- */

async function listSlots(env, now = new Date()) {
  const s = settings(env);
  const { candidates, rangeStart, rangeEnd } = candidateSlots(s, now);
  if (candidates.length === 0) return { timeZone: s.timeZone, slotMinutes: s.slotMinutes, slots: [] };

  const [busy, booked] = await Promise.all([
    freeBusy(env, s, rangeStart, rangeEnd),
    bookedByDay(env, s, rangeStart, rangeEnd),
  ]);
  const slots = candidates.filter((slot) => isOpen(slot, busy, booked, s)).map((slot) => slot.start.toISOString());
  return { timeZone: s.timeZone, slotMinutes: s.slotMinutes, slots };
}

/** Every slot inside working hours from now + notice to the horizon. */
function candidateSlots(s, now) {
  const earliest = new Date(now.getTime() + s.minNoticeHours * 3600_000);
  const candidates = [];
  const today = zonedParts(now, s.timeZone);

  for (let offset = 0; offset <= s.horizonDays; offset++) {
    // Noon UTC on the calendar day avoids slipping a day across offsets.
    const day = new Date(Date.UTC(today.year, today.month - 1, today.day + offset, 12));
    const y = day.getUTCFullYear();
    const m = day.getUTCMonth() + 1;
    const d = day.getUTCDate();
    if (!s.workDays.includes(day.getUTCDay())) continue;

    for (let t = s.dayStart; t + s.slotMinutes <= s.dayEnd; t += s.slotMinutes) {
      const start = zonedToUtc(y, m, d, Math.floor(t / 60), t % 60, s.timeZone);
      if (start < earliest) continue;
      candidates.push({ start, end: new Date(start.getTime() + s.slotMinutes * 60_000), dayKey: `${y}-${m}-${d}` });
    }
  }
  const rangeStart = candidates[0]?.start ?? now;
  const rangeEnd = candidates.at(-1)?.end ?? now;
  return { candidates, rangeStart, rangeEnd };
}

function isOpen(slot, busy, booked, s) {
  if ((booked.get(slot.dayKey) ?? 0) >= s.maxPerDay) return false;
  const pad = s.bufferMinutes * 60_000;
  const from = slot.start.getTime() - pad;
  const to = slot.end.getTime() + pad;
  return !busy.some((b) => b.start < to && b.end > from);
}

/* ---------- Booking ---------- */

async function book(request, env) {
  let input;
  try {
    input = await request.json();
  } catch {
    return { status: 400, body: { error: "invalid_request" } };
  }

  // Honeypot: people never see this field, bots fill it. Pretend it worked.
  if (input.website) return { status: 200, body: { ok: true } };

  const name = clean(input.name, 80);
  const email = clean(input.email, 120).toLowerCase();
  const topic = clean(input.topic, 1000);
  const company = clean(input.company, 120);
  const start = new Date(input.start);
  const fields = {};
  if (name.length < 2) fields.name = "Please add your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fields.email = "Please add a valid email address.";
  if (topic.length < 5) fields.topic = "Please add a line about what you’d like to discuss.";
  if (Number.isNaN(start.getTime())) fields.start = "Please pick a time.";
  if (Object.keys(fields).length) return { status: 422, body: { error: "invalid_fields", fields } };

  const s = settings(env);
  const now = new Date();
  const { candidates, rangeStart, rangeEnd } = candidateSlots(s, now);
  const slot = candidates.find((c) => c.start.getTime() === start.getTime());
  if (!slot) return { status: 409, body: { error: "slot_unavailable" } };

  const [busy, booked, upcoming] = await Promise.all([
    freeBusy(env, s, rangeStart, rangeEnd),
    bookedByDay(env, s, rangeStart, rangeEnd),
    upcomingFor(env, s, email, now, rangeEnd),
  ]);
  if (!isOpen(slot, busy, booked, s)) return { status: 409, body: { error: "slot_unavailable" } };
  if (upcoming) return { status: 409, body: { error: "already_booked", start: upcoming } };

  const event = await google(env, `/calendars/${encodeURIComponent(s.calendarId)}/events?conferenceDataVersion=1&sendUpdates=all`, {
    method: "POST",
    body: {
      summary: `Intro call: ${name} × ${s.ownerName.split(" ")[0]}`,
      description: [
        `15-minute intro call booked from rohitkumarmishra.com.`,
        ``,
        `Name: ${name}`,
        `Email: ${email}`,
        company ? `Company / website: ${company}` : null,
        ``,
        `What they’d like to discuss:`,
        topic,
      ]
        .filter((line) => line !== null)
        .join("\n"),
      start: { dateTime: slot.start.toISOString() },
      end: { dateTime: slot.end.toISOString() },
      attendees: [{ email, displayName: name }],
      conferenceData: {
        createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } },
      },
      extendedProperties: { private: { source: SOURCE, email } },
      guestsCanModify: false,
      reminders: { useDefault: true },
    },
  });

  return {
    status: 200,
    body: {
      ok: true,
      start: slot.start.toISOString(),
      end: slot.end.toISOString(),
      meetLink: event.hangoutLink ?? null,
    },
  };
}

const clean = (value, max) => (typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max) : "");

/* ---------- Google Calendar ---------- */

async function freeBusy(env, s, timeMin, timeMax) {
  const data = await google(env, "/freeBusy", {
    method: "POST",
    body: { timeMin: timeMin.toISOString(), timeMax: timeMax.toISOString(), items: [{ id: s.calendarId }] },
  });
  const cal = data.calendars?.[s.calendarId] ?? Object.values(data.calendars ?? {})[0];
  if (cal?.errors?.length) throw new Error(`freeBusy: ${JSON.stringify(cal.errors)}`);
  return (cal?.busy ?? []).map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }));
}

/** Intro calls already booked through this Worker, counted per local day. */
async function bookedByDay(env, s, timeMin, timeMax) {
  const events = await listOwnEvents(env, s, timeMin, timeMax, `source=${SOURCE}`);
  const counts = new Map();
  for (const event of events) {
    const p = zonedParts(new Date(event.start?.dateTime ?? event.start?.date), s.timeZone);
    const key = `${p.year}-${p.month}-${p.day}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** One upcoming intro call per email address. */
async function upcomingFor(env, s, email, timeMin, timeMax) {
  const events = await listOwnEvents(env, s, timeMin, timeMax, `email=${email}`);
  return events[0]?.start?.dateTime ?? null;
}

async function listOwnEvents(env, s, timeMin, timeMax, property) {
  const params = new URLSearchParams({
    timeMin: timeMin.toISOString(),
    timeMax: new Date(Math.max(timeMax.getTime(), timeMin.getTime() + 60_000)).toISOString(),
    singleEvents: "true",
    maxResults: "250",
    privateExtendedProperty: property,
  });
  const data = await google(env, `/calendars/${encodeURIComponent(s.calendarId)}/events?${params}`);
  return (data.items ?? []).filter((e) => e.status !== "cancelled");
}

/* ---------- Admin: bookings list ---------- */

const ADMIN_PAST_DAYS = 30;

/** Intro calls booked through this Worker, oldest first, with what the visitor wrote. */
async function listBookings(env, now = new Date()) {
  const s = settings(env);
  const timeMin = new Date(now.getTime() - ADMIN_PAST_DAYS * 86_400_000);
  const timeMax = new Date(now.getTime() + (s.horizonDays + 30) * 86_400_000);
  const params = new URLSearchParams({
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    showDeleted: "true",
    maxResults: "250",
    privateExtendedProperty: `source=${SOURCE}`,
  });
  const data = await google(env, `/calendars/${encodeURIComponent(s.calendarId)}/events?${params}`);
  return {
    timeZone: s.timeZone,
    bookings: (data.items ?? []).map((event) => {
      const details = parseDescription(event.description ?? "");
      const guest = event.attendees?.find((a) => !a.self && !a.organizer) ?? event.attendees?.[0];
      return {
        id: event.id,
        start: event.start?.dateTime ?? event.start?.date ?? null,
        end: event.end?.dateTime ?? event.end?.date ?? null,
        cancelled: event.status === "cancelled",
        name: details.name || guest?.displayName || "",
        email: event.extendedProperties?.private?.email || details.email || guest?.email || "",
        company: details.company,
        topic: details.topic,
        /** accepted · declined · tentative · needsAction */
        response: guest?.responseStatus ?? null,
        meetLink: event.hangoutLink ?? null,
        calendarLink: event.htmlLink ?? null,
      };
    }),
  };
}

/** Reads back the fields book() writes into the event description. */
function parseDescription(text) {
  const field = (label) => text.match(new RegExp(`^${label}:[ \\t]*(.*)$`, "m"))?.[1]?.trim() ?? "";
  const topic = text.split(/^What they.d like to discuss:\s*$/m)[1]?.trim() ?? "";
  return { name: field("Name"), email: field("Email"), company: field("Company / website"), topic };
}

/* ---------- Admin: sign-in ---------- */

const adminCache = new Map(); // sha256(token) → expiry, per isolate

/**
 * The admin signs in to the CMS with a GitHub token. Anyone whose token can
 * push to ADMIN_REPO (the site's repository) may see bookings. Tokens are
 * checked with GitHub and the result kept for 5 minutes, by hash only.
 */
async function isAdmin(request, env) {
  const token = (request.headers.get("Authorization") ?? "").match(/^Bearer\s+(\S+)$/i)?.[1];
  const repo = String(env.ADMIN_REPO || "");
  if (!token || !repo.includes("/")) return false;

  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const key = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if ((adminCache.get(key) ?? 0) > Date.now()) return true;

  const res = await fetch(`https://api.github.com/repos/${repo}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "portfolio-booking-worker",
    },
  });
  if (!res.ok) return false;
  const data = await res.json();
  if (data.permissions?.push !== true) return false;
  adminCache.set(key, Date.now() + 5 * 60_000);
  return true;
}

let cachedToken = null; // { value, expires } — lives as long as the isolate

async function accessToken(env) {
  if (cachedToken && cachedToken.expires > Date.now() + 60_000) return cachedToken.value;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`token: ${res.status} ${await res.text()}`);
  const data = await res.json();
  cachedToken = { value: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return cachedToken.value;
}

async function google(env, path, { method = "GET", body } = {}) {
  const res = await fetch(`${GOOGLE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await accessToken(env)}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`google ${method} ${path.split("?")[0]}: ${res.status} ${await res.text()}`);
  return res.json();
}

/* ---------- Time zones ---------- */

function zonedParts(date, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    })
      .formatToParts(date)
      .map((p) => [p.type, Number(p.value)]),
  );
  return parts;
}

/** The UTC instant of a wall-clock time in a time zone (DST-safe). */
function zonedToUtc(year, month, day, hour, minute, timeZone) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const offsetAt = (instant) => {
    const p = zonedParts(new Date(instant), timeZone);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - instant;
  };
  let utc = guess - offsetAt(guess);
  utc = guess - offsetAt(utc);
  return new Date(utc);
}

/* ---------- HTTP ---------- */

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") ?? "";
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map((o) => o.trim()).filter(Boolean);
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] ?? "",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

const json = (body, status, headers) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });

export const _test = { parseDescription, listBookings, candidateSlots, isOpen, zonedToUtc, settings, resetToken: () => (cachedToken = null) };
