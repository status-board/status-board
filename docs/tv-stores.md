# Releasing the TV apps

How to get the app in `apps/tv` into Google Play for Android TV and the App Store for Apple TV. The texts for both
stores are in [tv-store-texts.md](tv-store-texts.md). The rules here were looked up on 1 January 2027, and both stores
change them often.

## Before the first release

These things only you can do, and some take days:

1. **Put a privacy policy at `https://status-board.io/privacy`.** Both stores ask for it, and the app shows that
   address. Don't send the app in before the page is there.
2. **Join the [Apple Developer Program](https://developer.apple.com/programs/)** ($99 a year). Joining as a company
   needs a D-U-N-S number.
3. **Open a [Google Play Console](https://play.google.com/console) account** ($25 once). A new personal account first
   has to run a test with at least 12 people for 14 days in a row. That rule is for personal accounts.
4. **Make an [Expo](https://expo.dev) account.** Its build service has the Macs that Apple TV apps need.
5. **Try the app on real TVs**, for a few days. The emulator doesn't show how a cheap TV copes.

Then connect the project to Expo. This writes the project's id into `app.json`, which you commit:

```bash
cd apps/tv
pnpm dlx eas-cli@28.5.0 login
pnpm dlx eas-cli@28.5.0 init
```

In App Store Connect, register the bundle ID `io.statusboard.tv`, then make a new app with it and choose tvOS. In the
Play Console, make an app and add Android TV under Setup > Advanced settings > Form factors. Don't choose a separate
track for TV there: Expo's tool can only send to the ordinary tracks. Neither store holds a name for you until the app
exists there, so do this early.

## Keys

`eas build` offers to make the keys the first time. Say yes, and Expo keeps them.

| Key                                           | Who has it     | If you lose it                                  |
| --------------------------------------------- | -------------- | ----------------------------------------------- |
| Android app signing key                       | Google         | You can't, Google keeps it                      |
| Android upload key                            | Expo           | Google replaces it after you ask for a new one  |
| Apple distribution certificate and profile    | Expo and Apple | Make new ones with `eas credentials`            |
| Google service account, App Store Connect key | Expo           | Make new ones. They are only for sending builds |

Keep a copy of the Android upload key in a password manager. `pnpm dlx eas-cli@28.5.0 credentials` downloads it. Never
commit any of these. `.gitignore` leaves out the files that Expo makes.

## Every release

1. Raise the numbers in `apps/tv/app.json` and commit that:

   | Number                                   | When                                                                    |
   | ---------------------------------------- | ----------------------------------------------------------------------- |
   | `version`                                | For each release that people see. 3.0.1 for fixes, 3.1.0 for new things |
   | `android.versionCode`, `ios.buildNumber` | By 1 for every build you send in, also when `version` stays the same    |

   The stores refuse a build with a number they already have. Nothing raises these for you.

2. Build something to try, and install the `.apk` on an Android TV:

   ```bash
   pnpm dlx eas-cli@28.5.0 build --profile test --platform android
   ```

   The same with `--platform ios` makes an app for the Apple TV simulator on a Mac. A real Apple TV gets the app from
   TestFlight, after step 4.

3. Build for the stores:

   ```bash
   pnpm dlx eas-cli@28.5.0 build --profile store --platform all
   ```

4. Send the builds in:

   ```bash
   pnpm dlx eas-cli@28.5.0 submit --profile store --platform android
   pnpm dlx eas-cli@28.5.0 submit --profile store --platform ios
   ```

   Google gets a draft in the internal test track, and Apple a build in TestFlight. Nobody else sees them yet. Expo
   doesn't say whether it can send in Apple TV apps. If that fails, download the `.ipa` from Expo and send it with
   Apple's Transporter app on a Mac.

5. Try both on a real TV: pair with the hosted version and with your own server on the local network, unplug the network
   and plug it back in, and leave it on overnight.
6. In the Play Console, promote the draft to production. In App Store Connect, add the build to the version and send it
   to review.

There are no updates outside the stores, so a changed line of JavaScript needs a new build too. TVs update late or
never. The server has to keep working with every version that is in the stores. An app that gets something it can't draw
asks for an update.

## Giving reviewers a way in

Reviewers have no Status Board of their own. Give them both of these, with the text from
[tv-store-texts.md](tv-store-texts.md#notes-for-the-reviewers):

- **See an example**, on the first screen of the app. It shows a dashboard with made-up data and needs no account.
- **An account for reviewers** on the hosted version, so that they can try pairing. Make a user and a team for them
  only, start a dashboard with the example, and publish it. Use a password and no second factor.

Then sign in to that account in a private window, on another network. If a code gets sent by email, a reviewer can't get
in, and you have to turn that off for this account in Clerk. Check the account again before every review, and change its
password after.

## What review could object to

- **Google: keeping the screen on.** Google's
  [TV rules](https://developer.android.com/docs/quality-guidelines/tv-app-quality) (TV-BY) say that an app must let the
  TV go to its screensaver unless someone started a video or an animation. A dashboard is neither, and is no use when it
  goes dark. So the app only keeps the screen on for a TV that someone paired, and for the example. Every other screen
  lets the TV sleep. The notes for the reviewers explain this. If Google refuses it anyway, the choice is to let the
  dashboard go to sleep or to offer the `.apk` outside Google Play.
- **Google: plain HTTP.** The app allows it, because Android can't limit it to a local network. The app's own code does.
- **Apple: a server on the local network.** Reviewers don't have one. The account for reviewers covers the same screens.

What the app already does for the rules:

| Rule                                                  | Where                                                           |
| ----------------------------------------------------- | --------------------------------------------------------------- |
| Google: target Android 14 (API 34) or newer           | API 36, from React Native                                       |
| Google: 32-bit and 64-bit, and 16 KB memory pages     | All four kinds are in the build                                 |
| Google: only for TVs, no touchscreen needed           | `androidTVRequired` in `app.json`                               |
| Google: a banner with the name, and an icon           | `apps/tv/images`                                                |
| Both: everything works with the remote                | Back closes a page, and leaves the app from the first one       |
| Both: only the permissions it needs                   | Internet. `app.json` blocks the ones that libraries add         |
| Both: privacy policy in the app                       | On the first screen and in the settings                         |
| Apple: built with Xcode 26 and tvOS 26 or newer       | Expo's image for SDK 58                                         |
| Apple: icon in layers, and pictures for the top shelf | `apps/tv/images`                                                |
| Apple: what data it collects                          | `privacyManifests` in `app.json`. Keep it like the answers      |
| Apple: encryption                                     | Only HTTPS from the system, so `usesNonExemptEncryption` is off |

If App Store Connect names a missing reason for using an API, add it to `NSPrivacyAccessedAPITypes` in `app.json`.

## Pictures

`pnpm images` in `apps/tv` draws every icon, banner and top shelf picture from the logos in `packages/brand`. The ones
in `images/store` go into the Play Console, and the rest are in the app. `pnpm test` checks their sizes.

### Screenshots

Google needs at least one from a TV. The ones in `images/store` come from the Android release build in an emulator, with
made-up data. To make new ones, install a build and open the page you want, then:

```bash
adb exec-out screencap -p > screenshot.png
```

Apple needs at least one, of 1920 x 1080 or 3840 x 2160, and it has to come from the Apple TV app. There are none in
`images/store` yet. Without a Mac, run the Apple TV workflow on GitHub. It saves a picture of the sample dashboard.

On a Mac, unpack the `test` build for Apple TV, start an Apple TV simulator, and run:

```bash
xcrun simctl install booted StatusBoard.app
xcrun simctl launch booted io.statusboard.tv
```

Choose "See an example" with the arrow keys and Return, then:

```bash
xcrun simctl io booted screenshot --type=jpeg example.jpg
```

Neither store takes pictures that could be see-through. JPEG never is. For a PNG, leave out the alpha channel.
