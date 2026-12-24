---
"@uberscene/render": minor
"@uberscene/sdk": patch
---

`uberscene blocks add` takes a block from outside the CLI: a GitHub path (`owner/repo/path`, with `#ref` for a branch, tag or commit), an https URL, or a file or folder of your own. The block is copied to `blocks/<name>.tsx` without being run, and the manifest records its `source`, so `blocks update` fetches it again. `--into` runs a block, so it places a downloaded one only when its copy is already in the project, for you to have read. `blocks add` names any package the block needs, and takes `--import` to offer it.
