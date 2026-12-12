import { Intro } from './intro';

// O0b to O0e: the four intro cards, after "What is your mother tongue?" and before the level (b20-language-guess).
export default function CardsScreen() {
  return <Intro welcome={false} />;
}
