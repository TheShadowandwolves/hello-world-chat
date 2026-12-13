# Local startup repair — 15 October 2026

Scope: the v0.2.0 working copy in `C:\Users\Leib\.codex\.chatgpt-projects\g-p-67e95f460bc08191b18e44668941ecb7\hwc-redesign`.

## Problems and changes

- Windows rejected `npm ci` because this copy's active Vite service held its `esbuild.exe` open. Only the verified HWC development process tree was stopped; the dependency installation then completed successfully. Stop this project's development launcher before future dependency installs.
- The development proxy always targeted 4173, while its API could fail to bind or inherit a different `PORT`. The watched API could stay alive after a bind failure, leaving the page connected to an older API. Development now defaults to a dedicated API on 4181 and page on 5174. One shared configuration honors `HWC_DEV_API_PORT` / `HWC_DEV_PORT`; normal `PORT` does not select the development backend.
- The launcher checks both ports and starts Vite only after its own API prints readiness. Failed startup stops with an explanation. Shutdown ends only the launcher's own helper trees, including Windows build helpers.
- Development binding and canonical origin are explicitly loopback. Existing server origin and Fetch Metadata checks were retained.

## Checks actually run

| Command | Result |
| --- | --- |
| `npm ci --no-audit --no-fund` | Exit 0; 215 packages installed. npm reported esbuild's lifecycle script awaiting its script-approval policy; the subsequent build succeeded. |
| `npm run build` | Exit 0; strict TypeScript and Vite production build passed. |
| `npm run lint` | Exit 0. |
| `node --test test/dev-startup.test.mjs` | 5 passed. |
| `npm test` | 35 backend/startup/race tests plus 7 simulated-DOM React tests passed; 42 total. |

Startup regressions verify login and authenticated session retrieval through the proxy for both localhost/127.0.0.1 page origins, custom ports despite an occupied inherited `PORT`, rejection of foreign/wrong-port origins and cross-site Fetch Metadata, occupied API/page ports, failed watched API startup, shutdown releasing both listeners, and production refusing the development origin. Tests use temporary databases and dynamically assigned ports.

These checks exercise HTTP/proxy behavior and component regressions; they do not establish full browser visual QA or production readiness. No application source or real database in the original D: folder was replaced by this repair. The earlier redesign delivery into that folder remains interrupted.
