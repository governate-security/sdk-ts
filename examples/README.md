# Examples

Each runs against your own installation. Set where it is and what to act with:

```
export GOVERNATE_ADDRESS=https://docs.example.com
export GOVERNATE_KEY=...
```

| Example | What it shows |
| --- | --- |
| `protect-and-share.ts` | Protect a file with a policy, share it, and give the reader the right to print it three times. |

Run one from the repository's root, with Node 22.18 or later:

```
node examples/protect-and-share.ts report.docx dana@example.com
```

More will follow as the product gains API keys, webhooks and tickets for showing a protected file inside your own page.
