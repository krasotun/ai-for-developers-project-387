# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

The triage workflow classifies new issues from trusted authors when they have
no triage label or only `needs-triage`. On an open issue labelled `needs-info` or
`ready-for-human` without published sub-issues, an answer
from the original author triggers another triage pass only when it starts
with the standalone command `/agent`.
Other labels are preserved. Only a human may set `wontfix`.

For `ready-for-agent`, the workflow proposes a breakdown using `to-tickets`.
Request revisions with `/agent` and feedback before publication. The exact command
`/agent approve <ID>` publishes the approved child issues and their dependencies.
Each child gets `ready-for-agent`. A separate `/agent implement-spec` on the parent
requires a valid approval and matching tickets. A label alone never starts coding.
