// Copyright 2026 Governate
// SPDX-License-Identifier: Apache-2.0

// A small website that shows a protected document to the people allowed to
// see it, and a placeholder to everyone else.
//
//   export GOVERNATE_ADDRESS=https://docs.example.com
//   export GOVERNATE_KEY=gvk_...   # a key with "Show files in its own pages"
//   export GOVERNATE_FILE=0123...  # the file's ID; the program must have the file
//   node examples/show-in-page.ts
//   open http://localhost:8000/?as=dana@example.com
//
// The installation must name this website among those that may show files
// (governate-install, "Websites that may show files").
//
// The API key says "this is the portal program" and shows nothing by
// itself. Your own sign-in says who is looking (here ?as=, so that the
// example runs on its own). For each page the installation decides whether
// that person may see the file now, and the view counts as one of their
// opens.

import { createServer } from 'node:http';

import { Governate, GovernateError } from '../src/index.ts';

const { GOVERNATE_ADDRESS: address, GOVERNATE_KEY: key, GOVERNATE_FILE: file } = process.env;
if (!address || !key || !file) {
  console.error('set GOVERNATE_ADDRESS, GOVERNATE_KEY and GOVERNATE_FILE');
  process.exit(2);
}
const gv = new Governate({ address, key });

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

createServer(async (req, res) => {
  // Stands in for your website's own sign-in.
  const email = new URL(req.url ?? '/', 'http://localhost').searchParams.get('as') ?? 'nobody@example.com';
  let ticket = '';
  let why = '';
  try {
    // A fresh ticket for each page view: it works once, within a minute.
    ticket = await gv.viewTicket(file, email);
  } catch (err) {
    if (!(err instanceof GovernateError) || !err.forbidden) {
      res.writeHead(502).end('the document service is unavailable');
      console.error(err);
      return;
    }
    why = err.message; // not shared with them, past its dates, or out of opens
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(`<!doctype html>
<meta charset="utf-8">
<title>Board minutes</title>
<script src="${escape(gv.address)}/embed.js"></script>
<h1>Board minutes</h1>
<p>Signed in as ${escape(email)}.</p>
<governate-file ${ticket ? `ticket="${escape(ticket)}"` : ''} style="width: 100%; height: 640px">
  <p>You do not have access to this document. ${escape(why)}</p>
</governate-file>`);
}).listen(8000, 'localhost', () => console.log('listening on http://localhost:8000'));
