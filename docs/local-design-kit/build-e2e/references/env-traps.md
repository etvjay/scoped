# Environment traps

These cost real time. Check this list when something behaves oddly.

| Symptom | Cause | Do this |
|---|---|---|
| `git push` asks for a username after you changed `HOME` | credentials live in the real home directory | run git and the platform CLI in their own command without the override |
| The platform's pull-request CLI fails | it uses an API the sandbox blocks | call the platform's REST API directly (`gh api ...`) |
| A background job vanishes | a plain `&` dies when the tool call returns | use the tool's managed background mode, write to a log, poll it |
| `pkill -f word` ends your own command | the pattern matches the shell running it | put `timeout N` on the process instead |
| Files in `/tmp` are gone next call | per-call temp storage | keep work files in the workspace |
| A downloaded or hosted file is old | CDN or raw host cache of several minutes | link to a commit id |
| A package install fails right after publishing | registry propagation | poll the registry API, then retry with an empty cache |
| An RPC or API rejects a wide range | provider page or range limits | scan in chunks under the limit |
| `npm pack <name>` gets another package | a bare name resolves from the registry | `npm pack ./dir` |
| `npm pack` empties a build directory | the package's pre-pack script cleans and rebuilds | repack a patched copy with `tar` and diff the file lists |
| A tool says an image path does not exist | it was written a moment ago | call it again |
| A page or file will not fetch | cross-origin redirect or a login wall | fetch the final URL, or use a plain HTTP client with a browser user agent |
| A check passes locally but not elsewhere | a stale cache, a missing env var, or an untracked file | rerun from a fresh clone with an empty cache |
| Output is huge | the tool truncates or stores it to a file | print counts and the first lines; read the file in ranges |
| A command hangs | waiting on input, a lock or the network | add a timeout, and run with `--yes` / non-interactive flags |
| A tracked file disappears after switching branches | the other branch does not track it | keep a canonical copy and a backup outside the repo |
| A tool needs a binary that is not installed | the sandbox is minimal | install a static build in the workspace and point the tool's own env var at it (read its docs for the variable name) |
| A long check keeps timing out | the call has a time limit | run it as a background job and poll |
