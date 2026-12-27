# Security policy

## Reporting a vulnerability

Please report security issues privately through GitHub: [report a vulnerability](https://github.com/krisk/Fuse/security/advisories/new). Don't open a public issue.

Include the Fuse.js version, a minimal reproduction, and the impact you expect. I'm the only maintainer, so I aim to acknowledge reports within a week, but I can't promise a timeline for fixes.

## Supported versions

Fixes go into the latest release. Prereleases are handled on a best-effort basis.

## Scope

Fuse.js runs in your process, on the data and queries you give it. Search cost grows with query length and collection size; the [performance guide](https://www.fusejs.io/performance.html#untrusted-input) explains how to bound it when queries come from untrusted users. Reports about that cost alone are treated as hardening rather than vulnerabilities, unless the cost grows faster than linearly or a short, ordinary query is disproportionately expensive.

## Bug bounty

Fuse.js doesn't have a bug bounty program. I'm glad to credit reporters in the release notes.
