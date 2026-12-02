// The server answered, and said no (a 4xx or 5xx with its status). Callers that must tell "the server refused" from
// "the network failed" catch this (src/review/saver.ts); everyone else sees an ordinary failed request.
export class Refused extends Error {
  constructor(readonly status: number) {
    super(`request refused (${status})`);
  }
}
