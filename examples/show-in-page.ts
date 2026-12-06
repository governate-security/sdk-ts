// Copyright 2026 Governate
// SPDX-License-Identifier: Apache-2.0

// A small website that shows a protected document to the people allowed to
// see it, and a placeholder to everyone else. People sign in to it through
// the Governate installation, like "Sign in with Google", so the
// installation itself knows who is looking.
//
//   export GOVERNATE_ADDRESS=https://docs.example.com
//   export GOVERNATE_KEY=gvk_...   # a key that may sign people in and show them files
//   export GOVERNATE_FILE=0123...  # the file's ID; it must be shared with the program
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
const page = (res: ServerResponse, body: string) => res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(`<!doctype html>
<meta charset="utf-8">
<title>Board minutes</title>
<script src="${escape(gv.address)}/embed.js"></script>
<h1>Board minutes</h1>
${body}`);

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', publicUrl);
  const jar = cookies(req.headers.cookie);
  try {
    switch (url.pathname) {
      case '/auth/start': {
        // The state comes back unchanged, and proves the answer belongs to
        // this browser.
        const state = random();
        res.writeHead(302, { Location: await gv.signInUrl(callback, state), 'Set-Cookie': cookie('state', state, 600) }).end();
        return;
      }
      case '/auth/callback': {
        const state = url.searchParams.get('state');
        if (!state || state !== jar.state) {
          res.writeHead(400).end('this sign-in did not start in this browser; sign in again');
          return;
        }
        if (url.searchParams.get('error')) {
          page(res, '<p>You chose not to sign in.</p><p><a href="/auth/start">Sign in with Governate</a></p>');
          return;
        }
        const person = await gv.signIn(url.searchParams.get('code') ?? '', callback);
        const id = random();
        sessions.set(id, person);
        const maxAge = Math.floor((Date.parse(person.expires) - Date.now()) / 1000);
        res.writeHead(302, { Location: '/', 'Set-Cookie': [cookie('state', '', 0), cookie('session', id, maxAge)] }).end();
        return;
      }
      case '/auth/signout': {
        const person = sessions.get(jar.session);
        sessions.delete(jar.session);
        if (person) await gv.signOut(person.person).catch(() => {});
        res.writeHead(302, { Location: '/', 'Set-Cookie': cookie('session', '', 0) }).end();
        return;
      }
      case '/': {
        const person = sessions.get(jar.session);
        if (!person) {
          page(res, '<p>Sign in to read the board minutes.</p><p><a href="/auth/start">Sign in with Governate</a></p>');
          return;
        }
        let ticket = '';
        let why = '';
        try {
          // A fresh ticket for each page view: it works once, within a minute.
          ticket = await gv.ticketFor(file, person.person);
        } catch (err) {
          if (err instanceof GovernateError && err.unauthorized) {
            // Their sign-in has ended: sign in again.
            res.writeHead(302, { Location: '/auth/start' }).end();
            return;
          }
          // Not shared with them, past its dates, out of opens, or the
          // program is not set up: the installation says which.
          why = err instanceof Error ? err.message : String(err);
          console.error(err);
        }
        page(res, `<p>Signed in as ${escape(person.email)}. <a href="/auth/signout">Sign out</a></p>
<governate-file ${ticket ? `ticket="${escape(ticket)}"` : ''} style="width: 100%; height: 640px">
  <p>You do not have access to this document. ${escape(why)}</p>
</governate-file>`);
        return;
      }
      default:
        res.writeHead(404).end();
    }
  } catch (err) {
    console.error(err);
    res.writeHead(502).end(err instanceof Error ? err.message : 'the installation could not be reached');
  }
}).listen(8000, '127.0.0.1', () => console.log(`listening on 127.0.0.1:8000; open ${publicUrl}`));
