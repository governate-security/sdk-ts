// Copyright 2026 Governate
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Governate, GovernateError } from '../src/index.ts';

const FILE = '0123456789abcdef0123456789abcdef';

interface Seen {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

/** An installation that answers from a list and keeps what it was asked. */
function installation(answers: Array<{ status?: number; json?: unknown; bytes?: Uint8Array }>) {
  const seen: Seen[] = [];
  const fake: typeof fetch = async (input, init) => {
    const answer = answers.shift() ?? { status: 500, json: { error: 'no answer prepared' } };
    seen.push({
      method: init?.method ?? 'GET',
      url: String(input),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body,
    });
    const status = answer.status ?? 200;
    const noBody = status === 204;
    const body = noBody ? null : answer.bytes ?? JSON.stringify(answer.json ?? {});
    return new Response(body as BodyInit | null, { status });
  };
  const gv = new Governate({ address: 'https://docs.example.com/', key: 'key-123', fetch: fake });
  return { gv, seen };
}

test('every request carries the key and goes to the installation', async () => {
  const { gv, seen } = installation([{ json: { files: [{ id: FILE, name: 'a.docx', policy: 'Confidential' }] } }]);
  const files = await gv.files();
  assert.equal(files[0]?.policy, 'Confidential');
  assert.equal(seen[0]?.url, 'https://docs.example.com/api/v1/files');
  assert.equal(seen[0]?.headers.Authorization, 'Bearer key-123');
});

test('protecting sends the readable file, its name and the policy', async () => {
  const { gv, seen } = installation([{ status: 201, json: { id: FILE, name: 'plan q3.docx', policy: 'Sensitive' } }]);
  const made = await gv.protect(new TextEncoder().encode('hello'), { name: 'plan q3.docx', policy: 'Sensitive' });
  assert.equal(made.id, FILE);
  assert.equal(seen[0]?.method, 'POST');
  assert.equal(seen[0]?.url, 'https://docs.example.com/api/v1/protect?name=plan+q3.docx&policy=Sensitive');
  assert.equal(seen[0]?.headers['Content-Type'], 'application/octet-stream');
});

test('sharing, unsharing, handing over and revoking', async () => {
  const { gv, seen } = installation([{ status: 204 }, { status: 204 }, { status: 204 }, { status: 204 }]);
  await gv.share(FILE, 'dana@example.com');
  await gv.unshare(FILE, 'dana@example.com');
  await gv.transferOwnership(FILE, 'sam@example.com');
  await gv.revoke(FILE);
  assert.deepEqual(seen.map((s) => `${s.method} ${new URL(s.url).pathname}`), [
    `PUT /api/v1/files/${FILE}/grants`,
    `DELETE /api/v1/files/${FILE}/grants`,
    `POST /api/v1/files/${FILE}/owner`,
    `POST /api/v1/files/${FILE}/revoke`,
  ]);
  assert.deepEqual(seen[0]?.body, { email: 'dana@example.com' });
  assert.deepEqual(seen[2]?.body, { email: 'sam@example.com' });
});

test('changing permissions keeps what was not named, and an empty date removes a limit', async () => {
  const current = { print: false, edit: true, access_count: 5, access_until: '2027-06-01T00:00:00Z', screen_watermark: true };
  const { gv, seen } = installation([{ json: { policy: current, opens: {} } }, { json: { policy: {} } }]);
  await gv.setPolicy(FILE, { print: true, access_until: '' });
  assert.equal(seen[1]?.method, 'PUT');
  assert.deepEqual(seen[1]?.body, { print: true, edit: true, access_count: 5, screen_watermark: true });
});

test('applying a policy and listing them', async () => {
  const { gv, seen } = installation([
    { json: { applied: 'Sensitive', policy: { access_count: 5 } } },
    { json: { policies: [{ id: 'sensitive', name: 'Sensitive', description: '', rules: {} }], default: 'confidential' } },
  ]);
  assert.equal((await gv.applyPolicy(FILE, 'Sensitive')).access_count, 5);
  assert.deepEqual(seen[0]?.body, { policy: 'Sensitive' });
  assert.equal((await gv.policies()).default, 'confidential');
});

test('the original comes back as bytes', async () => {
  const { gv } = installation([{ bytes: new Uint8Array([1, 2, 3]) }]);
  assert.deepEqual([...(await gv.original(FILE))], [1, 2, 3]);
});

test('a refusal carries the installation’s own sentence', async () => {
  const { gv } = installation([
    { status: 403, json: { error: 'the owner has not allowed downloading the original' } },
    { status: 404, json: { error: 'no such file' } },
    { status: 410, json: { error: 'access to this file has been revoked' } },
    { status: 502 },
  ]);
  await assert.rejects(gv.original(FILE), (err: GovernateError) => err.forbidden && err.message === 'the owner has not allowed downloading the original');
  await assert.rejects(gv.file(FILE), (err: GovernateError) => err.notFound);
  await assert.rejects(gv.file(FILE), (err: GovernateError) => err.revoked);
  await assert.rejects(gv.file(FILE), (err: GovernateError) => err.status === 502 && err.message.includes('502'));
});

test('an installation that cannot be reached says so', async () => {
  const gv = new Governate({
    address: 'https://docs.example.com',
    key: 'k',
    fetch: async () => {
      throw new Error('connect ECONNREFUSED');
    },
  });
  await assert.rejects(gv.files(), (err: GovernateError) => err.status === 0 && err.message.includes('could not be reached'));
});

test('a key is never sent without encryption, and a file ID cannot carry a path', async () => {
  assert.throws(() => new Governate({ address: 'http://docs.example.com', key: 'k' }), /https/);
  assert.throws(() => new Governate({ address: 'not an address', key: 'k' }), /not an address/);
  assert.throws(() => new Governate({ address: 'https://docs.example.com', key: '' }), /key/);
  // A machine of one's own, for trying things out, may be plain http.
  assert.equal(new Governate({ address: 'http://localhost:8080', key: 'k' }).address, 'http://localhost:8080');
  const { gv, seen } = installation([]);
  await assert.rejects(gv.file('../admin/users'), /32 hexadecimal/);
  assert.equal(seen.length, 0);
});

test('a view ticket is asked for the person looking', async () => {
  const { gv, seen } = installation([
    { json: { ticket: 't-1', expires: '2026-12-06T10:00:00Z' } },
    { status: 403, json: { error: 'dave@example.com is neither the owner of this file nor one it is shared with' } },
  ]);
  assert.equal(await gv.viewTicket(FILE, 'dana@example.com'), 't-1');
  assert.equal(`${seen[0].method} ${seen[0].url}`, `POST https://docs.example.com/api/v1/files/${FILE}/tickets`);
  assert.deepEqual(seen[0].body, { email: 'dana@example.com' });
  await assert.rejects(gv.viewTicket(FILE, 'dave@example.com'), (err: GovernateError) => err.forbidden);
});

test('a person signs in through the installation, and is shown files by their token', async () => {
  const { gv, seen } = installation([
    { json: { id: 'p1', email: 'portal@program', kind: 'program', is_admin: false, disabled: false } },
    { json: { person: 'gvp_x', email: 'dana@example.com', expires: '2026-12-06T20:00:00Z' } },
    { json: { ticket: 'p1.t' } },
    { status: 401, json: { error: 'sign them in again' } },
    { status: 204 },
  ]);
  const where = new URL(await gv.signInUrl('https://portal.example.com/cb', 's&1'));
  assert.equal(where.origin + where.pathname, 'https://docs.example.com/oauth/authorize');
  assert.deepEqual(Object.fromEntries(where.searchParams), { response_type: 'code', client_id: 'p1', redirect_uri: 'https://portal.example.com/cb', state: 's&1' });
  await gv.signInUrl('https://portal.example.com/cb', 's2');
  assert.equal(seen.length, 1, 'the program is asked for once');

  const person = await gv.signIn('c1', 'https://portal.example.com/cb');
  assert.equal(person.email, 'dana@example.com');
  assert.deepEqual(seen[1].body, { code: 'c1', redirect_uri: 'https://portal.example.com/cb' });
  assert.equal(seen[1].url, 'https://docs.example.com/api/v1/signin/token');

  assert.equal(await gv.ticketFor(FILE, person.person), 'p1.t');
  assert.deepEqual(seen[2].body, { person: 'gvp_x' });
  await assert.rejects(gv.ticketFor(FILE, 'gvp_old'), (err: GovernateError) => err.unauthorized);
  await gv.signOut(person.person);
  assert.deepEqual(seen[4].body, { person: 'gvp_x' });
});

test("a person's own key cannot make a sign-in address", async () => {
  const { gv } = installation([{ json: { id: 'u1', email: 'dana@example.com', kind: 'member', is_admin: false, disabled: false } }]);
  await assert.rejects(gv.signInUrl('https://x.example/cb', 's'), /not a program/);
});
