// Copyright 2026 Governate
// SPDX-License-Identifier: Apache-2.0

// A small website that shows a protected document to the people allowed to
// see it. Nobody sees anything before signing in: the first page is a
// sign-in screen, and people sign in through your Governate server, like
// "Sign in with Google", so the server itself knows who is looking.
//
//   export GOVERNATE_ADDRESS=https://docs.example.com
//   export GOVERNATE_KEY=gvk_...   # a key that may sign people in and show them files
//   export GOVERNATE_FILE=0123...  # the file's ID; the person signing in must be its owner or shared on it
//   export PUBLIC_URL=https://example.trycloudflare.com   # this website's https address
//   node examples/show-in-page.ts
//
// It listens on 127.0.0.1:8000. To give it an https address from your own
// computer, start a tunnel to it and use the address the tunnel prints:
//
//   cloudflared tunnel --url http://127.0.0.1:8000
//   ngrok http 8000
//
// Under Programs, set up the program's website: PUBLIC_URL among its
// websites, and PUBLIC_URL/auth/callback among its sign-in return
// addresses.
//
// How it fits together:
//
//  1. /auth/start sends the person to your Governate server to sign in,
//     with a random state kept in a cookie.
//  2. They come back to /auth/callback with a one-time code. This server
//     checks the state and exchanges the code, with its API key, for a
//     person token: your Governate server's word on who they are. The token
//     stays here, in the person's session; the browser gets only a session
//     cookie.
//  3. Each time the page is drawn, this server asks for a ticket with that
//     token. Your Governate server decides whether that person may see the
//     file now, and the view counts as their opening it.

import { randomBytes } from 'node:crypto';
import { createServer, type ServerResponse } from 'node:http';

import { Governate, GovernateError, type Person } from '../src/index.ts';

const { GOVERNATE_ADDRESS: address, GOVERNATE_KEY: key, GOVERNATE_FILE: file } = process.env;
if (!address || !key || !file) {
  console.error('set GOVERNATE_ADDRESS, GOVERNATE_KEY and GOVERNATE_FILE');
  process.exit(2);
}
const publicUrl = (process.env.PUBLIC_URL ?? '').replace(/\/$/, '');
if (!publicUrl.startsWith('https://')) {
  console.error("set PUBLIC_URL to this website's https address, for example a tunnel's");
  process.exit(2);
}
const callback = `${publicUrl}/auth/callback`;
const gv = new Governate({ address, key });

// The people signed in to this website, by the cookie that names their
// session. A real website keeps them in its own session store.
const sessions = new Map<string, Person>();

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const random = () => randomBytes(16).toString('hex');
const cookie = (name: string, value: string, maxAge: number) =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax; Secure`;
const cookies = (header = '') => Object.fromEntries(header.split(';').map((c) => c.trim().split('=')).filter((c) => c.length === 2));

const style = `<style>
body { font: 16px/1.5 system-ui, sans-serif; margin: 0; background: #f4f4f2; color: #111; }
main { max-width: 1100px; margin: 0 auto; padding: 24px; }
.card { max-width: 380px; margin: 15vh auto; padding: 32px; background: #fff; border: 1px solid #ddd; }
.card h1 { margin: 0 0 8px; font-size: 1.3rem; }
.card p { margin: 0 0 24px; color: #555; }
button { font: inherit; padding: 10px 16px; border: 1px solid #111; background: #111; color: #fff; cursor: pointer; }
.card button { width: 100%; }
header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
header form button { background: none; color: #111; padding: 6px 12px; }
.note { color: #a00; }
</style>`;

const html = (res: ServerResponse, body: string, headers: Record<string, string | string[]> = {}) =>
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...headers }).end(body);

// The only page anyone sees before signing in. It loads nothing from your
// Governate server.
const signInPage = (res: ServerResponse, note = '', headers: Record<string, string | string[]> = {}) => html(res, `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in · Board minutes</title>${style}
<div class="card">
  <h1>Board minutes</h1>
  <p>Sign in with your organisation's Governate account to read them.</p>
  ${note ? `<p class="note">${escape(note)}</p>` : ''}
  <form method="post" action="/auth/start"><button>Sign in with Governate</button></form>
</div>`, headers);

// The page of someone signed in.
const documentPage = (res: ServerResponse, person: Person, ticket: string, why: string) => html(res, `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Board minutes</title>${style}
<script src="${escape(gv.address)}/embed.js"></script>
<main>
  <header>
    <strong>Board minutes</strong>
    <form method="post" action="/auth/signout">${escape(person.email)} <button>Sign out</button></form>
  </header>
  <governate-file ${ticket ? `ticket="${escape(ticket)}"` : ''} style="width: 100%; height: 80vh">
    <p>You do not have access to this document. ${escape(why)}</p>
  </governate-file>
</main>`);

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', publicUrl);
  const jar = cookies(req.headers.cookie);
  const route = `${req.method} ${url.pathname}`;
  try {
    switch (route) {
      // 1. Send the person to sign in. The state comes back unchanged, and
      // proves the answer belongs to this browser.
      case 'POST /auth/start': {
        const state = random();
        res.writeHead(303, { Location: await gv.signInUrl(callback, state), 'Set-Cookie': cookie('state', state, 600) }).end();
        return;
      }
      // 2. Back from signing in: check the state, and exchange the code for
      // who it is.
      case 'GET /auth/callback': {
        const clear = { 'Set-Cookie': cookie('state', '', 0) };
        const state = url.searchParams.get('state');
        if (!state || state !== jar.state) return signInPage(res, 'That sign-in did not start here. Sign in again.', clear);
        if (url.searchParams.get('error')) return signInPage(res, 'You chose not to sign in.', clear);
        const person = await gv.signIn(url.searchParams.get('code') ?? '', callback);
        const id = random();
        sessions.set(id, person);
        const maxAge = Math.floor((Date.parse(person.expires) - Date.now()) / 1000);
        res.writeHead(303, { Location: '/', 'Set-Cookie': [cookie('state', '', 0), cookie('session', id, maxAge)] }).end();
        return;
      }
      case 'POST /auth/signout': {
        const person = sessions.get(jar.session);
        sessions.delete(jar.session);
        if (person) await gv.signOut(person.person).catch(() => {});
        res.writeHead(303, { Location: '/', 'Set-Cookie': cookie('session', '', 0) }).end();
        return;
      }
      // 3. The page: a sign-in screen until the person signs in, then the
      // document, with a fresh ticket each time it is drawn.
      case 'GET /': {
        const person = sessions.get(jar.session);
        if (!person) return signInPage(res);
        let ticket = '';
        let why = '';
        try {
          ticket = await gv.ticketFor(file, person.person);
        } catch (err) {
          if (err instanceof GovernateError && err.unauthorized) {
            // Their sign-in has ended.
            sessions.delete(jar.session);
            return signInPage(res, 'Your sign-in has ended. Sign in again.', { 'Set-Cookie': cookie('session', '', 0) });
          }
          // Not shared with them, past its dates, out of opens, or the
          // program is not set up: your Governate server says which.
          why = err instanceof Error ? err.message : String(err);
          console.error(err);
        }
        return documentPage(res, person, ticket, why);
      }
      default:
        res.writeHead(404).end();
    }
  } catch (err) {
    console.error(err);
    signInPage(res, 'Signing in did not work. Sign in again.');
  }
}).listen(8000, '127.0.0.1', () => console.log(`listening on 127.0.0.1:8000; open ${publicUrl}`));
