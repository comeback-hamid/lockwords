# lockwords.io landing page

Static files (no build). Served by the DigitalOcean App Platform app `lockwords-landing` (static site, `source_dir: site`, branch `v2`), at https://lockwords.io and https://www.lockwords.io.
DNS is at Namecheap: `@` ALIAS and `www` CNAME to the app's default address.
To change the page: edit these files, PR into `v2`. The workflow `.github/workflows/deploy-landing.yml` deploys it when `site/` changes on `v2` (the app builds from a plain git URL, so App Platform does not see pushes by itself). By hand: Actions → "Deploy landing page" → Run, or `doctl apps create-deployment <lockwords-landing id>`.

## The Android button
Lockwords is on Google Play since 2026-12-20. "Get it on Google Play" (top and bottom of the page) opens https://play.google.com/store/apps/details?id=com.dailydoses.lockwords (Hamid, 2026-12-20).
"Get the app" in the top bar opens Google Play too when the visitor is on an Android phone (`main.js`).
The page has no APK link since 2026-12-28 (Hamid: lockwords.io should refer to Google Play). The APKs stay on GitHub Releases (`docs/android-release.md`).

## The iPhone button (TestFlight for now)
Until Lockwords is on the App Store, "Get the app" and both "Download for iPhone" buttons link to the public TestFlight link, https://testflight.apple.com/join/zA1FzKME (Hamid, 2026-12-15). When the App Store page is live, link all three to https://apps.apple.com/app/id6839986144 and put the App Store badge back: `assets/app-store.svg` in an `<a class="apple">` (the styles are still there).
