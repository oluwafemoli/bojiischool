# Bojii School Community API

This Worker provides shared online accounts, study groups, direct and group messages, Gists & Gossip, reports and scholarship opportunity submissions. Data is stored in Cloudflare D1, not in each visitor's browser.

## Deploy with Cloudflare Dashboard

1. Open Cloudflare Dashboard → **Workers & Pages** → **D1 SQL Database** → **Create database**. Name it `bojiischool-community`.
2. Open the new database → **Console**. Run the full SQL from `migrations/0001_initial.sql`, then run `migrations/0002_scholarship-submissions.sql`.
3. Go to **Workers & Pages** → **Create** → **Worker**. Name it exactly `bojiischool-community-api`.
4. Open the Worker → **Edit code**. Replace the starter code with the full contents of `index.js` in this folder. Save and deploy.
5. Open **Settings → Bindings → Add → D1 database**. Set the variable name to `DB`, select `bojiischool-community`, and save.
6. Open **Settings → Variables and Secrets**. Add a secret named `ADMIN_EMAILS` with the administrator email address(es), comma-separated. Save and deploy again.
7. Test `https://bojiischool-community-api.kickgospel.workers.dev/health`. It should return JSON with `"ok":true`.

The front-end currently calls that Worker URL. If your Cloudflare Workers subdomain is not `kickgospel`, update the `COMMUNITY_API` URL in `assets/site.js` and `community-hub.html` to match your Worker URL.

## Endpoints

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- `GET /api/leaderboard`, `POST /api/results`, `GET /api/results/mine`, `GET /api/students/:username`
- `GET/POST /api/groups`, `POST /api/groups/:id/join`, `POST /api/groups/:id/leave`, `GET/POST /api/groups/:id/messages`
- `GET /api/conversations`, `POST /api/conversations/direct`, `GET/POST /api/conversations/:id/messages`
- `GET/POST /api/gossip`, `GET/POST /api/gossip/:id/comments`, `POST /api/gossip/:id/react`, `POST /api/gossip/:id/report`
- `POST /api/scholarship-submissions`, `GET /api/scholarship-submissions`
- Admin: `GET /api/admin/reports`, `PATCH /api/admin/reports/:id`, `DELETE /api/admin/gossip/:id`, `GET /api/admin/scholarship-submissions`, `PATCH /api/admin/scholarship-submissions/:id`

## Security and operations

- Passwords are PBKDF2-SHA256 hashed in the Worker; session tokens are stored as SHA-256 hashes in D1.
- Authenticated API requests use a Bearer token. Sessions expire after 30 days.
- Scholarship suggestions enter a pending review queue; only approved entries are returned from the public submissions endpoint.
- Gists & Gossip posts are visible to signed-in community users and can be reported. Moderators are configured through `ADMIN_EMAILS`.
- Configure Cloudflare Turnstile/rate limiting and a clear privacy policy before opening public registration at scale.
- Existing accounts saved only in local browser storage can be migrated on their next sign-in after this Worker is deployed, provided the old password is available.
- Other older site features (for example existing CBT history and scholarship bookmarks) still need separate migration from local browser storage to D1. This Worker does not silently sync those legacy records.

## Social and partner features

After the original setup, apply these additional D1 migrations in order:

3. Run the full SQL in `migrations/0003-exam-results.sql` to enable shared CBT results and the verified leaderboard.
4. Run the full SQL in `migrations/0004-social-partners.sql` to enable student search, follows and partner applications.

The new Connect page uses:
- `GET /api/students/search?q=...`
- `GET /api/follows`
- `POST /api/follows/:username`
- `DELETE /api/follows/:username`

The Partner Dashboard uses:
- `GET /api/partners/me`
- `POST /api/partners/apply`

Moderators review applications through:
- `GET /api/admin/partner-applications`
- `PATCH /api/admin/partner-applications/:id`

Apply migration 0004 before using Find Friends or submitting a CBT Centre/Agent application. The Worker code must also be redeployed after updating `index.js`.


6. Run `migrations/0006-friends.sql` after migrations 0001–0005 to enable incoming/outgoing friend requests and accepted friendships.

The Friends page (`/connect.html`) uses:
- `GET /api/students/search?q=...` (student search and relationship status)
- `GET /api/friends`
- `GET /api/friend-requests`
- `POST /api/friend-requests/:username`
- `PATCH /api/friend-requests/:id` with `{"action":"accept"}` or `{"action":"decline"}`
- `DELETE /api/friends/:username`
- `GET /api/students/:username` (profile details and exam history)
- `GET /api/auth/me` and `PATCH /api/profile/me` (own profile details)

Friend requests and accepted friendships are stored in D1. The existing one-way follow feature remains available separately. All community routes require a valid signed-in session.

## Question bank management

5. Run `migrations/0005-exam-question-bank.sql` after migrations 0001–0004.

The admin question manager is `/question-bank-admin.html`. It uses `ADMIN_EMAILS` and supports question creation, draft/publish, and deletion. The CBT engine checks the shared published bank first for the selected exam and subject, then uses its small built-in starter set if no shared questions are available.

- `GET /api/questions?exam=JAMB&subject=Physics`
- `GET /api/admin/questions`
- `POST /api/admin/questions`
- `PATCH /api/admin/questions/:id`
- `DELETE /api/admin/questions/:id`
