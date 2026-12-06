# Governate SDK for TypeScript

Work with a [Governate](https://v2.governate.com) installation, your organisation's own server for protecting documents, from TypeScript or JavaScript. It runs on a server (Node 20 or later, Deno, Bun) and in a browser, and has no dependencies.

```
npm install @governate/sdk
```

```ts
import { Governate } from '@governate/sdk';

const gv = new Governate({ address: 'https://docs.example.com', key: process.env.GOVERNATE_KEY! });

const file = await gv.protect(bytes, { name: 'plan.docx', policy: 'Confidential' });
await gv.share(file.id, 'dana@example.com');
await gv.setPolicy(file.id, { print: true, access_count: 3 });
```

## What it is

A thin client. It holds no rules and does no encryption: every call goes to your installation, which encrypts, decides and records. Whether something is allowed is always the installation's answer, so a program cannot go around a policy by changing this library.

It follows the same interface as the [Go SDK](https://github.com/governate-security/sdk-go); see [`INTERFACE.md`](INTERFACE.md). Anything one SDK can do, the other is meant to do under the same name.

## What works today

| Call | What it does |
| --- | --- |
| `protect(content, { name, policy })` | Sends a file to be protected, with a policy by name or the default. |
| `files()`, `sharedWithMe()`, `file(id)` | Lists files and reads one. `allFiles()` for administrators. |
| `original(id)`, `protectedFile(id)` | Downloads the readable file, where allowed, or the protected `.gvf`. |
| `share(id, email)`, `unshare(id, email)`, `shares(id)` | Who can read a file. |
| `policy(id)`, `setPolicy(id, changes)` | What readers may do, and its limits. Only what you name changes. |
| `policies()`, `applyPolicy(id, name)` | The organisation's policies; give a file one's permissions. |
| `history(id)` | Everything that happened to a file. |
| `transferOwnership(id, email)`, `revoke(id)` | Hand a file over, or stop everyone from opening it. |
| `signInUrl(redirectUri, state)`, `signIn(code, redirectUri)`, `signOut(person)` | People sign in to your website through the installation, like "Sign in with Google", and your server receives their person token. |
| `ticketFor(id, person)` | A one-time ticket that shows a file in your own page, to the person who signed in, through the installation's `<governate-file>` element. The installation decides whether that person may see it now, and the view counts as their opening it. |
| `viewTicket(id, email)` | The same, naming the person by email, for a program an administrator lets say who is looking. |
| `whoami()` | The account the key acts as. |

A refusal throws a `GovernateError` whose `message` is the installation's own sentence, with `status` and shorthands such as `notFound`, `forbidden` and `revoked`.

## Getting a key

An administrator of your installation makes one: account menu, **Account**, **Capabilities**, switch on **API and SDK**; then **Programs**, **New program**, **New key**. A key is held to what it was given (read, protect, open, share, hand over and revoke, administration), and a request outside that is refused with a sentence naming what was missing.

The licence has to include the API and SDK capability. Keys need Governate 0.1.10 or later.

## Not here yet

- **Devices.** The Go SDK can make a program one of the installation's devices, with its own keys, so that every request is signed and the key alone opens nothing. This library cannot yet. On an installation that releases files only to approved devices, `original()` is therefore refused; everything else works.
- **Webhooks**: checking a delivery's signature.
- **Local encryption**: protecting a file before it leaves your program, for installations that never accept a readable file. It will use the same encryption code as the Go SDK, shipped ready-made inside this package and loaded only when you turn it on. You will not need Go.

## Keep the key on a server

A key placed in a web page can be read by every visitor. In a browser, use this library only with something short-lived that your backend handed to the page.

## Developing

```
npm install
npm test        # runs the tests straight from the TypeScript
npm run check   # type-checks
npm run build   # writes dist/
```

The package is marked private until its first release, so that it cannot be published by accident.

## Licence

Apache License 2.0: see `LICENSE` and `NOTICE`. Every source file carries its licence in a header (`SPDX-License-Identifier: Apache-2.0`).

You may use, change and redistribute this library, in open or closed products, as long as you keep the licence and notices. The licence includes a patent grant from its contributors. It does not grant use of the Governate name or logo.

The Governate server this library talks to is a separate product under its own commercial licence.
