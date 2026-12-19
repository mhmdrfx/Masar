# Releasing Masar

Example: version 1.1.0. A published version is never replaced; a fix gets a new number.

## Before

1. Set the new version in every file listed in `CLAUDE.md`, and write `docs/releases/v1.1.0.md`. The app shows these notes as plain text.
2. Open a pull request. Merge it when CI passes.
3. In GitHub, run **Actions > Release Windows Installer > Run workflow** on `main`. It builds the installer and publishes nothing.
4. Download `masar-installer` from that run. Install it over the previous version, then check:
   - the app opens, and your language and theme are kept;
   - a trace, a speed test and a PDF report work;
   - uninstalling works.

## Publish

```powershell
git switch main; git pull
git tag v1.1.0
git push origin v1.1.0
```

When the workflow finishes, add the notes:

```powershell
gh release edit v1.1.0 --notes-file docs/releases/v1.1.0.md
```

Then open the previous version, update from inside it, and confirm that the new version starts.

Masar sends no usage or crash data, so watch the GitHub issues for the first few days.

## Roll back

Do this when the app does not start, the update fails, or results are clearly wrong.

1. Stop offering the new version. Masar offers only the release marked latest, so mark the previous one. For example, to go back from 1.2.0:

   ```powershell
   gh release edit v1.1.0 --latest
   ```

   1.1.0 is the oldest release that still exists, so it has nothing to go back to. Fix it with a newer version.

2. Say so in the notes of the faulty release. People who already updated stay on it until a newer version is out, or they install the previous `Masar-Setup.exe` over it.
3. Fix the problem and release the next number, such as 1.1.1. Do not move or reuse a tag.

Keep old releases: winget downloads the installer from the release of the version it lists.
