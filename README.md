<img src="packages/brand/status-board-logo.svg" alt="Status Board" width="320">

Status Board is a dashboard builder for the screens on your wall. It is being rebuilt from scratch and is not ready to
use yet.

The plan is to build a dashboard in the browser, publish it, and show it in a browser, on Apple TV or on Android TV.
You will be able to use our hosted version or run it yourself with Docker.

## What is here

| Path                                 | What it is                                                     |
| ------------------------------------ | -------------------------------------------------------------- |
| [`apps/web`](apps/web)               | The site at [status-board.io](https://status-board.io)         |
| [`packages/schema`](packages/schema) | The dashboard format shared by the builder, server and screens |
| [`packages/brand`](packages/brand)   | Logo files                                                     |

## Setup

[mise](https://mise.jdx.dev) installs Node, pnpm and lefthook.

```bash
mise trust && mise install
pnpm install
pnpm dev
```

| Command          | What it does                    |
| ---------------- | ------------------------------- |
| `pnpm dev`       | Start the site on port 3000     |
| `pnpm build`     | Build everything                |
| `pnpm lint`      | Check formatting and lint rules |
| `pnpm format`    | Fix formatting and lint rules   |
| `pnpm typecheck` | Check types                     |
| `pnpm test`      | Run the tests                   |

## The old version

The Node.js dashboard framework published on npm as `status-board` is on the
[`legacy`](https://github.com/status-board/status-board/tree/legacy) branch. It began as a fork of Atlassian's
Atlasboard and is no longer maintained.

## AI usage

AI tools help write and review the code here. [AI_USAGE.md](AI_USAGE.md) explains how.

## License

[MIT](LICENSE)
