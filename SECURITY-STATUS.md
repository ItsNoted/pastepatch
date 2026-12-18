# Security status

**Checked:** 2026-12-18 (Eastern)

**Revision reviewed:** `main@0b3a492905343d1dafbdbdfb804a00502c11c387`

Gitleaks found no leaks in 16 commits. Semgrep found no issues with one parser diagnostic. The isolated image scan identified Alpine advisories; [PR #1](https://github.com/ItsNoted/pastepatch/pull/1) merged a build-time package refresh, clearing the detected advisories on rescan. The local smoke test passed and demo assets were unchanged.

**Merged:** `4a95949336e698223157de245f42b46b602a8b3a`. No user-run instance was deployed.
