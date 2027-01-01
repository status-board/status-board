<img src="packages/brand/status-board-logo.svg" alt="Status Board" width="320">

Status Board is a dashboard builder for the screens on your wall. It is being rebuilt from scratch and is not ready to
use yet.

The plan is to build a dashboard in the browser, publish it, and show it in a browser, on Apple TV or on Android TV.
You will be able to use our hosted version or run it yourself with Docker.

## What is here

| Path                                   | What it is                                                        |
| -------------------------------------- | ----------------------------------------------------------------- |
| [`apps/web`](apps/web)                 | The site at [status-board.io](https://status-board.io)            |
| [`apps/player`](apps/player)           | Shows a dashboard in a browser, back to Chromium 85 for older TVs |
| [`apps/tv`](apps/tv)                   | The app for Android TV and Apple TV                               |
| [`packages/widgets`](packages/widgets) | The widgets, written once in React Native for every screen        |
| [`packages/schema`](packages/schema)   | The dashboard format shared by the builder, server and screens    |
| [`packages/brand`](packages/brand)     | Logo files                                                        |

The player and the TV app only show sample data so far.

## Setup

[mise](https://mise.jdx.dev) installs Node, pnpm and lefthook.

```bash
mise trust && mise install
pnpm install
pnpm dev
```

| Command          | What it does                     |
| ---------------- | -------------------------------- |
| `pnpm dev`       | Start everything for development |
| `pnpm build`     | Build everything                 |
| `pnpm lint`      | Check formatting and lint rules  |
| `pnpm format`    | Fix formatting and lint rules    |
| `pnpm typecheck` | Check types                      |
| `pnpm test`      | Run the tests                    |

### Building the Android TV app

You need Java 21 and the Android SDK, with `JAVA_HOME` and `ANDROID_HOME` set.

```bash
cd apps/tv
pnpm prebuild:tv
cd android && ./gradlew :app:assembleRelease
```

The app is then in `app/build/outputs/apk/release`. In an emulator, turn on hardware graphics, or it will look much
slower than a real TV.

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
