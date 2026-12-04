# One interface, every language

The Governate SDKs share one interface. A developer who knows it in one language knows it in the others: the same operations, under the same names (in each language's own spelling), taking and returning the same things. The Go SDK is the reference.

Every operation is one request to the installation's HTTP API, which is described in the product's documentation. An SDK adds no behaviour of its own.

## Connecting

| | Go | TypeScript |
| --- | --- | --- |
| With a key | planned | `new Governate({ address, key })` |
| With an email address and password | `client.Login(ctx, address, email, password)` | not planned: programs use keys |

## Operations

| Operation | Go | TypeScript | Notes |
| --- | --- | --- | --- |
| Protect a file, the server encrypts | planned | `protect(content, { name, policy })` | Thin mode. |
| Protect a file, encrypted locally | `Protect`, `ProtectWithPolicy` | planned | Local mode. The installation receives the wrapped key, never the readable file. |
| Store a locally protected file on the server | `Upload` | planned | Local mode. |
| Open a protected file locally | `Open` | planned | Local mode. |
| Download the original | planned | `original(id)` | Where the file's permissions allow. |
| Download the protected file | planned | `protectedFile(id)` | |
| List my files | planned | `files()` | |
| List every file (administrators) | planned | `allFiles()` | |
| List files shared with me | planned | `sharedWithMe()` | |
| Read one file | planned | `file(id)` | |
| Share | `Share` | `share(id, email)` | |
| Stop sharing | `Unshare` | `unshare(id, email)` | |
| Who it is shared with | planned | `shares(id)` | |
| Read permissions | `Policy` | `policy(id)` | Also returns how many times each person opened it. |
| Change permissions | `SetPolicy` | `setPolicy(id, changes)` | |
| Apply an organisation policy | planned | `applyPolicy(id, policy)` | |
| List organisation policies | `Policies` | `policies()` | |
| History | planned | `history(id)` | |
| Hand over | `TransferOwnership` | `transferOwnership(id, email)` | |
| Revoke | `Revoke` | `revoke(id)` | Cannot be undone. |
| Who am I | planned | `whoami()` | |
| A ticket to show a file in a page | planned | planned | Needs the product's API keys. |
| Check a webhook's signature | planned | planned | Needs the product's events. |

"Planned" means the operation is part of the interface and not yet written in that language.

## Rules every SDK follows

- **Names.** One word per operation, spelled the way the language spells things: `TransferOwnership` in Go, `transferOwnership` in TypeScript, `transfer_ownership` in Python and Rust.
- **Fields.** Data keeps the names the API uses (`download_original`, `access_count`), so that what a developer reads in the API reference is what they type.
- **Errors.** A refusal carries the installation's own sentence and the HTTP status. SDKs do not invent their own wording for the installation's decisions.
- **No rules in the SDK.** An SDK never decides whether something is allowed.
- **Keys.** A key is only sent over an encrypted connection. Plain `http` is accepted for `localhost` alone.
- **Two modes.** Thin: the server encrypts. Local: the SDK encrypts first. A developer chooses; the installation may require local.
- **Dependencies.** None beyond the language's standard library, and no third-party cryptography.

## Order of work

The product gains capabilities, programs and API keys first. The SDKs then meet at this interface: Go and TypeScript fill in what is marked planned, and Python and Rust follow it from their start.
