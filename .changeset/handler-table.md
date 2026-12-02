---
"@uberscene/sdk": patch
---

The action handlers are one typed table, keyed by action type, instead of handlers registered as each file loads. An
action with no handler now fails the build rather than answering `UNKNOWN_ACTION` when it runs. `listHandlers` and
`ActionHandler` are unchanged.
