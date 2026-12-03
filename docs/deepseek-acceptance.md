# DeepSeek acceptance status

**2026-12-03 — release-owner confirmed.** The release owner confirmed in the
current release-preparation task that the requested real-account DeepSeek
acceptance had already passed. This closes the previously open human acceptance
item for the b6 installation route. It does not need repeating merely because
older checklist text still said it was pending.

This is a record of the owner's confirmation, not a new API call made by the
release-preparation agent. The confirmation did not supply a new model name,
account, executable path, build revision or native-test log; none is inferred
here. The November development-version records retain their original dates and
versions. Offline regression results remain separate evidence.

The distribution status is unchanged: the disclosure fix is merged into engine
`main` in **0.3.0b6**, while the public engine Release and Homebrew formula remain
**0.3.0b5**. Public b5 still blocks DeepSeek. Use the documented
[b6 wheel or pinned-source installation](getting-started-mac.en.md#deepseek-candidate)
for DeepSeek; merging source does not publish a new package. Home **0.2.3** remains
an unpublished release candidate.

Normal release checks still apply to later code changes and final plugin assets.
Provider opt-in, key/model checks, current data-handling disclosure and approval
of each question's evidence preview remain required product behavior.
