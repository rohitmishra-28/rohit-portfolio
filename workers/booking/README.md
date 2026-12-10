# Intro call booking Worker

Visitors book a 15-minute intro call without leaving rohitkumarmishra.com. The
site shows a booking dialog; this Cloudflare Worker checks your Google Calendar
for free times and creates the event with a Google Meet link. Google then emails
the visitor the invite.

- `GET /slots`: open slots (your working hours, minus anything in your
  calendar, with a buffer either side)
- `POST /book`: books one slot: `{ start, name, email, topic, company? }`

Availability (days, hours, notice, buffer, daily limit) lives in
`wrangler.toml` under `[vars]`. Change it there and redeploy.

Guards: a hidden honeypot field for bots, one upcoming call per email address,
at most `MAX_PER_DAY` calls a day, and every booking re-checked against your
calendar before it's created.

## One-time setup (about 15 minutes)

### 1. Google Cloud: a project, the API and an OAuth client

1. Open <https://console.cloud.google.com/>, signed in with the Google account
   whose calendar should take the bookings, and create a project (for example
   "Portfolio booking").
2. **APIs & Services → Library**: search for **Google Calendar API** and click
   **Enable**.
3. **APIs & Services → OAuth consent screen** (shown as "Google Auth Platform"):
   - App name "Portfolio booking", your email as the support and contact email.
   - Audience: **External**.
   - Under **Audience**, click **Publish app** so it is **In production**. Apps
     left in "Testing" have their refresh tokens expire after 7 days, which
     would break booking every week. You don't need Google's verification: you
     are the only person who signs in, and you'll click past the "unverified
     app" warning once.
4. **Clients → Create client**: type **Desktop app**, any name. Copy the
   **Client ID** and **Client secret**.

### 2. Get a refresh token

From this folder (`workers/booking`):

```powershell
node scripts/get-refresh-token.mjs YOUR_CLIENT_ID YOUR_CLIENT_SECRET
```

Open the link it prints, sign in, and allow access. On "Google hasn't verified
this app" click **Advanced → Go to Portfolio booking**. The terminal prints the
refresh token. It only allows seeing when you're busy and creating events.

### 3. Deploy the Worker

```powershell
npx wrangler login
```

```powershell
npx wrangler deploy
```

Then add the three secrets (each command asks you to paste the value):

```powershell
npx wrangler secret put GOOGLE_CLIENT_ID
```

```powershell
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

```powershell
npx wrangler secret put GOOGLE_REFRESH_TOKEN
```

Deploy prints the Worker's address, like
`https://portfolio-booking.<your-subdomain>.workers.dev`. Open
`<that address>/slots` in a browser: you should see your open slots as JSON.

### 4. Turn it on in the site

In the CMS, **Settings → Intro call booking API**, paste the Worker address
(no trailing slash) and publish. The "Book a 15-min intro call" buttons appear
in Contact and on the all-projects page.

## Changing things later

- **Hours, days, buffer, notice, daily limit**: edit `[vars]` in
  `wrangler.toml`, then `npx wrangler deploy`.
- **Cancel or move a call**: do it in Google Calendar as usual; the visitor is
  notified by Google and the slot reopens.
- **Turn booking off**: clear the CMS field. The buttons disappear.
- **Revoke access**: <https://myaccount.google.com/permissions> → Portfolio
  booking → Remove access.
