# Masar

Windows 10/11 desktop app for route tracing (MTR), speed tests, DNS lookups and port scans.
Arabic (default, right to left) and English.

## Versions

- Go 1.26, Wails **v2.17.1**, React **18**, Vite **5**, Node 22 or later. `go.mod` and `frontend/package.json` are the source of truth.
- Wails v3 and React 19 have different APIs. Do not use their documentation or examples.
- When you need library documentation, use Context7 if it is available and name the version (for example "Wails v2").
- The app version is `productVersion` in `wails.json`. Also update `frontend/package.json` and its lock file, the fallback in `App.jsx`, `build/windows/wails.exe.manifest`, the README badge, `SECURITY.md` (also the supported versions) and the bug report form. `version_test.go` checks that they agree.

## Commands

```powershell
npm --prefix frontend ci          # once
npm --prefix frontend test
npm --prefix frontend run build   # Go embeds frontend/dist, so build it before the Go commands
go vet ./...
go test ./...
wails build                       # build/bin/masar.exe
```

`wails build` can rewrite `go.mod`, `frontend/package-lock.json` and `frontend/wailsjs/`. Restore them unless you changed dependencies or the methods bound in `app.go`.

Run `npm --prefix frontend run dev` to see the interface in a browser with sample data. For the real engine, run `wails dev` and open http://localhost:34115.

To publish or roll back a version, follow `docs/RELEASING.md`.

## Layout

- `app.go`: methods the interface can call. `updater.go`: in-app updates, verified by SHA-256.
- `internal/mtr`: trace engine and `EvaluateHealth`. `internal/nettools`: speed, DNS, ports, TLS.
- `frontend/src/lib/verdict.js`: every verdict in both languages. The screens and reports share it, so they always agree.
- `frontend/src/lib/strings.js`: interface text. `reportPage.js`, `reports.js`, `speedReport.js`: exported reports.

## Rules

- **Privacy:** no tracking, analytics or crash reporting. A new network destination, or sending data to a new service, needs the owner's approval first and an update to the privacy policy in `README.md`, in both languages. Never put API keys in the app.
- **Honest results:** no verdict without enough samples. Blame a hop only for loss or delay that reaches the destination. Say when something could not be measured.
- `verdict.js` recognises a path verdict by words in the `Status` text from `EvaluateHealth`. Change both together.
- Constants marked "same as" in `frontend/src/lib/constants.js` must match the Go code.
- Write all interface text in Arabic and English. Wrap numbers, units and addresses so they read left to right inside Arabic (`<bdi dir="ltr">`, or `isolate` in `metrics.js`).
- Theme colours are in `style.css`, `themes.js` and `reportPage.js`. Keep them in step, and check changes in charcoal, paper and contrast.
- Escape everything that comes from the network before it enters a report (`escapeHtml`, `ltr`).
- Add a test with each bug fix.
