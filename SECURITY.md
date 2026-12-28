# Security

## Reporting a problem

Please do not open a public issue. Use **Security → Report a vulnerability** in this repository.

## What to know before using it

- The server listens on `127.0.0.1` only and refuses requests from other websites.
- There is no login. Any program or user on the same computer can read the stored chats through the port.
- Chats are stored unencrypted in `~/.claude-bridge`.
- Common credential formats are redacted before storage. This is best effort. Files in `processed/` and `failed/` stay exactly as you supplied them.
- Loaded chats are marked as reference material. That lowers the risk of hidden instructions in old text but does not remove it.
- A chat you load is sent to Claude as part of that conversation.
