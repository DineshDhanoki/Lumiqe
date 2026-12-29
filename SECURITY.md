# Security policy

## Report a vulnerability

Please **do not open a public issue** for an exploitable vulnerability. Use [GitHub's private vulnerability reporting](https://github.com/DineshDhanoki/Lumiqe/security/advisories/new) when available. If it is not enabled, contact the repository owner through their [GitHub profile](https://github.com/DineshDhanoki) and ask for a private reporting channel without including exploit details in a public comment.

Provide the affected component, reproduction steps, impact, and a suggested fix if you have one. Please avoid testing against other users' accounts or the hosted service without permission. We will acknowledge reports and coordinate a fix and disclosure with the reporter.

Only the latest `main` branch is actively maintained. We do not currently promise a fixed response or patch timeline.

## Temporary dependency audit exception

As of 2026-12-29, CI temporarily excludes `CVE-2026-137940` for the pinned Pillow 13.0.0. The [upstream advisory](https://github.com/python-pillow/Pillow/security/advisories/GHSA-rr9w-vmjp-9cg9) describes a process crash when `ImageMath` divides or takes modulo of a crafted signed 32-bit image by `-1`. A repository search found no `ImageMath` use in Lumiqe's backend, but this does not prove that no indirect call can occur. Pillow 13.1.0 is named as the patched version but was not published on PyPI when this exception was added. We retain strict auditing for every other finding and track removal in [issue #3](https://github.com/DineshDhanoki/Lumiqe/issues/3). Before removing the exception, upgrade to the patched release and run the backend image and API tests.
