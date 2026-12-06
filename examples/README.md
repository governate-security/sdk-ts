# Examples

Each runs against your own installation. Set where it is and what to act with:

```
export GOVERNATE_ADDRESS=https://docs.example.com
export GOVERNATE_KEY=...
```

| Example | What it shows |
| --- | --- |
| `protect-and-share.ts` | Protect a file with a policy, share it, and give the reader the right to print it three times. |
| `show-in-page.ts` | A small website behind a sign-in screen: people sign in through your Governate server, and see a protected document only if they are allowed to. |

Run one from the repository's root, with Node 22.18 or later:

```
node examples/protect-and-share.ts report.docx dana@example.com
```

Step-by-step guides are in the installation's documentation, under Cookbook.
