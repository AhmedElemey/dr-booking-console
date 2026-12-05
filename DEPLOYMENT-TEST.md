# Connected test hosting

The Dockerfile builds Angular and the .NET8 API into one service, reducing dynamic services and keeping the browser/API same-origin. Use only the Free compute choice and a separate Neon Postgres16 database. Never choose a paid default or add a card.

Set private environment values in the host, never the repo:
- `ConnectionStrings__Default`: TLS-enabled Npgsql string for a new isolated test database
- `Jwt__Key`: generated separate signing secret, at least32 characters
- `SuperAdmin__Email`: owner-approved test administrator email
- `SuperAdmin__Password`: private generated password, never README development credentials
- `ASPNETCORE_ENVIRONMENT=Production`
- `Provisioning__Mode=DryRun`
- `Console__PublicUrl`: actual HTTPS console URL
- `Cors__Origins`: exact console HTTPS origin

Leave GitHub__Token absent. Do not run real provisioning. Never invite users or upload real clinic/patient data. New first admin is seeded at startup only if none exists. Database migrations run at startup by default. The API should remain authenticated; `/health` and the UI login page are anonymous, unknown `/api/*` remains404.

Required validation after deploy: inspect final $0/month, health200, UI/login/deep links load, missing/incorrect admin credentials fail, real login works with secure credentials, unknown API404, protected API401, and dry-run provisioning does not create repositories. Docker build is not locally verified because Docker is unavailable; .NET and Angular build/test checks are separate.


## Forwarding and startup guards (review update)

`ReverseProxy__KnownProxies__0` accepts a verified proxy IP; `ReverseProxy__KnownNetworks__0` accepts a verified CIDR. No trust is enabled by default. Do not copy a broad private range from an example. Confirm Render's actual ingress topology and the narrowest supported trusted range before enabling forwarding. Render outbound ranges are not ingress proxy ranges. Keep `ReverseProxy__ForwardLimit=1` unless the verified topology needs more hops (maximum 5). Global CIDRs are refused. `ASPNETCORE_FORWARDEDHEADERS_ENABLED` must remain unset.

After deployment, temporarily inspect the resolved client IP with synthetic requests from two clients and a forged leftmost forwarded entry, then remove diagnostic logging. Do not log OTPs, tokens or patient data. Production/deployment remains blocked until this check proves distinct legitimate clients and rejects spoofed addresses. No broad CIDR is preconfigured by this change.

Outside Development, JWT keys containing the public development markers are refused. Use a private generated signing key, not a value copied from development settings.

Outside Development, the published default seeded administrator password and configured passwords shorter than 12 characters are refused at startup, even if migration is disabled. An omitted seed password remains allowed for an existing administrator database. Docker is not installed in the current validation environment; a real image build and container startup test remain required before deployment. Set the host PORT to 8080 to match Kestrel.

### Forwarding on Render

The required forwarding settings (trusted proxies, Cloudflare ranges, ForwardLimit=3) now live in [DEPLOYMENT.md](DEPLOYMENT.md). Apply them to every Render service, test included.

## What the container serves now

The image is web files and nothing else. It no longer builds or runs the old `Console.Api`, and it no longer proxies
anything: the site calls the backend's console API directly, from its own origin (`deploy/default.conf`).

Two environment values decide where that call goes and must be set on the Render service, never in the repo:

```
BACKEND_URL=https://moonlight-backend-test.onrender.com   # where the browser sends API calls
PORT=8080                                                 # the port the container listens on
```

`BACKEND_URL` is read at container start and written into `/config.js`, which the page loads before the app; the
Content-Security-Policy written at the same time allows that one origin and nothing else. One image therefore serves
any environment, and a restart with a new value is enough.

Because the browser calls the backend across origins, the backend has to allow this site's origin and no other.
On moonlight-backend-test this site is https://drbooking-console-test.onrender.com, and 0, 1 and 2 of the allowed
origins are already in use, so it goes in the next free slot:

```
Cors__AllowedOrigins__3=https://drbooking-console-test.onrender.com
```

Do not put a wildcard there: the console API sends credentials and the backend refuses `*` with credentials anyway.

Calling the backend directly is deliberate. A proxy in this container would reach the backend from a Render IP, so
every visitor would look like one client, and the backend's per-IP limit on the sign-in endpoints would become a single
shared counter: anyone loading the sign-in page could lock the administrator out for an hour.

The old API's database is untouched and stays as a backup. Removing the `api/` project is a later change.
