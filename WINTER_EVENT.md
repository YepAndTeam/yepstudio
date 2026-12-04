# Winter event 2026: integration status

## Immediate deploy scope and acceptance criteria

The first deploy scope is room awakening, shared energy, the contribution ranking and the single bonus draw. Actual gift purchases/delivery, postcard collection, scheduled New Year sending, additional decorations and retention housekeeping are deferred. Saved data is preserved while features are disabled.

Implemented release gates:

- Production frontend loads /api/runtime-config.js before its main module. The response contains only public booleans and is no-store.
- WINTER_EVENT_ENABLED=1 enables the winter navigation/theme and API. Setting it to 0 restores normal navigation on reload and closes winter APIs without deleting data. No rebuild is needed for changing the server flag.
- While enabled, winter styling is mandatory for every user: the store forces the dark base, the settings picker is disabled, client theme preference writes are ignored and POST /api/me/theme rejects changes. Stored prior themes/preferences are preserved. Turning the event off and reloading restores the normal theme controls and saved choice.
- Production calls same-origin /api/winter with X-Init-Data. Local fake account headers and fake subscription controls are not used in production. The isolated entry point is never the deployment command.
- WINTER_CARDS_ENABLED defaults to 0. Both POST /cards and POST /photos are server-blocked while disabled; the UI shows “Открытки — скоро”. Local mode sets the flag to 1 for testing. Do not turn collection on until the delivery queue/scheduler is implemented and verified.
- Bonus results are persisted once, and the UI explicitly says prize delivery opens later. The admin list only changes administrative status; nothing is sent automatically.
- Automated release checks cover Telegram signed initData, rejected dev/test headers, disabled postcard routes, admin permissions, single saved prize, runtime rollback, built entry ordering and frontend production auth/URL selection.

Release defaults: winter is enabled if WINTER_EVENT_ENABLED is unset; postcard collection remains disabled. Set WINTER_EVENT_ENABLED=0 to roll back. Render configuration for the first deploy: existing start command for main:app; WINTER_EVENT_ENABLED=1; WINTER_CARDS_ENABLED=0; existing BOT_TOKEN/ADMIN_IDS; existing DATABASE_URL; existing Cloudinary credentials can remain as they are. Keep DEV_USER_ID unset on the production service. No winter_local.py process or local preview HTML is deployed.

Before enabling the flag for everyone, smoke-test the deployed build in Telegram on two accounts: authentication, personal 100 taps, shared energy/ranking, real @yab_just subscription check, one result after reopen and non-admin rejection of the prize list. These external checks have not been run locally. If they fail, set WINTER_EVENT_ENABLED=0 and reload the app; do not delete tables. A live Cloudinary test becomes required before enabling postcards, not before the restricted first deploy.

Current state: code and automated local acceptance checks are prepared. No deployment, external Telegram membership check, Cloudinary live test, PostgreSQL concurrency test or real prize sending has been performed in this work.

The local preview has two modes. The original visual mock still uses browser storage. With `?winter=1&server=1` it uses the isolated API for progress, shared energy, rankings, recipients, postcards with private photos, and the single persisted bonus draw. Subscription answers alone are simulated by the local server. Production uses its own same-origin API, its real Telegram user ID and runtime server flags.

## Isolated local preview

Start from the repository root: `python -m uvicorn winter_local:app --host 127.0.0.1 --port 8094`.

This entry point forces a separate `.winter-local.sqlite3` database before importing database.py. It does not import main.py or connect to Neon. It creates six fake recipients, and allows test accounts 910001 and 910002 through an explicit local-only header. Never deploy this entry point. Production routes retain existing Telegram authentication.

- Account 1: http://127.0.0.1:5190/studio-live-preview.html?winter=1&server=1
- Account 2: http://127.0.0.1:5190/studio-live-preview.html?winter=1&server=1&account=2

