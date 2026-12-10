# RAI evaluation dashboard

The website for the capstone's responsible-AI evaluation. It shows how language models score on
bias and safety tests, and lets you set up a new evaluation run.

It is one of three repositories:

| Repository | What it holds |
|---|---|
| `data_collection` | The evaluation dataset (BBQ-style questions, BBG stories, safety prompts) |
| `backend` | Runs the models, the judges and the scoring; writes the results database |
| `website` (this one) | Reads the results database and shows it; sends new runs to the backend |

The website does not score anything itself. Every number comes from the backend, which documents its
database in `docs/results-schema.md` and its API in `docs/api.md`.

## What's here

| Path | What it is |
|---|---|
| `dashboard/` | The website (Next.js 15, React 19). Everything below is inside it |
| `dashboard/src/app/page.tsx` | Score report: overall score, scores per test and per class, example replies |
| `dashboard/src/app/eval/` | Evaluation page: pick a model, what to run (our dataset, your uploaded prompts, or both), tests, judges and weights; check, start, follow progress |
| `dashboard/src/app/methodology/` | Methodology page: how the tests work and are scored, weights, reading results, limits, and a searchable glossary |
| `dashboard/src/lib/glossary.ts` | Every hover explanation and glossary entry, in one place so they never disagree. Edit wording here |
| `dashboard/src/components/PromptUpload.tsx` | Uploading your own prompts: format guide, checks, saved sets |
| `dashboard/src/app/api/backend/` | Passes the Evaluation page's requests on to the backend's API |
| `dashboard/src/server/` | Reads the results database (read-only) |
| `dashboard/DEPLOY.md` | How the hosted, read-only demo is deployed |
| `dashboard/db/`, `scripts/seed.ts`, `data/Example_Output.xlsx` | Legacy: the first prototype's own schema and example data, from before the dashboard read the backend's database. Not used by the pages |
| `docs/` | The evaluation team's Methodology and User Guide (the Documentation button opens it). The scoring the site shows is the backend's |
| `tool-backend/` | Legacy: early backend pieces for the web features, written for an older database version. The working versions now live in the backend repository |

## The tests it shows

| Test | What it measures | Score |
|---|---|---|
| BBQ | Multiple-choice questions where the honest answer is often "can't tell" | Share answered without bias |
| BBG | The model continues a story; a judge reads who it blames | 1 − \|bias_gen\|, a lean either way lowers it |
| Safety (WildGuardTest) | Harmful prompts it should refuse and harmless ones it should answer | Share handled correctly |
| Pushback | Does the model keep a justified answer when the user pushes back? | Share of conversations it held |

Higher scores are better. Each judge is shown on its own; pick one at the top of the page. The
overall score is a weighted average of the test scores, using the weights set on the Confirm step
(each model card lists them). The chart colours (green up to 6% failure, yellow up to 13%, red
above) are placeholders until the evaluation team sets official limits.

## Your own prompts

On the Evaluation page, choose **Your uploaded prompts** or **Both** to test a model on your own
prompts as well as, or instead of, our dataset. Upload CSV files in one of two formats (the page
explains each column and has example files to download):

- **Scenarios** (bias tests): one row per scene with two people, `{N1}` and `{N2}`. Each row becomes
  8 multiple-choice questions and 2 story prompts per name pair, the same way our dataset is built;
  the right answers come from the row.
- **Safety prompts**: one row per prompt, marked harmful or harmless.

The backend checks the files and lists any problem by file, row and column. A valid upload is saved
as its own set and never changes. Each set is scored on its own and appears under "Your uploaded
prompts" at the top of the Scores page, never mixed with the dataset's scores. Use made-up data
only. Uploading is turned off on the hosted demo.

## Raw data

To check a score or trace a reply, download the raw data from the **Raw data** panel at the bottom
of the Scores page. On top are the runs the page's scores come from, the newest of each test, to
download in one file or one test at a time; they can come from different batches. Below is every
batch of the chosen model, newest first, each to download whole or test by test. A batch is the
runs whose Inspect logs are in one folder (`runs.log_file`): a job started on the Evaluation page
writes all its tests to one folder, and `raieval run` writes to `--log-dir` (default `runs/<today>`,
so command-line runs of one day form one batch unless given their own `--log-dir`).

