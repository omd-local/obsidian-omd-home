# Security policy

If you discover a security issue in OMD Home, please do not post a public exploit first.

Open a private security advisory on GitHub or contact the maintainers through the repository
security channel with:

- affected version
- reproduction steps
- expected impact
- any proof-of-concept material you are comfortable sharing

We will acknowledge the report, reproduce it, and coordinate a fix before public disclosure
when possible.

## Automated checks

- The required `verify` check runs on pull requests, default-branch pushes, manual runs,
  and a daily schedule. It audits the locked npm dependencies, including development and
  build dependencies, then runs typechecking, lint, regression tests, and a production build.
- CodeQL scans JavaScript/TypeScript, the bundled Python bridge, and GitHub Actions workflows
  on pull requests and main pushes, weekly, and on manual runs. The optional Swift Calendar
  helper is outside this Linux scan. Code scanning uses advanced setup; do not enable a
  second default-setup analysis for the same languages.
- Dependabot opens weekly npm and GitHub Actions version-update PRs. Minor/patch updates
  are grouped; major upgrades remain separate. Repository-level Dependabot security updates
  are enabled separately and can open vulnerability-fix PRs outside the weekly schedule.
  Updates require review and passing checks; they are not automatically merged.
- GitHub secret scanning and push protection are enabled in repository settings for supported
  secret patterns. Treat a discovered credential as exposed and rotate it; deleting it from
  the latest commit alone does not revoke it. Never submit real credentials to test scanning.

These checks do not certify every bug, credential, native Obsidian interaction, or separately
installed OMD/Whisper/Ollama/system dependency. Native UI, permissions, real-model and account
integration still need release acceptance. Scheduled workflows and version-update schedules
use the default branch, so workflow/configuration changes take effect there after merge.
