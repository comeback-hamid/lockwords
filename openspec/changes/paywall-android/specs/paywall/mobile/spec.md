## ADDED Requirements

### Requirement: Where Pro can be bought
The iPhone SHALL sell Pro through the App Store and Android SHALL sell Pro through Google Play, both through RevenueCat with the access `pro` and the yearly product `lockwords_pro_yearly`. The web SHALL show "Lockwords Pro is coming soon", with no buy button.

#### Scenario: Android buys
- **WHEN** an Android learner taps "Start my free week"
- **THEN** Google Play's purchase sheet opens for the yearly plan with the 7-day free week

#### Scenario: The web
- **WHEN** "Try Pro" is tapped on the web
- **THEN** "Lockwords Pro is coming soon" shows, with no buy button

#### Scenario: A build with no key
- **WHEN** an Android or iPhone build has no RevenueCat key for its platform
- **THEN** "Lockwords Pro is coming soon" shows, with no buy button

#### Scenario: A purchase waiting for approval
- **WHEN** Google Play says the purchase is pending (a parent or a slow payment)
- **THEN** the same pop-up as Apple's "Ask to Buy" shows, and Pro opens when Google confirms it

### Requirement: Android step 1 shows the home screen
On Android, paywall step 1 SHALL show the learner's two hardest words in the Lockwords widget on a phone home screen, and line 1 SHALL say "Review words on your home screen". The iPhone keeps the lock screen.

#### Scenario: Android step 1
- **WHEN** step 1 shows on Android
- **THEN** the picture is a home screen with the widget, and no text names a lock screen
