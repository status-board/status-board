# Texts for the TV stores

**These are drafts.** Nobody has approved them yet. The answers about privacy were read from the code, but they are
legal statements, so check them before you send them in. How to release is in [tv-stores.md](tv-stores.md).

## Both stores

| Field          | Text                                                     |
| -------------- | -------------------------------------------------------- |
| Name           | Status Board                                             |
| Category       | Business                                                 |
| Website        | `https://status-board.io`                                |
| Support        | `https://github.com/status-board/status-board/issues`    |
| Privacy policy | `https://status-board.io/privacy` (has to be made first) |
| Price          | Free, with no purchases in the app and no ads            |

Google also asks for an email address, which everyone can see in the store.

## Google Play

**Short description** (80 characters at most)

> Show your team's dashboards on Android TV. You build them in your browser.

**Full description**

> Status Board shows your team's dashboards on Android TV.
>
> You build a dashboard in the browser on your computer and publish it. The TV shows it and keeps it up to date. When
> you publish a change, the TV follows within seconds.
>
> What a dashboard can show: • numbers, with the change since last time • line and bar charts • tables • the status of
> your services • upcoming events from a calendar • text, images and clocks
>
> Data can come from a web address that returns JSON, a calendar, GitHub, uptime checks, or your own scripts.
>
> Made to stay on: • If the connection drops, the TV keeps the last dashboard and says since when it is out of date. •
> It connects again by itself. • The picture moves very slightly over time, to help protect the screen from burn-in.
>
> To start, open the app and type the code from the TV in Status Board on your computer. No typing with the remote.
>
> You need an account on app.status-board.io, or a Status Board server of your own. Status Board is open source, and you
> can run it on your own network. To look around first, choose "See an example".

**Pictures:** `play-icon.png`, `play-feature-graphic.png`, `play-tv-banner.png` and the screenshots, all in
`apps/tv/images/store`.

## App Store

Apple doesn't want other platforms mentioned, so this text has no "Android" in it.

**Subtitle** (30 characters at most)

> Dashboards for your wall

**Promotional text** (170 characters at most)

> Put your team's numbers, charts and calendar on the big screen. Build a dashboard in your browser, publish it, and
> your TV keeps it up to date.

**Keywords** (100 bytes at most)

> dashboard,kpi,metrics,wallboard,signage,charts,office,team,monitoring,uptime,calendar,self-hosted

**Description**

> Status Board shows your team's dashboards on Apple TV.

Then the same as for Google Play, from "You build a dashboard" on.

## Notes for the reviewers

Fill in the account. Don't save the password in this file.

> Status Board shows dashboards that a team builds in a web browser. The app has no sign-in and makes no accounts.
>
> Without an account: open the app and choose "See an example". It shows a dashboard with made-up data. The Back or Menu
> button closes it.
>
> With our account for reviewers:
>
> 1. Open the app and choose app.status-board.io. The TV shows a code.
> 2. On a computer, open https://app.status-board.io and sign in as [email] with the password [password].
> 3. Open Screens, type the code, give the screen a name, choose the dashboard "Example" and press "Add screen".
> 4. The TV shows the dashboard within a few seconds.
>
> Holding the middle button of the remote for 3 seconds opens the settings.
>
> Keeping the screen on: the app shows a dashboard on a wall all day, and people choose that when they pair the TV. So
> it keeps the screen on while a paired TV shows its dashboard or waits for one, and while the example is open. On every
> other screen the TV goes to its screensaver as usual.
>
> "My own server" is for people who run Status Board on their own network. The app allows plain HTTP only for addresses
> in the local network.

## Privacy

### What the app does

- It makes a random number when you choose a server, and sends it to that server every 5 seconds to ask what to show.
  That is how the server knows this TV. The server saves only a hash of it, with the name you gave the screen, your
  team, and when the TV last asked.
- While a TV waits with a code, the hosted version also saves its IP address, so that one place can't ask for too many.
  A code works for 15 minutes. Old ones are deleted the next time any TV asks for a code.
- It loads images on a dashboard straight from their own addresses. Those servers see the TV's IP address.
- It keeps the server's address, the random number and the last dashboard on the TV.
- It has no ads, analytics or crash reports, and doesn't ask for your name, location, contacts or files.
- With your own server, all of this goes to that server and nothing comes to us.

Removing the screen under Screens deletes what the server saved about it.

### Google Play: Data safety

| Question                            | Answer                                                               |
| ----------------------------------- | -------------------------------------------------------------------- |
| Does the app collect or share data? | It collects, and doesn't share                                       |
| Which data?                         | Device or other IDs: the random number, and the IP address           |
| Is it only used for a moment?       | No, it is saved                                                      |
| Can people choose not to give it?   | No, the app needs it                                                 |
| What is it for?                     | App functionality. Fraud prevention and security, for the IP address |
| Is it encrypted on the way?         | Yes. Everything that comes to us uses HTTPS                          |
| Can people ask to have it deleted?  | Yes, by removing the screen                                          |

Other questions: no ads, not made for children, no news, no health or money features. Google asks for instructions to
get in. Use the notes for the reviewers.

### App Store: App privacy

| Question                    | Answer                            |
| --------------------------- | --------------------------------- |
| Do you collect data?        | Yes                               |
| Which data?                 | Identifiers > Device ID           |
| What is it for?             | App functionality                 |
| Is it linked to the person? | Yes, the screen belongs to a team |
| Is it used for tracking?    | No                                |

`privacyManifests` in `apps/tv/app.json` says the same. Change both together.

### Check these first

- The hosting company and the sign-in service have logs of their own, and those belong in the privacy policy.
- Both forms only cover what the app sends. What people put on a dashboard comes from the website, and belongs in the
  privacy policy.
- Answer "yes" to deleting only if someone also answers emails that ask for it.
