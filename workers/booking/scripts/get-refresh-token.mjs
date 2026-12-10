// One-time: signs you in to Google and prints the refresh token the booking
// Worker uses. Run from workers/booking:
//
//   node scripts/get-refresh-token.mjs <client-id> <client-secret>
//
// The token stays on your machine: paste it into `npx wrangler secret put
// GOOGLE_REFRESH_TOKEN` and don't commit it anywhere.
import { createServer } from "node:http";

const [clientId, clientSecret] = process.argv.slice(2);
if (!clientId || !clientSecret) {
  console.error("Usage: node scripts/get-refresh-token.mjs <client-id> <client-secret>");
  process.exit(1);
}

const port = 53682;
const redirectUri = `http://127.0.0.1:${port}`;
const scopes = [
  "https://www.googleapis.com/auth/calendar.freebusy", // see when you're busy (not what)
  "https://www.googleapis.com/auth/calendar.events", // create the intro call events
];

const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
authUrl.search = new URLSearchParams({
  client_id: clientId,
  redirect_uri: redirectUri,
  response_type: "code",
  scope: scopes.join(" "),
  access_type: "offline",
  prompt: "consent",
}).toString();

const server = createServer(async (req, res) => {
  const url = new URL(req.url, redirectUri);
  const code = url.searchParams.get("code");
  if (!code) {
    res.writeHead(400).end(url.searchParams.get("error") ?? "No code in the response.");
    return;
  }
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const data = await tokenRes.json();
  if (!data.refresh_token) {
    res.writeHead(500).end("Google returned no refresh token. Check the terminal.");
    console.error("\nNo refresh token in Google's response:", data);
  } else {
    res.writeHead(200, { "Content-Type": "text/plain" }).end("Done. You can close this tab and go back to the terminal.");
    console.log("\nYour refresh token (keep it private):\n");
    console.log(data.refresh_token);
    console.log("\nNext: npx wrangler secret put GOOGLE_REFRESH_TOKEN, then paste it.\n");
  }
  server.close();
});

server.listen(port, "127.0.0.1", () => {
  console.log("Open this link, sign in with the Google account whose calendar takes the bookings:\n");
  console.log(authUrl.toString());
});
