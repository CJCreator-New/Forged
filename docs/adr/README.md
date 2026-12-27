# Architecture Decision Records

The why behind non-obvious code lives here, not in code comments (see [0007](0007-no-code-comments.md)). Each record says what was decided, why, and which code it governs. When a decision changes, update its record in the same change as the code.

| # | Decision |
| --- | --- |
| [0001](0001-local-only-security-boundary.md) | Local-only security boundary: requests, secrets, model output |
| [0002](0002-content-store-and-filesystem-boundary.md) | Content store and filesystem boundary |
| [0003](0003-client-server-boundary-and-ui-state.md) | Client/server boundary and UI state handling |
| [0004](0004-ui-tokens-and-accessibility.md) | UI component rules and accessibility invariants |
| [0005](0005-content-generation-rules.md) | Content generation and rendering rules |
| [0006](0006-testing-and-tooling.md) | Testing and tooling strategy |
| [0007](0007-no-code-comments.md) | No code comments, enforced by a ratcheting lint rule |
| [0008](0008-minimal-agent-text.md) | Minimal agent text, pruned by a pre-registered ablation |
| [0009](0009-typed-seams-and-one-core.md) | Typed seams and one core (proposed) |
| [0010](0010-server-loaded-feature-flags.md) | Server-loaded feature flags, with the local guard on pages |
| [0011](0011-design-system.md) | Design system: semantic tokens, one component kit, one shell |

Format: Status, Context, Decision, Consequences, Code.
