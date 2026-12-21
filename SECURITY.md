# Security

## Reporting a vulnerability

Please report security issues **privately** to **tela@telawiki.com**. Do not open a public issue or pull request for a vulnerability.

A useful report says what is affected (the hosted service at telawiki.com, self-hosted instances, or both, and under which configuration), how to reproduce it, and what an attacker gains. A proof of concept against a local instance is welcome; please don't test against other people's data on telawiki.com.

## Operator note

Keep `TELA_API_KEY_SECRET` / `TELA_SHARE_SECRET` stable: rotating them invalidates outstanding tokens and share cookies. Unset, tela generates and persists its own; set to the sample value from `deploy/.env.example`, tela refuses to start.

## Acknowledgements

Thanks to the people who reported security issues responsibly:

- **Luis**: account takeover via an unverified Microsoft sign-in email (fixed in `185d467`, 2026-09-27)
- **@arhuman (KwalitAI)**: command execution and internal-network access through Atlas git and Jira sources, sample secrets accepted at boot, and a logo that could exhaust memory on link previews (fixed in v0.12.3, 2026-12-14)
- **@arhuman (KwalitAI)**: dependency advisories, action pinning, request body and timeout limits, an unbounded Jira response read and a post-login redirect bypass (fixed in v0.12.4, 2026-12-15)
- **@ucsurf (uc.surf)**: stored XSS in the deck Present view, where a deck's own script ran with the viewer's session (fixed in v0.12.6, 2026-12-21)
