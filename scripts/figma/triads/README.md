# Component triad runtime

The canonical runtime data is under `output/figma/.triad-runtime/`. Shared
native Desktop Bridge calls go through `desktop-call.mjs`; role workflows do
not call role-local Figma MCP servers and do not acquire a manual lease before
submitting a request.

Prepare a JSON file with the complete MCP call shape. For example:

```json
{
  "name": "figma_execute",
  "arguments": {
    "fileKey": "KYhh7BX4OwVVbUPkaRwN7Z",
    "code": "..."
  }
}
```

Submit it as `node scripts/figma/triads/desktop-call.mjs /root/role_name prepared-request.json`.
The caller validates the request and live broker PID/boot record before adding
it to `output/figma/.triad-runtime/desktop-broker/requests/`. The broker owns
the global Figma lease for each native call and keeps it through proof and
summary persistence.

The broker atomically moves a request from `requests/` to `in-flight/` before
calling the native bridge. If startup finds a claimed job without a durable
completion summary, it moves that job to `unknown/` and writes an `unknown`
response. An UNKNOWN result means the native mutation may have happened. Inspect
the live Figma file before any retry; the broker never retries UNKNOWN jobs.
Requests still in `requests/` have not been claimed and remain queued.

After any broker restart, startup health is necessary but not sufficient for
resuming mutation work. Keep the manual read-only native pilot as a hard gate:
verify the primary file through the shared broker before authorizing further
mutations.

Full native responses, summaries, and extracted PNGs are stored under the
`responses/` directory. `nativeSuccess` and `nativeFailure` are set only when
the native response explicitly returns JSON `success: true` or `success: false`
(or the MCP response has `isError: true`). Plain text responses leave both
fields `null`. Broker rejections and UNKNOWN outcomes are reported separately
from native failures.

`lock.mjs` remains the lease-management interface for recovery and other
explicitly coordinated work. Never remove another owner's lease automatically.
After a crash, inspect the UNKNOWN result and live Figma state, then use the
existing lock protocol to release only the lease owned by the affected role.
