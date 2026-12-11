# Check Level AI Worker

The Worker calls Gemini without putting the API key in the browser or repository. It does not write quiz data to Cloudflare. After generation, the signed-in app saves the returned set to that user's Firestore collection.

## Deploy the Worker

1. Enable a free `workers.dev` subdomain in the Cloudflare dashboard. A custom domain is not required.
2. From this directory, authenticate and deploy:

   ```powershell
   npx wrangler login
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler deploy
   ```

   Enter the Gemini key only at the Wrangler secret prompt. Do not put it in `wrangler.toml`, a `VITE_*` variable, or a committed file.
3. Use the URL printed by Wrangler, with the endpoint path appended:

   ```text
   https://<worker>.<your-subdomain>.workers.dev/api/generate-level-check
   ```

4. In the GitHub repository settings, add the Actions **variable** `VITE_AI_EXAM_WORKER_URL` with that full URL. The URL is public configuration; the Gemini key remains a Cloudflare secret.
5. Run the GitHub Pages deployment workflow to rebuild the static site with the endpoint configured.

The Worker only accepts requests carrying a valid Firebase ID token for this project. The app writes generated sets to `users/{uid}/aiLevelCheckSets` using the existing Firestore rules.

Firebase sign-in prevents anonymous requests, but this version does not impose a per-user generation quota. Set suitable Gemini API usage limits/alerts before making the endpoint public; Gemini charges are separate from Cloudflare usage.

## Local development

Put the Gemini key in the repository-root `.env.local` file (which must remain untracked):

```text
GEMINI_API_KEY=<your Gemini key>
FIREBASE_PROJECT_ID=study-planner-40bc8
```

Then run `npm run dev`, sign in to the app, and start an AI exam. Vite proxies `/api/generate-level-check` to the same Worker implementation locally.
