import { Redirect } from 'expo-router';

// The app's start address. Review is the main tab (V2), so the app opens on it. The tabs' layout sends a learner who
// has not finished onboarding on to the first onboarding screen.
export default function Start() {
  return <Redirect href="/(tabs)/review" />;
}
