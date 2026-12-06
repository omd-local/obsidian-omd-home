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

**2026-12-05 distribution update.** OMD **0.3.0b6** is now a
[public beta Release](https://github.com/omd-local/markdown-everything/releases/tag/v0.3.0b6),
and the [Homebrew update is merged](https://github.com/omd-local/homebrew-omd/pull/4).
Use the same backend for Capture and DeepSeek; the [release identity and verified
asset checksums](first-install-beta.md#engine-release-provenance) are recorded
separately. The earlier PR wheel and pinned archive are historical routes.
This distribution update does not supply a new real-account test or rewrite
the December 3 owner's confirmation. Home **0.2.3** remains an unpublished
plugin candidate.

Normal release checks still apply to later code changes and final plugin assets.
Provider opt-in, key/model checks, current data-handling disclosure and approval
of each question's evidence preview remain required product behavior.
