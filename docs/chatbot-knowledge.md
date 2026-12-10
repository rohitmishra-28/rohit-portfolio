# Chatbot knowledge: read it from the site

The chat widget's answers come from the Cloudflare Worker's `SYSTEM_PROMPT`, which is edited by
hand in the Cloudflare dashboard. Projects and clients added in the CMS don't reach it, so it
drifts: in December 2026 it didn't know about Littlearth, Simply Sofas, Seiko Clocks, Adeelite,
Infinitea, Alba Watches, Tarinika, Paksha or TrueSouth, and it said Grand Seiko was done at
VML India (the Journey section says Protocol10).

The site already publishes everything it says about Rohit as plain text at
[`/llms.txt`](https://rohitkumarmishra.com/llms.txt): profile, career, featured work, every client
with its store links, and expertise. It's rebuilt from the CMS content on every deploy. This
change makes the Worker add that file to its instructions, so the chatbot (typed and voice) stays
in step with the site with no further edits.

## 1. Add this code to the Worker

In the Cloudflare dashboard: **Workers & Pages → wandering-union-2c45 → Edit code**. Paste this
block near the top of the file, outside the `fetch` handler:

```js
// ---- Site knowledge: the portfolio's /llms.txt, rebuilt from the CMS on every deploy ----
const SITE_KNOWLEDGE_URL = "https://rohitkumarmishra.com/llms.txt";
const SITE_KNOWLEDGE_TTL = 10 * 60 * 1000; // refetch at most every 10 minutes
let siteKnowledge = { text: "", fetchedAt: 0 };

async function getSiteKnowledge() {
  if (siteKnowledge.text && Date.now() - siteKnowledge.fetchedAt < SITE_KNOWLEDGE_TTL) {
    return siteKnowledge.text;
  }
  try {
    const r = await fetch(SITE_KNOWLEDGE_URL, { cf: { cacheTtl: 600, cacheEverything: true } });
    if (r.ok) siteKnowledge = { text: await r.text(), fetchedAt: Date.now() };
  } catch (e) {
    console.log("site knowledge", String(e)); // keep the last good copy, or none
  }
  return siteKnowledge.text;
}

/** SYSTEM_PROMPT plus the site's current content, which wins where they disagree. */
async function systemPrompt() {
  const site = await getSiteKnowledge();
  if (!site) return SYSTEM_PROMPT;
  return `${SYSTEM_PROMPT}

The following is Rohit's portfolio as published today at rohitkumarmishra.com. It is newer than
anything above: where they disagree about projects, clients, employers or dates, trust this.
Mention a client's website only if it is listed here.

${site}`;
}
```

## 2. Use it instead of `SYSTEM_PROMPT`

Replace each place the Worker passes `SYSTEM_PROMPT` to Gemini with `await systemPrompt()`:

- **Typed chat**, inside the `fetch` handler, wherever the request to Gemini is built, e.g.
  `systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] }` becomes
  `systemInstruction: { parts: [{ text: await systemPrompt() }] }`.
- **Voice calls**, in `handleLiveToken` (see [voice-agent-worker.md](voice-agent-worker.md)):
  `SYSTEM_PROMPT + "\n" + LIVE_RULES` becomes `(await systemPrompt()) + "\n" + LIVE_RULES`.

Both are already inside `async` functions, so `await` works there as is. Click **Deploy**.

## 3. Trim `SYSTEM_PROMPT`

With the site content added, `SYSTEM_PROMPT` only needs the parts the site doesn't say: tone,
what to do and not do, and anything you want the bot to know that isn't published. Remove or
correct its list of projects and clients so the two can't contradict each other. In particular,
fix the line that places Grand Seiko and Seiko at VML India, if it's there.

While you're there, add this so visitors who want to talk are pointed to the booking button
(`/llms.txt` lists it once **Settings › Intro call booking API** is set in the CMS):

> When a visitor asks about hiring Rohit, working with him, his availability or meeting him,
> suggest booking a 15-minute intro call with the "Book a 15-min intro call" button in the
> Contact section (https://rohitkumarmishra.com/#contact), alongside his email.

## 4. Test it

Ask the chat: "Has Rohit worked with Littlearth or Alba Watches?" It should say yes and give
the websites. If it still says no, open the Worker's **Logs** tab and look for a
`site knowledge` line.

## Notes

- `/llms.txt` is public already, so nothing new is exposed.
- Cost: the file adds about 2,000 tokens to each request's instructions.
- After a deploy, the chatbot picks up changes within about 10 minutes (the cache above).
