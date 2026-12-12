# Security Policy

## Supported Versions

This repository hosts a static TypeScript + Vite client portfolio (`main` branch). Security patches apply directly to `main`.

| Branch | Security Support |
| --- | --- |
| `main` | Active |

## Reporting a Vulnerability

If you discover a security issue (for example XSS, unsafe dependency vulnerability, credential exposure, or malicious third-party link behavior):

1. **Do not** open a public GitHub issue with sensitive details or proof-of-concept payloads.
2. Report privately via GitHub **Security → Advisories → Report a vulnerability** on `mirfawad556/Mir-Fawad`.
3. Include clear reproduction steps, affected file paths, and impact assessment.

## Automated & Local Safeguards in Place

- **Pre-commit Hook (`.githooks/pre-commit`)**: Blocks staging of `.env` files, private keys, certificates, or token prefixes locally.
- **GitHub Actions CI (`ci-security.yml`)**: Runs locked `npm ci --ignore-scripts`, `npm audit --audit-level=moderate`, TypeScript typechecks, Vite builds, and repository secret scanning with least-privilege `contents: read` permissions.
- **CodeQL (`codeql.yml`)**: Runs `security-extended` static analysis across TypeScript and browser DOM code on pushes, pull requests, and weekly schedules.
- **Dependabot (`dependabot.yml`)**: Automates weekly security updates for npm dependencies and GitHub Actions.
