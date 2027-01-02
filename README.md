<img src="packages/brand/status-board-logo.svg" alt="Status Board" width="320">

Status Board is a dashboard builder for the screens on your wall. You put numbers, charts and lists on a grid in the
browser, publish, and any screen with a web browser shows it and keeps it up to date.

Use the free hosted beta at [app.status-board.io](https://app.status-board.io), or run it yourself. Still to come are the
apps for Apple TV and Android TV.

## Run it yourself

You need [Docker](https://docs.docker.com/get-docker/). Put two settings in a file called `.env`, then start it:

```bash
git clone https://github.com/status-board/status-board.git && cd status-board
echo "STATUS_BOARD_SECRET=$(openssl rand -base64 32)" >> .env
echo "STATUS_BOARD_URL=http://192.168.1.20:3000" >> .env
docker compose up --detach --build
```

Use the address that people and screens will open for `STATUS_BOARD_URL`, or signing in won't work. Open it, and the first
account you make runs the server. To show a dashboard, open `/screen` on a TV and scan the QR code with your phone, or open
`/pair` and type the code.

| Setting                              | What it does                                                |
| ------------------------------------ | ----------------------------------------------------------- |
| `STATUS_BOARD_URL`                   | The address people and screens use                          |
| `STATUS_BOARD_SECRET`                | Encrypts saved headers and tokens, so keep a copy of it     |
| `STATUS_BOARD_PORT`                  | The port on your server, 3000 unless you change it          |
| `STATUS_BOARD_ALLOW_PRIVATE_NETWORK` | `true` lets datasets read addresses inside your own network |
| `STATUS_BOARD_OPEN_SIGN_UP`          | `true` lets anyone who can open the site make an account    |
| `STATUS_BOARD_VERSION`               | Which release to download, the newest unless you set it     |

To let someone else in, make a link for them under People. If they forget their password, make a link for a new one there
too. If you run the server and forget your own, this prints such a link:

```bash
docker compose exec app node apps/app/reset-password.ts you@example.com
```

To put it on the internet, run it behind a reverse proxy that handles HTTPS and sets `X-Forwarded-For`, which limits how
often one address can try.

### Without the source

This works once 3.0.0 is out, which will be the first [release](https://github.com/status-board/status-board/releases) of
the new version. Until then there is nothing to download, so build it as above.

Releases come as a ready-made image, for both amd64 and arm64. You only need `compose.yaml` and your `.env`, in a folder
called what you like:

```bash
curl --fail --remote-name https://raw.githubusercontent.com/status-board/status-board/main/compose.yaml
echo "STATUS_BOARD_SECRET=$(openssl rand -base64 32)" >> .env
echo "STATUS_BOARD_URL=http://192.168.1.20:3000" >> .env
docker compose up --detach
```

### Back up

```bash
docker compose exec -T db pg_dump -U postgres postgres > backup.sql
```

Everything is in that file. Keep it together with a copy of `.env`, somewhere other than this server. Headers and tokens are
encrypted with `STATUS_BOARD_SECRET`, and without the same secret nobody can read them again.

### Update

Back up first. Then get the new version and start it, which also updates the database:

```bash
git pull && docker compose up --detach --build     # from the source
docker compose pull && docker compose up --detach  # without it
```

If it doesn't start, `docker compose logs app` says why. An older version may not work with a database that a newer one
has updated, so to go back you need both the old version and the backup you made with it:

1. Put back the `.env` you kept with the backup.
2. Choose the old version. From the source, that is `git checkout` with its commit. Run `git checkout main` before you
   update again. Without the source, set `STATUS_BOARD_VERSION` in `.env`, for example to `3.0.0`.
3. Restore the backup with the commands below.

### Restore

This puts a backup on a new server, or back on the one it came from. On a new server, first put back the `.env` you kept
with it.

```bash
docker compose up --detach --wait db &&
docker compose exec -T db dropdb -U postgres --if-exists restored &&
docker compose exec -T db createdb -U postgres --template template0 restored &&
docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 restored < backup.sql &&
docker compose stop app &&
docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 template1 \
  -c "ALTER DATABASE postgres RENAME TO replaced; ALTER DATABASE restored RENAME TO postgres" &&
docker compose up --detach                         # add --build if you run it from the source
```

It stops at the first error. Until the backup has loaded completely, nothing that was there changes, and you can run it
all again.

What was there before is now in a database called `replaced`. Once everything works, remove it. You can't restore again
before that.

```bash
docker compose exec -T db dropdb -U postgres replaced
```

### On Fly.io

This also works once 3.0.0 is out. It uses the same image, and a Postgres database that you bring yourself.

1. Copy [`fly.toml`](fly.toml) and change the name, the address and the region in it.
2. Make a secret with `openssl rand -base64 32` and keep a copy, because Fly.io won't show it again.
3. Create the app, give it the secret and the address of your database, and start it:

```bash
fly apps create my-status-board
fly secrets set STATUS_BOARD_SECRET="..." DATABASE_URL="postgres://..."
fly deploy --ha=false
```

The database address has to be a direct one, not that of a connection pooler. Without `--ha=false` you pay for a second
machine. The machine stays on all the time, because it also fetches the data. To update, back up your database and run
`fly deploy` again.

## What is here

| Path                                   | What it is                                                         |
| -------------------------------------- | ------------------------------------------------------------------ |
| [`apps/web`](apps/web)                 | The site at [status-board.io](https://status-board.io)             |
| [`apps/docs`](apps/docs)               | The documentation, also for running your own server                |
| [`apps/app`](apps/app)                 | Where you build dashboards, and the API                            |
| [`apps/player`](apps/player)           | Shows a dashboard in a browser, back to Chromium 85 for older TVs  |
| [`apps/tv`](apps/tv)                   | The app for Android TV and Apple TV                                |
| [`packages/widgets`](packages/widgets) | The widgets, written once in React Native for every screen         |
| [`packages/screen`](packages/screen)   | How the player and the TV app pair, stay up to date and go offline |
| [`packages/server`](packages/server)   | The database, fetching data and pairing screens                    |
| [`packages/schema`](packages/schema)   | The dashboard format shared by the builder, server and screens     |
| [`packages/brand`](packages/brand)     | Logo files                                                         |

## Setup

[mise](https://mise.jdx.dev) installs Node, pnpm and lefthook. The database runs in Docker, or use any Postgres 18 and put
its address in `.env`.

```bash
mise trust && mise install
pnpm install
cp .env.example .env
docker compose -f compose.dev.yaml up --detach
pnpm dev
```

The app is then at http://localhost:3002, the site at http://localhost:3000 and the docs at http://localhost:3003.

| Command          | What it does                     |
| ---------------- | -------------------------------- |
| `pnpm dev`       | Start everything for development |
| `pnpm build`     | Build everything                 |
| `pnpm lint`      | Check formatting and lint rules  |
| `pnpm format`    | Fix formatting and lint rules    |
| `pnpm typecheck` | Check types                      |
| `pnpm test`      | Run the tests                    |
| `pnpm test:e2e`  | Try the built app in a browser   |

The tests need a Postgres server they can make databases on. They look for it at `127.0.0.1:5432`, or where
`TEST_DATABASE_URL` says. With the development database, that is:

```bash
export TEST_DATABASE_URL=postgres://postgres:status-board@127.0.0.1:54320/postgres
```

`pnpm test:e2e` also needs a browser, which you install once with
`pnpm --filter @status-board/app exec playwright install chromium`.

### The hosted version

The hosted version is the same app, with [Clerk](https://clerk.com) for accounts and teams. It uses Clerk when both of its
keys are set when it starts, see `.env.example`. Don't switch a server that people already use: Clerk doesn't know their
accounts, so they'd lose sight of their dashboards.

Each team has limits there, which are in `packages/server/src/limits.ts`. A server of your own has none.

With the keys of a development application set, `pnpm test:e2e` also tries signing in with Clerk. CI doesn't have any.

It runs on [Vercel](https://vercel.com), from `apps/app/vercel.json`. Two things differ from a server of your own, because
nothing runs there between requests:

- Requests from screens and open pages refresh whatever data is due. While there are none, it waits.
- A production deploy updates the database, as its last step. The version before it keeps running for a moment, so a
  migration has to work with both. Set `DATABASE_URL_UNPOOLED` if `DATABASE_URL` goes through a connection pooler.

[docs/monitoring.md](docs/monitoring.md) says how to watch it, and what to do when something breaks.

### Changing the database

Edit `packages/server/src/prisma/contract.prisma`, then run this in `packages/server`. Your own server applies
new migrations when it starts.

```bash
pnpm db:emit
pnpm db:plan --name what_changed
```

### Building the Android TV app

You need Java 21 and the Android SDK, with `JAVA_HOME` and `ANDROID_HOME` set.

```bash
cd apps/tv
pnpm prebuild:tv
cd android && ./gradlew :app:assembleRelease
```

The app is then in `app/build/outputs/apk/release`. In an emulator, turn on hardware graphics, or it will look much
slower than a real TV. To see sample data without a server, set `EXPO_PUBLIC_STEP=20` when you build. That also holds the
picture still. Otherwise it moves by one pixel a minute, in the browser player too, to protect the screen from burn-in.
Gradle doesn't notice when you change that setting, so add `--rerun-tasks` to the build then.

When it starts for the first time, the app asks for a server and then shows a QR code to scan, and a code to type under Screens. Plain HTTP only
works for addresses in your own network: `10.x.x.x`, `172.16.x.x` to `172.31.x.x`, `192.168.x.x`, `169.254.x.x`, names
that end in `.local`, and IPv6 addresses that start with `fc`, `fd` or `fe80`. Anything else needs HTTPS. To pair again or
change the server later, hold the middle button of the remote for 3 seconds.

### Building the Apple TV app

You need a Mac with an Apple chip, CocoaPods, and Xcode with its tvOS simulator.

```bash
cd apps/tv
pnpm prebuild:apple-tv
pnpm build:apple-tv
node apple-tv.ts
```

The last command starts the app in a simulator and saves a picture of it as `apple-tv.png`. The app is unsigned, so it
only runs in the simulator.

Without a Mac, run the Apple TV workflow on GitHub and download the picture from it. It also runs by itself on pull
requests that change the TV app or the widgets. To compare the picture with the browser, set `EXPO_PUBLIC_STEP=20` before
building, as the workflow does, and open `/screen/?step=20` in a window of 1920 x 1080.

How to release it in the app stores is in [docs/tv-stores.md](docs/tv-stores.md).

### Keeping React on one version

React Native only works with the exact React version it was built for, so the player, the TV app and the widgets stay on
that version together. The site can move ahead of them.

## The old version

The Node.js dashboard framework published on npm as `status-board` is on the
[`legacy`](https://github.com/status-board/status-board/tree/legacy) branch. It began as a fork of Atlassian's
Atlasboard and is no longer maintained.

## AI usage

See [AI_USAGE.md](AI_USAGE.md).

## License

[MIT](LICENSE)
