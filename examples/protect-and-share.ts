// Copyright 2026 Governate
// SPDX-License-Identifier: Apache-2.0

// Protect a file with a policy, share it with one person, and let them print
// it, three opens in all.
//
//   node examples/protect-and-share.ts report.docx dana@example.com

import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';

import { Governate, GovernateError } from '../src/index.ts';

const [path, email] = process.argv.slice(2);
if (!path || !email || !process.env.GOVERNATE_ADDRESS || !process.env.GOVERNATE_KEY) {
  console.error('usage: GOVERNATE_ADDRESS=... GOVERNATE_KEY=... node examples/protect-and-share.ts <file> <email>');
  process.exit(2);
}

const gv = new Governate({ address: process.env.GOVERNATE_ADDRESS, key: process.env.GOVERNATE_KEY });

try {
  const file = await gv.protect(await readFile(path), { name: basename(path), policy: 'Confidential' });
  console.log(`protected ${file.name} as ${file.id}, with the policy ${file.policy}`);

  await gv.share(file.id, email);
  const now = await gv.setPolicy(file.id, { print: true, access_count: 3 });
  console.log(`shared with ${email}; they may print: ${now.print}, opens allowed: ${now.access_count}`);

  console.log(`they open it at ${gv.address}/open/${file.id}`);
} catch (err) {
  // The message is the installation's own sentence.
  console.error(err instanceof GovernateError ? `refused (${err.status}): ${err.message}` : err);
  process.exit(1);
}