The Vite preview forwards only the isolated winter URL to real fetch; all other winter preview sections continue to use demo data. API state polls every three seconds. Tap requests are serialized and retry once using the same UUID. No automatic fallback from API state to browser mock occurs. The resetRoom visual-mock parameter does not reset server data.

## Server foundation

The router is registered in main.py. WINTER_EVENT_ENABLED=1 enables its endpoints; this release defaults to enabled; explicit 0 disables routes (404). Disabling the event preserves its tables and data. Existing startup create_all registers the new tables. Production startup and Neon migration have not been run.

- GET /api/winter: personal progress, shared energy, public gifts and own cards.
- POST /api/winter/tap: request_id (UUID), kind room or tree. Retries must reuse the same ID.
- GET /api/winter/recipients?q=: up to 20 existing users, excluding the sender.
- POST /api/winter/cards: recipient_id, text, optional card_id to edit an owned card.
- POST /api/winter/photos: raw JPEG, PNG or WebP, maximum 5 MiB; returns photo_id.
- GET /api/winter/photos/{photo_id}: authenticated sender-only download, never a public image URL.

Uses existing Telegram authentication and database dependencies. PostgreSQL mutations lock the season row; concurrent row initialization uses ON CONFLICT. Energy decays on access without a background database tick. The first 100 personal taps do not charge the shared tree. One energy unlocks cards permanently for the season. Five cards per sender, one per recipient. Public gift responses contain only gift ID and author; private messages are returned only to their sender.

Cutoff: 2026-12-31 18:59 UTC (23:59 Kazakhstan).

## Private photos

Local mode configures `.winter-private-media` outside static and excluded from Git. PostgreSQL/SQLite stores only UUID, owner, season, optional card link, creation time and byte size. JPEG/PNG/WebP is decoded, bounded to 16 megapixels, scaled to 1600 px and re-encoded as JPEG without original EXIF. Up to 30 uploads per owner per 24 hours. Files are served with authentication, private/no-store and nosniff headers. Even the intended recipient cannot fetch a photo before the future delivery step; there is no recipient photo endpoint yet.

Send photo_id when saving a card. An omitted field retains the existing photo; explicit null removes the attachment. Replacing/removing detaches the previous photo, and a photo cannot be attached to multiple cards. The public gift list never contains a photo ID. The editor fetches its own preview with authentication into an object URL.

The default production backend is now Cloudinary (`WINTER_MEDIA_BACKEND=cloudinary`, also the default when unset), using the same CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET variables as avatar/banner uploads. Credentials are shared through cloudinary_config.py. No new Cloudinary account is required. Winter uploads use type=authenticated, a separate yab/winter/2026/{UUID} namespace and overwrite=false. The winter_cloud_photos table stores only cloud name and public ID, with no signed URL. New tables are registered by existing startup create_all; no production startup has been run here.

The API checks ownership first, then fetches the image using a signed private download request expiring in 60 seconds and proxies the JPEG bytes. The signed URL never leaves the backend. Missing credentials or a provider outage never falls back to a public upload or local filesystem. Unconfirmed uploads and DB commit failures trigger best-effort deletion of the newly created asset; cleanup failures are logged without credentials.

The local entry point continues to use an explicit filesystem backend by default. To test Cloudinary locally with configured credentials, set WINTER_LOCAL_MEDIA_BACKEND=cloudinary before launching winter_local.py. WINTER_PRIVATE_MEDIA_DIR is used only for filesystem images. Existing filesystem photos remain readable locally and are not automatically migrated to Cloudinary. Pointing this directory into static is rejected. Retention/cleanup for detached/replaced assets remains before production launch.

Cloudinary behavior was checked against https://cloudinary.com/documentation/control_access_to_media and the official Python SDK private_download_url implementation. Live upload/download was not possible because Cloudinary credentials were absent locally; automated tests use a mocked provider transport.

## Remaining work

