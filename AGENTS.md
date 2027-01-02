# Workspace Git & Security Workflow (`Mir-Fawad`)

Whenever files in this portfolio repository are edited:

1. **Verify Build & Types Before Commit**:
   - Run `npx.cmd tsc --noEmit` and `npm.cmd run build` (on Windows PowerShell) and confirm zero errors before staging or committing.

2. **Stage Only Intentional Portfolio Files**:
   - Explicitly stage edited/created portfolio source, style, config, or asset files (`src/`, `worker/`, `public/`, `index.html`, `package*.json`, `wrangler.jsonc`, `.github/`, `.githooks/`, `SECURITY.md`, `AGENTS.md`).
   - **Never** run `git add -A` or `git add .` blindly, and never stage secrets (`.env`, keys, tokens) or unrelated local workspace files (such as `.vscode/`, `my_pakage_project/`, `my_script.py`).

3. **Keep Security Checks Enforced**:
   - Ensure `core.hooksPath` remains `.githooks` and never pass `--no-verify` to `git commit` so `.githooks/pre-commit` scans every commit for sensitive filenames and secrets.
   - Maintain XSS/URL protections (`escapeHtml` / safe DOM APIs and `sanitizeExternalUrl` in DOM code) and run `npm.cmd audit --audit-level=moderate` when dependencies change.

4. **Auto-Commit & Push to GitHub (`origin main`)**:
   - After verification passes cleanly, create a clear commit and run `git push origin main` (`https://github.com/mirfawad556/Mir-Fawad.git`) so every completed edit is synced automatically.
