# BOJIIT AI + live web search deployment

BOJIIT's browser chat now calls a server-side endpoint and renders cited sources. The Cloudflare Worker in `worker/bojiit.js` uses the OpenAI Responses API with its hosted `web_search` tool.

## Deploy the secure backend

1. Create a Cloudflare account and a Worker named `bojiit-api`.
2. Paste the contents of `worker/bojiit.js` into the Worker editor and deploy.
3. In Worker Settings → Variables and Secrets, add secret `OPENAI_API_KEY` with your OpenAI API key. Do not add the key to GitHub or browser JavaScript.
4. Optionally add variable `OPENAI_MODEL` with a model enabled for your API account and web search.
5. In `assets/bojiit-config.js`, set `window.BOJIIT_API_URL` to the deployed Worker URL, for example `https://bojiit-api.<your-subdomain>.workers.dev`.
6. Ensure your OpenAI API account has API billing enabled, then test BOJIIT with a calculation and a question asking for current official information.

## Notes

- GitHub Pages hosts static files only; it cannot securely run the AI server or protect API keys. The Worker is a separate backend deployment.
- The Worker uses live web search when the model decides it is useful. The answer includes citation links returned by the search tool.
- Configure a restrictive CORS allowlist and rate limiting before public launch. The sample uses permissive CORS to make initial testing straightforward.
- Do not describe AI-generated practice as a verified official past-paper question.
