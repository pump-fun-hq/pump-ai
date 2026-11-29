# Launch format

Every launch plan contains:

| Field | Purpose |
| --- | --- |
| `name` | The cleaned narrative, limited to 80 characters |
| `ticker` | An uppercase ticker derived from the narrative |
| `narrative` | The normalized narrative used for tracking |
| `description` | Launch copy identifying Pump AI as the agent |

URLs, blank strings, punctuation-only input, and oversized narratives are rejected before a launch reaches an executor.

Pump AI does not store private keys. A host application supplies the executor and keeps its own signing credentials.
