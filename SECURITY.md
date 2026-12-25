# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| Latest release | Yes |
| Older releases | No |

## Reporting a Vulnerability

Please **do not open a public issue** for security vulnerabilities.

Report privately through GitHub Security Advisories:

<https://github.com/halilogia/antigravity-model-hub/security/advisories/new>

Include the affected version or commit, steps to reproduce, impact, and any suggested fix. You can expect an initial acknowledgment within a few days; please allow time for a fix and coordinated disclosure before publishing details.

## Scope

Antigravity Model Hub is a local model picker and provider bridge for Antigravity Desktop. It runs a local proxy/gateway and stores provider credentials on the local machine. Relevant reports include:

- bypassing loopback-only binding, origin checks, or request validation in the local proxy/gateway,
- API key or token leakage through logs, diagnostics, error responses, or committed files,
- SSRF or unintended forwarding of local credentials to non-configured providers,
- unsafe patching, deployment, or rollback scripts that modify files outside the intended Antigravity installation,
- dependency vulnerabilities in the shipped bundle or gateway.

General bugs and feature requests belong in the public issue tracker.
