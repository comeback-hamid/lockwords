# Spec Delta

## Purpose
How the phone app gets new JavaScript over the air (EAS Update) without a store build, safely.

## ADDED Requirements

### Requirement: Updates download in the background and apply at the next cold start
A phone build SHALL check for an update at every cold start, SHALL open at once with the code it already has, SHALL download a new update in the background, and SHALL use it at the next cold start. The app SHALL NOT reload itself during a session.

#### Scenario: An update is sent while the app is closed
- **WHEN** an update is sent and the learner opens the app
- **THEN** the app opens with its current code at once, and the update is used the next time the app starts cold

#### Scenario: An update finishes downloading while the app is open
- **WHEN** a new update finishes downloading while the learner practices
- **THEN** nothing on the screen changes and the app does not restart

### Requirement: An update only reaches builds with the same native code
The runtime version SHALL be the project's fingerprint. The channel SHALL NOT change the fingerprint.

#### Scenario: A change with a new native package
- **WHEN** an update is made from code that adds a native package
- **THEN** its runtime version differs and older builds do not take it

#### Scenario: Preview and production builds of the same code
- **WHEN** a preview build and a production build are made from one commit
- **THEN** both have the same runtime version

### Requirement: Each build listens on one channel
A build SHALL listen on `preview` unless it is built with `LOCKWORDS_UPDATE_CHANNEL=production`. Any other value SHALL stop the build.

#### Scenario: A TestFlight build
- **WHEN** `npm run ios:testflight` runs with no channel set
- **THEN** the app's update header is `expo-channel-name: preview`

#### Scenario: A wrong channel
- **WHEN** a build runs with `LOCKWORDS_UPDATE_CHANNEL=prod`
- **THEN** the build stops with a message naming preview and production

### Requirement: Updates are measured
On a phone build the person SHALL carry `update_id`, `update_channel` and `update_embedded`, and a finished download SHALL send `app_update_downloaded` once per update. Dev builds, Jest and the web SHALL send none of these.

#### Scenario: A new update is downloaded
- **WHEN** the same update reports "downloaded" twice
- **THEN** `app_update_downloaded` is sent once, with its `update_id`
