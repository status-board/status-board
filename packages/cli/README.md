# status-board

Sets up [Status Board](https://status-board.io) on your own server. Status Board is a dashboard builder for the screens on
your wall: you make a dashboard in the browser, and any screen with a web browser shows it.

You need [Docker](https://docs.docker.com/get-docker/) and Node 22 or later. Then run:

```bash
npx status-board
```

It asks for a folder and for the address people and screens will open. It makes a secret, writes `compose.yaml` and `.env`
in that folder, starts Status Board and waits until it works.

Keep a copy of `.env` somewhere safe. It holds the secret that encrypts your saved tokens, and without it nobody can read
them again.

| Option            | What it does                                                                    |
| ----------------- | ------------------------------------------------------------------------------- |
| `--dir <folder>`  | Where to put the two files, `status-board` unless you change it                 |
| `--url <address>` | The address people and screens will open, such as `http://192.168.1.20:3000`    |
| `--port <number>` | The port on your server. Follows the address, or is 3000 for an `https` address |
| `--no-start`      | Only write the files                                                            |

With `--url` it also works without a terminal: `npx --yes status-board --url http://192.168.1.20:3000`.

It never changes files that are already there, so you can safely run it again. It collects no data about you or your
server.

Each version of this package installs the same version of Status Board. To update, back up or change settings later, see
[Run it yourself](https://github.com/status-board/status-board#run-it-yourself).

## Versions before 3

Until version 3, this package was a framework for building dashboards in Node.js. It is no longer maintained, and its code
is on the [`legacy`](https://github.com/status-board/status-board/tree/legacy) branch.
