// One-time: connects the booking Worker to your Google Calendar.
// Run from workers/booking, after `npx wrangler deploy`:
//
//   node scripts/setup-google.mjs <path to the client_secret_….json from Google Cloud>
//
// It opens Google's sign-in, then stores GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
// and GOOGLE_REFRESH_TOKEN as Worker secrets with `wrangler secret put`. The
// values go straight from Google to Cloudflare: nothing secret is printed or
// written to disk. Delete the downloaded JSON afterwards.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/setup-google.mjs <client_secret_….json>");
  process.exit(1);
}
const config = JSON.parse(readFileSync(file, "utf8"));
const { client_id: clientId, client_secret: clientSecret } = config.installed ?? config.web ?? {};
if (!clientId || !clientSecret) {
  console.error("That file has no OAuth client ID and secret. Download the JSON of a Desktop app client.");
  process.exit(1);
}

const port = 53682;
const redirectUri = `http://127.0.0.1:${port}`;
const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
authUrl.search = new URLSearchParams({
  client_id: clientId,
  redirect_uri: redirectUri,
  response_type: "code",
  scope: [
    "https://www.googleapis.com/auth/calendar.freebusy", // when you're busy, not what
    "https://www.googleapis.com/auth/calendar.events", // create the intro call events
  ].join(" "),
  access_type: "offline",
  prompt: "consent",
}).toString();

const putSecret = (name, value) =>
  new Promise((resolve, reject) => {
    const child = spawn("npx", ["wrangler", "secret", "put", name], { shell: true, stdio: ["pipe", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`${name}: ${err.trim()}`))));
    child.stdin.end(value);
  });

const server = createServer(async (req, res) => {
  const url = new URL(req.url, redirectUri);
  const code = url.searchParams.get("code");
  if (!code) {
    res.writeHead(400).end(url.searchParams.get("error") ?? "No code in the response.");
    return;
  }
  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
    });
    const data = await tokenRes.json();
    if (!data.refresh_token) throw new Error(`Google returned no refresh token (${data.error ?? tokenRes.status}).`);

    console.log("Signed in. Saving the Worker secrets…");
    await putSecret("GOOGLE_CLIENT_ID", clientId);
    await putSecret("GOOGLE_CLIENT_SECRET", clientSecret);
    await putSecret("GOOGLE_REFRESH_TOKEN", data.refresh_token);
    console.log("Done: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REFRESH_TOKEN are set.");
    res.writeHead(200, { "Content-Type": "text/plain" }).end("Done. Booking is connected to your calendar. You can close this tab.");
  } catch (error) {
    console.error(String(error.message ?? error));
    res.writeHead(500, { "Content-Type": "text/plain" }).end("Something went wrong. Check the terminal.");
    process.exitCode = 1;
  }
  server.close();
});

server.listen(port, "127.0.0.1", () => {
  console.log("Open this link and sign in with the Google account whose calendar takes the bookings:\n");
  console.log(authUrl.toString());
});
