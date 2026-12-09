import { LoginView } from './login';

// Log in from the welcome screen ("I already have an account"), Figma O0-L: "Welcome back", a big idle Kai.
// Log in from Profile is `/login` (Figma P3).
export default function WelcomeBackScreen() {
  return <LoginView welcome />;
}
