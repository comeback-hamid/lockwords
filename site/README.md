# lockwords.io landing page

Static files (no build). Served by the DigitalOcean App Platform app `lockwords-landing` (static site, `source_dir: site`, branch `v2`), at https://lockwords.io and https://www.lockwords.io.
DNS is at Namecheap: `@` ALIAS and `www` CNAME to the app's default address.
To change the page: edit these files, PR into `v2`; the site redeploys on push.

## The Android button
"Download for Android" (top and bottom of the page) links to `https://github.com/comeback-hamid/lockwords/releases/latest/download/Lockwords.apk`: the APK of the newest GitHub Release. A new APK goes out with `npm run android:publish` (`docs/android-release.md`); the page itself does not change. When Lockwords is on Google Play, the button and the FAQ answer "Is Lockwords on Android?" change to the Play Store.
