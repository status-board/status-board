# Watching the hosted version

How to notice that app.status-board.io has a problem before a team tells us, and where to look first. It runs on Vercel, as
the project `status-board-app`.

## What tells us something is wrong

| Signal                      | What it means when it fails                                   | Who notices      |
| --------------------------- | ------------------------------------------------------------- | ---------------- |
| `/api/health`               | The app is down or can't reach its database                   | An uptime check  |
| `/api/health/data`          | Screens are on, but don't get new data, and that is our fault | An uptime check  |
| Answers with a status ≥ 500 | Something in the app breaks                                   | A Vercel monitor |
| Slow answers to screens     | The app or the database can't keep up                         | A Vercel monitor |
| Lines in the logs           | What failed, where and in which release                       | You, by looking  |

`/api/health/data` answers 200 or 503, and `{"ok":true}` or `{"ok":false}`. It is public, so it says no more than that. It
fails when a screen is on and one of these is true:

- Data has been due for 10 minutes, and nothing was refreshed in that time.
- Data has been due for 10 minutes, and the server was at work but never got to it.
- At least a quarter of the data of the teams with a screen on failed because of us.

It doesn't fail because someone's source is down, or because data waited while nobody was looking. Don't restart a server
because of it. `/api/health` is for that.

## Set up the alerts

This is done once, by hand.

### Uptime checks

Vercel has no uptime checks, so use any service that can ask for an address every minute and send you a message.

| Address                                       | Ask every | Alert after         |
| --------------------------------------------- | --------- | ------------------- |
| `https://app.status-board.io/api/health`      | 1 minute  | 2 failures in a row |
| `https://app.status-board.io/api/health/data` | 1 minute  | 3 failures in a row |

Any answer other than 200 is a failure. The second one needs 3, because it can fail for a moment when the first screen of
the day comes on.

### Vercel monitors

These need [Observability Plus](https://vercel.com/docs/observability/observability-plus). See if it is on under the
team's **Settings > Billing > Observability Plus**. It costs $1.20 for a million events. A screen asks for data every 5
seconds and each time is 2 events, so a screen that is always on costs about $1.25 a month. Leave out other projects with
**Manage projects**. Without it, rely on the uptime checks and look at the logs each day.

For each monitor, open the team's **Settings > Alerts**, click **Add Monitor**, choose **Custom** and then the project
`status-board-app`. Under **Configure notifications**, turn on **Subscribe Team Owners** or add a Slack channel.

| Field      | Server errors                                                                   | Slow screens                                     |
| ---------- | ------------------------------------------------------------------------------- | ------------------------------------------------ |
| Value      | Metric                                                                          | Metric                                           |
| Measure    | `vercel.function_invocation.count`, count                                       | `vercel.function_invocation.ttfb_ms`, p95        |
| Filters    | `environment:production AND httpStatus >= 500 AND NOT route:"/api/health/data"` | `environment:production AND route:"/api/screen"` |
| Group by   | Nothing                                                                         | Nothing                                          |
| Alert when | Is above 5                                                                      | Is above 2000                                    |
| Window     | 5 min                                                                           | 15 min                                           |

Time to first byte is the right one for speed. The duration also counts refreshing data, which happens after the answer.

Also add a **Usage anomaly** monitor for this project, which warns about unexpected costs. Skip **Error anomaly** for now:
it compares with earlier traffic, and there is too little of that.

## When an alert goes off

Start with what changed. If it began right after a deploy, go back to the one before with **Instant Rollback** in Vercel,
then look for the cause. The database stays as it is, which the older version can work with.

- **`/api/health`**: the database provider's status page and its number of connections, then
  [Vercel's status](https://www.vercel-status.com), then the logs for `request_failed`.
- **`/api/health/data`**: if `/api/health` fails too, start there. Otherwise look at the newest `screens` and `refreshes`
  lines. If `broken` is high, look for `refresh_failed`. If there are no `refreshes`, refreshing stopped. If `late` is
  high, the server can't keep up.
- **Server errors**: the logs for `request_failed`. `route` and `error.stack` say where, and `release` since when.
- **Slow screens**: how busy the database is and its slowest queries, then the route in **Observability > Vercel
  Functions**.

After a mistake of ours is fixed, data that failed is tried again within an hour, so `/api/health/data` can take that long
to recover.

Many teams with `failing` data at the same moment can also be us, when our server can't reach the internet. No alert goes
off for that, because a source that is down looks the same.

## The logs

Open **Logs** in the project and search for the name of an event, or use the Vercel CLI:

```bash
vercel logs runtime --project status-board-app --environment production --since 24h --query 'request_failed'
```

| Event              | When                                   | What is in it                                                                            |
| ------------------ | -------------------------------------- | ---------------------------------------------------------------------------------------- |
| `request_failed`   | A request ended in an error            | `route`, `method`, the id of the `screen`, `dataset` or `dashboard`, `release`, `error`  |
| `refresh_failed`   | Refreshing data failed because of us   | `dataset`, `release`, `error`                                                            |
| `connection_lost`  | The database closed an idle connection | `release`, `error`. One now and then is normal                                           |
| `unexpected_error` | A library reported an error by itself  | `release`, `error`                                                                       |
| `refreshes`        | Data was refreshed                     | How many `worked`, `failed`, were `broken` and were `late`, and how long it took in `ms` |
| `screens`          | `/api/health/data` was asked           | How many `screens` are on, and how much of their data is `failing` or `broken`           |

- `failed` and `failing` are about a source that doesn't work, such as someone's API that is down. The team sees that with
  their data, and it's theirs to fix. `broken` is a mistake of ours.
- `late` data was due for more than a minute while people were looking.
- An error page shows a `digest`. When someone sends it to you, search for that number.
- Errors are logged without their message, because that can quote addresses, tokens or data. Keep it that way: log ids and
  numbers, and nothing that people typed in or sent to us. `packages/server/src/report.ts` does this.

Vercel keeps logs for a day, or 30 days with Observability Plus.

## Is the beta working?

| Question                   | Where to look                                                                 |
| -------------------------- | ----------------------------------------------------------------------------- |
| How many screens are on?   | `screens` in the newest `screens` line                                        |
| Do refreshes work?         | `worked`, `failed`, `broken` and `late` in the `refreshes` lines              |
| How long do requests take? | **Observability > Vercel Functions**, by route. This needs Observability Plus |

This adds up the refreshes of the last day:

```bash
vercel logs runtime --project status-board-app --environment production --since 24h --limit 10000 \
  --query refreshes --json |
  jq -s '[.[] | select(.type == "log") | .data.message | fromjson? | select(.event == "refreshes")]
    | {worked: map(.worked) | add, failed: map(.failed) | add, broken: map(.broken) | add, late: map(.late) | add}'
```

## Your own server

It sends nothing anywhere. Errors are written as text, which `docker compose logs app` shows, and the lines with numbers
aren't written at all. An uptime check can use the same two addresses.
