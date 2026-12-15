# Fleet Live

The Business activity view reads completed AutoCare GPS sessions. The Fleet Live adapter is a separate module under `src/lib/fleet-live`. It accepts a Traccar position response and a list of device assignments which the caller must already have authorized for one fleet and one Traccar connection. The adapter rejects invalid, future or stale fixes and ambiguous device assignments. Its result has no fallback coordinates.

## Integration path

| Device supplier | Candidate connection | Validation needed |
| --- | --- | --- |
| Teltonika | Traccar protocol associated with the exact model | Confirm firmware, device identifier, server settings and timestamps on a real position |
| Queclink | Traccar protocol associated with the exact model | Confirm model and protocol family, then confirm position reception and reconnect behavior |
| Ruptela | Traccar protocol associated with the exact model | Confirm model and firmware, then confirm position reception and reconnect behavior |

Use the [Traccar compatibility table](https://www.traccar.org/devices/) to select the protocol and port. The [Traccar API documentation](https://www.traccar.org/traccar-api/) describes REST authentication and the session requirement for its live WebSocket.

A server-side connector can pull positions with credentials restricted to the configured connection. Store device bindings against the organization and connection, and validate both before reading any positions. Resolve each position to an authorized vehicle. Keep provider credentials and tracker identifiers out of browser payloads, and define the permitted viewers and retention period before persisting coordinates. Add tests for disconnected devices, reassignment, revocation and account suspension before enabling the client view.

The present module has no network route, credential storage, polling process, or publication flag. Hardware and provider validation require a configured test instance and physical devices authorized for that fleet.
