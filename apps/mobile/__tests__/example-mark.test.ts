import { exampleMark } from '@/review/example-mark';

describe('exampleMark: the part of the example that is colored', () => {
  it('colors a whole phrase when the example has it', () => {
    expect(exampleMark('user experience', 'I want to improve the user experience of our app.')).toBe('user experience');
    expect(exampleMark('follow up', 'I will follow up with the client.')).toBe('follow up');
  });
  it('drops the article when the example has the word without it', () => {
    expect(exampleMark('la cuenta', 'Pedimos cuenta al camarero.')).toBe('cuenta');
  });
  it('keeps a single word as it is', () => {
    expect(exampleMark('skill', 'An important skill for a designer.')).toBe('skill');
  });
});

it('colors the word as the example writes it, capital letter or not', () => {
  expect(exampleMark('hello', 'Hello, I am Sara.')).toBe('Hello');
});
