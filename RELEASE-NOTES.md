# CentSSH 1.0.3 • Mac terminal clipboard

Use Command+C/V or the context menu. Option-drag selects text when mouse reporting is active. Native text clipboard bridge limited to 8 MiB. Tested with simulated Mac IPC, pending verification on macOS.

# CentSSH 1.0.2 • Terminal paste

Queued Unicode paste chunks, terminal redraw and Ctrl+K handling. Mac black-screen report still needs native verification.

# CentSSH 1.0.1 • Terminal clipboard patch

Select terminal text and press Command+C to copy. Command+V pastes with multiline confirmation. Ctrl+C interrupts the remote command. Tested with simulated shortcuts in Edge. Native macOS verification pending.

# CentSSH 1.0.0 • Private release candidate

- Prevent accidental transfers with explicit destination confirmation. Track progress, pause, resume or cancel in SFTP.
- Ask before closing a session with transfers or unsaved edits. On connection loss, dirty editor tabs remain available in memory. Use Copy text before closing. Reconnect starts a new session.
- Site exports use a field allowlist in both the UI and Rust. Imports are limited to 8 MiB.
- Windows x64 test packages are unsigned. For local macOS builds see MAC-START.md.
- Windows loopback tests verified SHA-256 on 1, 5 and 10 GiB round trips, encrypted and unencrypted PEM login, interrupted download, changed host key and simultaneous sessions. Edge tests use simulated IPC.
- Pending native Mac and Linux validation, native installer and close-window tests, long-duration soak, public signing and notarization. No public release or automatic update service. Use test copies. Remote servers may reject atomic replacement. Forced exit may lose drafts or leave temporary files.
