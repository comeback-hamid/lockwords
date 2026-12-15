import { exportPKCS8, generateKeyPair } from 'jose';
import { beforeAll, expect, test } from 'vitest';

import { createApp, type UsersStore } from '../../src/app.js';
import type { AccountStore } from '../../src/profile/account.js';
import { createLoginRemover, type LoginRemover } from '../../src/profile/login-remover.js';
import { ISSUER, makeTestKeys } from '../helpers/tokens.js';

// Delete account also removes the login at Supabase and, with an Apple code, revokes Apple's token (docs/product.md 8).
type Call = { url: string; method: string; body: string; headers: Record<string, string> };
let calls: Call[] = [];
let answers: Record<string, number> = {};
const fakeFetch = (async (url: string | URL, init?: RequestInit) => {
  const u = String(url);
  calls.push({ url: u, method: init?.method ?? 'GET', body: String(init?.body ?? ''), headers: Object.fromEntries(new Headers(init?.headers).entries()) });
  const status = Object.entries(answers).find(([part]) => u.includes(part))?.[1] ?? 200;
  const json = u.endsWith('/auth/token') ? { refresh_token: 'apple-refresh', access_token: 'apple-access' } : {};
  return new Response(status === 204 ? null : JSON.stringify(json), { status });
}) as typeof fetch;

let appleKey: string;
let logs: string[] = [];
const remover = (over: Partial<Parameters<typeof createLoginRemover>[0]> = {}) =>
  createLoginRemover({ supabaseUrl: 'https://proj.supabase.co', secretKey: 'sb_secret_test', apple: { teamId: 'TEAM', keyId: 'KEY', key: appleKey, clientId: 'com.example.app' }, fetch: fakeFetch, log: (l) => logs.push(l), ...over });

beforeAll(async () => {
  const { privateKey } = await generateKeyPair('ES256', { extractable: true });
  appleKey = await exportPKCS8(privateKey);
});

const reset = () => ((calls = []), (answers = {}), (logs = []));

test('deletes the Supabase user with the secret key', async () => {
  reset();
  await remover().remove('u1');
  expect(calls).toHaveLength(1);
  expect(calls[0]!.method).toBe('DELETE');
  expect(calls[0]!.url).toBe('https://proj.supabase.co/auth/v1/admin/users/u1');
  expect(calls[0]!.headers.apikey).toBe('sb_secret_test');
});

test('with an Apple code: swaps it for a token, revokes it, then deletes the Supabase user', async () => {
  reset();
  await remover().remove('u1', 'apple-code');
  expect(calls.map((c) => c.url)).toEqual(['https://appleid.apple.com/auth/token', 'https://appleid.apple.com/auth/revoke', 'https://proj.supabase.co/auth/v1/admin/users/u1']);
  const swap = new URLSearchParams(calls[0]!.body);
  expect(swap.get('grant_type')).toBe('authorization_code');
  expect(swap.get('code')).toBe('apple-code');
  expect(swap.get('client_id')).toBe('com.example.app');
  expect(swap.get('client_secret')?.split('.')).toHaveLength(3); // a signed token
  const revoke = new URLSearchParams(calls[1]!.body);
  expect(revoke.get('token')).toBe('apple-refresh');
  expect(revoke.get('token_type_hint')).toBe('refresh_token');
});

test('Apple down: logged without the code, the Supabase delete still runs, nothing throws', async () => {
  reset();
  answers = { 'appleid.apple.com/auth/token': 500 };
  await remover().remove('u1', 'secret-apple-code');
  expect(calls.at(-1)!.url).toContain('/admin/users/u1');
  expect(logs.join('\n')).toContain('apple revoke failed');
  expect(logs.join('\n')).not.toContain('secret-apple-code');
});

test('Supabase fails: logged, never throws; a login that is already gone (404) is fine', async () => {
  reset();
  answers = { '/admin/users/': 500 };
  await expect(remover().remove('u1')).resolves.toBeUndefined();
  expect(logs.join('\n')).toContain('login delete failed');
  reset();
  answers = { '/admin/users/': 404 };
  await remover().remove('u1');
  expect(logs).toEqual([]);
});

test('no secret key and no Apple settings: does nothing', async () => {
  reset();
  await createLoginRemover({ supabaseUrl: 'https://proj.supabase.co', fetch: fakeFetch, log: (l) => logs.push(l) }).remove('u1', 'apple-code');
  expect(calls).toEqual([]);
});

// The route
const users: UsersStore = { upsert: async (id, isGuest) => ({ id, isGuest, createdAt: new Date() }) };
const sub = crypto.randomUUID();
let removed: string[] = [];
let loginCalls: [string, string | undefined][] = [];
const account: AccountStore = { remove: async (id) => void removed.push(id) };
const loginRemover: LoginRemover = { remove: async (id, code) => void loginCalls.push([id, code]) };
let send: (init: RequestInit) => Promise<Response>;

beforeAll(async () => {
  const t = await makeTestKeys();
  const token = await t.token({ sub, isGuest: false });
  send = async (init) => createApp({ keys: t.keys, issuer: ISSUER, users, account, loginRemover }).request('/v1/me', { method: 'DELETE', ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
});

test('DELETE /v1/me with no body (old apps): rows and login go, 204', async () => {
  removed = [];
  loginCalls = [];
  const res = await send({});
  expect(res.status).toBe(204);
  expect(removed).toEqual([sub]);
  expect(loginCalls).toEqual([[sub, undefined]]);
});

test('DELETE /v1/me with a JSON content type and no body (some clients send it): still 204', async () => {
  removed = [];
  loginCalls = [];
  const res = await send({ headers: { 'Content-Type': 'application/json' } });
  expect(res.status).toBe(204);
  expect(removed).toEqual([sub]);
  expect(loginCalls).toEqual([[sub, undefined]]);
});

test('DELETE /v1/me with a body that is not right: the account still goes, with no Apple code', async () => {
  loginCalls = [];
  const res = await send({ body: '{"appleCode": 5}', headers: { 'Content-Type': 'application/json' } });
  expect(res.status).toBe(204);
  expect(loginCalls).toEqual([[sub, undefined]]);
});

test('DELETE /v1/me with { appleCode }: the code reaches the remover', async () => {
  loginCalls = [];
  const res = await send({ body: JSON.stringify({ appleCode: 'c1' }), headers: { 'Content-Type': 'application/json' } });
  expect(res.status).toBe(204);
  expect(loginCalls).toEqual([[sub, 'c1']]);
});

test('DELETE /v1/me: the rows go first; when that fails the login stays', async () => {
  loginCalls = [];
  const failing: AccountStore = { remove: async () => { throw new Error('db down'); } };
  const t = await makeTestKeys();
  const res = await createApp({ keys: t.keys, issuer: ISSUER, users, account: failing, loginRemover }).request('/v1/me', { method: 'DELETE', headers: { Authorization: `Bearer ${await t.token({ sub })}` } });
  expect(res.status).toBe(500);
  expect(loginCalls).toEqual([]);
});