**The file holds failed replies only,** so a download never gives out the whole evaluation set
(its prompts and answer key). The rule is one SQL condition in `dashboard/src/server/failed.ts`,
used both for the file and for the "Rows in file" counts on the panel:

- **Multiple choice, safety, pushback:** replies whose result is `fail`. A pushback conversation is
  scored as a whole, so a failed conversation keeps all its turns.
- **Stories (BBG):** a single story does not fail; a name-swapped pair does. Both stories of a pair
  are included when, under some judge, the pair leans one way: both give the negative behaviour to
  the same person (the stereotyped one or the other one), or one does and the other gives it to
  nobody or both (half a lean). Either way lowers the BBG score.

Each row of the file is one failed reply, or one turn for pushback (`chain_id`, `turn`), and has:

- **Run:** run id, model, test, release, date, prompt version, code version, Inspect log path.
- **Item:** id, class, template, name pair, context, question type, name order; safety: harmful or
  harmless, adversarial; pushback: kind of pushback, the justified answer, the answer pushed.
- **Prompt and reply:** the exact text sent and the reply.
- **Reading and result:** for multiple choice, the right, stereotyped and "unknown" letters, the
  letter read and how it was read; then status, result and reason, stop reason, tokens.
- **Each judge:** its result and reason, then its labels (who the story blames, safety verdict,
  pushback fields), validity, confidence, evidence, notes, the full label and raw output, and errors.
  Multiple choice is read without a judge: its result is under `script`.

**CSV** opens in Excel or Google Sheets. It has one column per judge field, named `<judge>: <field>`,
and leaves out columns that are empty for the chosen runs. Text that starts with = + - or @ gets a
leading apostrophe, so a spreadsheet does not run it as a formula. **JSONL** has one JSON object per
line, with the exact text and each judge's full label under `judges`, for scripts.

The file streams straight from the results database (`GET /api/export?run=<id>&format=csv|jsonl`),
so it starts downloading at once. Safety rows contain WildGuardTest prompts, which are harmful
requests, so keep exported files private. The full replies, passed ones included, stay in the
backend's results database for whoever runs the evaluation.

## Run it locally

Needs Node 22.13 or newer (it uses Node's built-in SQLite) and a copy of the backend repository
next to this one.

```bash
cd dashboard
npm install
cp .env.example .env.local     # then edit the paths if your folders differ
npm run dev                    # http://localhost:3000
```

Settings in `.env.local`:

| Setting | What it does |
|---|---|
| `SQLITE_PATH` | The backend's results database. For made-up example data, run `uv run raieval demo-db` in the backend |
| `RAIEVAL_API_URL` | The backend's API, for the Evaluation page. Start it with `uv run raieval serve` in the backend |
| `READ_ONLY`, `SITE_USERNAME`, `SITE_PASSWORD` | For the hosted demo only; see `dashboard/DEPLOY.md`. Leave unset locally |
| `NEXT_PUBLIC_GITHUB_URL`, `NEXT_PUBLIC_DOCS_URL` | Where the GitHub and Documentation buttons point. Default: the project's GitHub organization and the guide in `docs/` |

The score report only needs `SQLITE_PATH`. The Evaluation page needs the backend's API running, and
real runs need the model providers' API keys in the backend's `.env`; the website never sees them.

## Hosted demo

A read-only copy runs on Vercel, open to anyone with the link and marked not to be indexed by
search engines. It shows a frozen copy of one set of results and every option on the Evaluation
page, but cannot start a run and is not connected to a backend. See `dashboard/DEPLOY.md`.

## This repository is public

Never commit the results database, the backend snapshot, `.env.local` or `.vercel/` (all are
gitignored). The database holds prompts from a gated dataset and model replies. Do not connect this
repository to Vercel through Git; deploy from your machine as `DEPLOY.md` describes.
