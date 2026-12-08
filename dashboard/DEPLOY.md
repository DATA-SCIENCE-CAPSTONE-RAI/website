# Hosted read-only demo (Vercel)

The dashboard can run on its own as a results viewer: no evaluation backend, no API keys, no cost
per visit. It ships with a copy of the backend's results database and of its option lists (models,
judges, classes, sizes), so visitors can read the scores and explore every option on the Evaluation
page, but cannot check, estimate or start a run.

| Setting | Effect |
|---|---|
| `READ_ONLY=1` | The Evaluation page shows every option from the saved lists; checking and running are turned off. The `/api/backend` proxy answers only those lists and refuses everything else; it never contacts a backend. |
| `SITE_PASSWORD` | Optional. Every page asks for this password. Unset = no password. |
| `SITE_USERNAME` | Optional. The user name must match too. Unset = any user name. |

**The hosted demo is open (since 2026-12-08): no password.** Anyone with the link can read every
page and download the raw data (failed replies only). That includes the Safety examples: the
WildGuardTest prompts, which are harmful requests, and the model's replies to them, some of which
give real harmful help. The team chose this for the presentation. Every page and download asks
search engines and other crawlers not to index it (robots meta tag, `X-Robots-Tag` header,
`robots.txt`); that is a request, not access control. To close the site again, add
`SITE_PASSWORD` (and `SITE_USERNAME`) and redeploy.

**Never commit the database or the snapshot** (`data/results.sqlite`, `data/backend-snapshot.json`;
both gitignored). The database holds prompts from gated datasets (WildGuardTest) and model
replies, and this repo is public. For the same reason, do not connect
this repo to Vercel through Git: deploy from your machine with `--prebuilt`, which uploads only the
build output.

## Deploy

Needs Node 22.13 or later (`node --version`) and a Vercel account.

```sh
cd dashboard
npm install
cp ../../backend/runs/results.sqlite data/results.sqlite   # the results to show
npm run snapshot          # the Evaluation page's option lists; needs `uv run raieval serve` running

npx vercel login
npx vercel link                       # first time: create the project
npx vercel env add READ_ONLY production        # value: 1
# optional, to ask for a login:
# npx vercel env add SITE_USERNAME production  # value: the user name you give out
# npx vercel env add SITE_PASSWORD production  # value: the password you give out

npx vercel pull --yes --environment=production
npx vercel build --prod
npx vercel deploy --prebuilt --prod
```

To show new results, or after changing the password: copy the database again (and `npm run snapshot`
if models, judges or classes changed), then repeat the last three commands.

## Check it locally first

```sh
npm run build
READ_ONLY=1 SITE_USERNAME=demo SITE_PASSWORD=test npm start   # http://localhost:3000, log in as demo / test
```