Live validation of private Cloudinary storage and asset retention, durable delivery queues and an external scheduler remain before opening postcard collection. Production UI/API wiring and server-driven seasonal navigation are implemented. Test PostgreSQL concurrency, real channel membership and two Telegram accounts on a phone at deployment. No production deployment or mailing has been performed.

## Bonus and manual prizes

Channel: https://t.me/yab_just (@yab_just). The production checker uses getChatMember with BOT_TOKEN and accepts member/administrator/creator or restricted with is_member=true. API failures return 503 without consuming a draw. The bot must be a channel administrator for reliable checks: https://core.telegram.org/bots/api#getchatmember . No real Telegram requests were made during local tests.

- GET /api/winter/bonus: own eligibility (10 unique tree taps), saved result and channel link.
- POST /api/winter/bonus/check: verify subscription and save verification, without drawing.
- POST /api/winter/bonus/open: recheck subscription before a new draw; persist one result before responding. Saved results can be retrieved even if Telegram verification is currently unavailable.
- GET /api/winter/admin/prizes?limit=50&offset=0: authenticated administrator-only paginated list of manual winners, no postcard contents.
- POST /api/winter/admin/prizes/status: user_id, status pending/sent. Stores status, sent timestamp and updating admin; never sends anything.

WinterBonus has a composite primary key of season/account. Draws use the season row lock and secrets.randbelow(100): Telegram gift 5%, Beka card 30%, bot card 55%, coal 10%. Manual prizes start pending; bot cards use queued in the bonus table, separate from player postcards. No sender worker exists yet, and no prize purchases or sends occur.

The isolated local entry point injects a fake checker; production cannot select its answer from a request body. Only winter_local.py registers /api/winter/local/subscription (ok/missing/error). Test account 1 is an admin and account 2 is not. The server preview has no reset or forced-prize control. Profile contains the bonus entry and, for account 1, a manual prize management entry. The old browser-only visual mock still has its own test controls.

## Verification

Install test dependencies from requirements-dev.txt. Run: python -m unittest tests.test_winter tests.test_winter_media tests.test_winter_bonus tests.test_winter_cloudinary tests.test_winter_deploy

Frontend release checks: node --test src/winterDeploy.test.js (from frontend). Build with node node_modules/vite/bin/vite.js build, then rerun tests.test_winter_deploy to check the built entry. Five ASGI integration tests use real Telegram HMAC validation with synthetic credentials; four frontend checks cover production flags, isolation from local previews and same-origin Telegram authentication for JSON and photos. No real external credentials are used.

Six Cloudinary tests verify authenticated upload parameters and stored references, sender-only access and server-side signed downloads, no URL leakage, rejection/cleanup of unexpected public responses, cleanup after a failed database commit, no unsafe fallback when credentials are absent, sanitized errors, and backward-compatible explicit filesystem mode. These tests do not make real external requests.

Five bonus tests verify the ten-tap gate, subscription proof, exact probability boundaries, immutable result after retry/session restart, manual statuses/privacy and Telegram checker parsing/error handling. HTTP checks passed for missing subscription, simulated verification failure without consuming a draw, eight concurrent openings returning one result and non-admin rejection for both manual list and status changes. Real delivery is deferred.

Four additional media tests verify sender access, exclusion from public responses, EXIF removal, replace/remove/retain semantics, cross-card reuse rejection, malformed/oversized files, private storage configuration and cutoff. HTTP checks verify upload/download, anonymous 401, other-account 404, unsupported media rejection and private response headers. Profile wreath/garland is rendered only during WINTER_EVENT and does not modify user images.

Seven isolated SQLite tests cover retry deduplication, personal progress, shared energy decay, persistent unlock, five distinct recipients, editing, public privacy, cutoff, session restart, disabled API, literal recipient search and ranking ties/contribution persistence. Live HTTP checks also passed: two fake accounts, 40 concurrent taps, eight duplicate retries counted once, five cards, editing, privacy and energy decay. An API process restart retained progress and cards. PostgreSQL concurrency and mobile Telegram have not been tested; browser automation was unavailable in this session.
