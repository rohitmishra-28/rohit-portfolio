# What the chat assistant knows

The chat widget (`public/chat-widget.js`) talks to a Cloudflare Worker whose code
lives in [`workers/chat`](../workers/chat/src/index.js). The Worker answers from two
sources:

1. **The site's `/llms.txt`**, fetched live and cached for 10 minutes. It's generated
   from the CMS, so featured work, every client, services, the toolkit and the booking
   link are always current. Change those in the CMS and the assistant follows within
   about 10 minutes of the deploy. Nothing to edit in the Worker.
2. **`SYSTEM_PROMPT` in the Worker**: the rules (tone, languages, what not to guess)
   and the résumé, for career detail that rarely changes. When the résumé changes,
   update the RESUME block there and redeploy.

Both text chat and voice calls (Gemini Live) use the same knowledge.

## Deploying changes

From `workers/chat`:

```powershell
npx wrangler deploy
```

`keep_vars = true` in `wrangler.toml` keeps the `GEMINI_API_KEY` variable set in the
Cloudflare dashboard. Don't edit the code in the dashboard any more: the next deploy
from the repo would overwrite it.
