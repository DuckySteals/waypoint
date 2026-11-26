# Restore links are encrypted, with the key only in the URL fragment

A restore link pushes a data snapshot onto a device (e.g. the phone) by deploying it under `/restore/`. The snapshot is always AES-GCM encrypted, and the key lives only in the `#restore=<id>.<key>` fragment, which browsers never send to the server. `/restore/*` is served `no-store`.

## Consequences

This came from a mistake: an earlier plaintext restore JSON stayed in Cloudflare's edge cache for days after the file was removed from the deploy. Never upload personal data in plaintext, even briefly or at an unguessable URL. A restore replaces all data on the device, so confirm with the user before sending one. Even `no-store` doesn't keep a file out of the edge cache: on 2026-11-20 the encrypted restore file was still a cache hit hours after the deploy that removed it. Encryption is the protection; `no-store` and redeploying are not.
