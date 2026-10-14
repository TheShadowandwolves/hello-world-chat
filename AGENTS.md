# HWC development instructions

Read `MASTER_INSTRUCTIONS.md` as the product and engineering contract and `ROADMAP.md` for release gates. Keep the master file below 8,000 characters.

- Run from Node.js 24.13+ with `npm start`; active frontend files are in `public/`.
- Use `npm run check` and `npm test` for relevant source/permission changes.
- Preserve the previous project material in `docs/`, `CSS/`, `Images/` and `colorpanel.html` unless a user explicitly asks to change it.
- Keep databases, private uploads, sessions and credentials out of Git.
- Enforce privacy and age restrictions on the server, including direct files and inherited conversation audiences. Never add a client-side adult-verification shortcut.
- Local development is the authorized delivery scope. Do not publish externally without an explicit deployment request.
- Do not describe this prototype as child-safe, production-ready or end-to-end encrypted. Age assurance, media moderation and operational safety are launch gates.
