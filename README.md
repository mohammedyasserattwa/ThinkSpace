ThinkSpace is a local-first, installable notes app. It requires no account,
cloud database, or service credentials. Each browser profile has its own
encrypted vault with a passphrase and optional device-specific unlock methods.

## Features

- **Rich Text Editing**: Create and format notes with a powerful rich text editor.
- **Sticky notes**: Add draggable reminders over each page's writing area.
- **Task Management**: Organize your tasks with to-do lists, deadlines, and reminders.
- **Local encrypted storage**: Notes, nested pages, icons, and attachments stay on your device.
- **Flexible vault access**: Passphrase, optional 4-digit PIN, compatible Windows Hello/device unlock, and opt-in 30-day remembered access.
- **Offline editing**: Unlock, create, search, edit, archive, and restore notes offline.
- **Encrypted backups**: Download a backup and restore it into a new browser profile.
- **Customization**: Customize the appearance and functionality to suit your needs.
- **Installable desktop app**: Install ThinkSpace as a PWA with its own window and app icon.

## Getting Started

Use Node.js 22 and install the locked dependencies:

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000 and choose **Open ThinkSpace**. Create a local
passphrase of at least 12 characters. There is no sign-up or cloud login.
The supplied environment example contains only:

```dotenv
NEXT_PUBLIC_AI_ENABLED=false
```

No Convex, Clerk, Edge Store, or AI keys are required. The former cloud
integrations and public publishing/preview routes have been removed.
This version starts fresh; it does not migrate existing Convex notes.

## Local Storage and Encryption

- The vault is stored in **IndexedDB**, in the user's browser/device, not on
  the deployment server. Changing device, browser profile, domain, protocol,
  or port opens a different vault. There is no automatic cloud sync.
- A passphrase derives a nonextractable **AES-256-GCM** key using
  **PBKDF2-HMAC-SHA-256, 600,000 iterations**, and a random 16-byte salt.
  Each encrypted record uses a fresh 12-byte nonce and authenticated record
  identity. Titles, content, timestamps, icons, and attachment names/types/data
  are encrypted. Record IDs, attachment ownership IDs, counts, and KDF
  parameters are structural metadata and are not encrypted.
- The passphrase is never sent to a server or saved to browser storage.
  By default the nonextractable vault key exists only in memory, and
  reloading/closing the app requires unlocking again. Optional device access
  stores wrapped keys or a browser-held nonextractable key as described below. Use the
  **Lock vault** button to clear decrypted state and attachment object URLs
  from the active app. Only one tab can unlock the vault at a time, preventing
  stale tabs from overwriting changes.
- Uploaded covers and editor attachments are encrypted locally; they are not
  uploaded to a file service. Manually linked external images/files still
  require their remote source and may not be available offline.
- Encryption protects data **at rest**, not against malicious scripts,
  compromised browser extensions, or someone using an already unlocked app.
  Use a strong, unique passphrase and a trusted device.

**There is no password recovery.** Clearing browser/site data, losing the
profile/device, or browser storage eviction can delete notes permanently.
The app requests persistent storage, but the browser may decline.

Download backups regularly from **Settings > Download encrypted backup**.
Backups include encrypted notes and attachments, not the passphrase/key.
To restore, open ThinkSpace in a new browser profile or origin with no existing
vault, select the encrypted backup on the setup screen, and unlock it with its
original passphrase. Import never overwrites an existing vault.

### Additional Unlock Methods

Open **Settings > Security and unlock options** after unlocking your vault.
Select the **PIN** or **Windows Hello** card to open just that method's settings.
The current passphrase is requested inside the selected setup form, not as a
global prerequisite for browsing settings. It is required to enroll, replace,
or remove device unlock methods. Cards show each method's current status.
Remembered access has its own status and revoke control; **Reset device access**
opens a separate passphrase-confirmed reset that never deletes notes.
Existing vaults need no migration or re-encryption.
The Windows Hello enrollment button is disabled until you confirm your current
passphrase and the browser detects a platform authenticator. Its setup panel
explains what is missing. On Windows, configure Windows Hello under
**Windows Settings > Accounts > Sign-in options**, then open ThinkSpace in
Chrome or Edge on Windows. Settings uses a thin, arrow-free scrollbar with
light/dark theme support; wheel, touch, keyboard, and thumb dragging still use
native browser scrolling.

- **4-digit PIN**: Enter and confirm exactly four ASCII digits (including leading
  zeros). The PIN wraps the vault key using PBKDF2 and a device-held,
  nonextractable HMAC secret. Five failed attempts disable PIN access; attempts
  are persisted before decryption and shared across tabs/reloads. A successful
  PIN unlock resets the count. After lockout, unlock with the passphrase or
  device authenticator and set the PIN again using the current passphrase.
  Passphrase unlock by itself does not reset the PIN limit. A PIN is a
  convenience lock, **not equivalent to a strong passphrase**: someone controlling
  the browser profile or running malicious scripts can bypass local attempt
  limits or use its device key. Nonextractability is a Web Crypto restriction,
  not a guarantee of hardware-backed storage or protection of a copied profile.
- **Windows Hello / device unlock**: Uses an origin-bound WebAuthn platform
  credential with required user verification and the **PRF extension**. A
  PRF-derived AES key encrypts the vault key; an ordinary successful
  authentication prompt is not enough to decrypt it. Enrollment may show two
  verification prompts. Browser/platform PRF support is required, in addition
  to Windows Hello or another configured platform authenticator, over HTTPS or
  localhost. Some Windows Hello/browser combinations do not support PRF; in
  those cases enrollment fails explicitly and the passphrase/PIN remain usable.
  It works locally without a login server. Removing the option in ThinkSpace
  does not remove the credential from the OS/browser credential manager.
- **Remember me for 30 days**: Opt in on the unlock screen, using any configured
  method. A nonextractable vault `CryptoKey` and absolute expiration are saved
  in IndexedDB, allowing automatic unlock after reopening until expiry. This
  intentionally removes the unlock prompt for anyone using the same browser
  profile; use it only on a trusted, private device. Expiration is enforced on
  reopening using the device clock, not by a server, and expired credentials
  are removed when the app next opens. An already-open vault stays unlocked
  until you lock it. **Lock vault**, **Forget remembered access**, or
  **Forget all device access** revoke remembered access. Unlocking without
  Remember me also removes any previous remembered credential.

Device unlock records are separate from the vault's encrypted data. **Backups
never contain PIN envelopes/device secrets, platform credentials, or remembered
keys**. Restoring a backup requires its original passphrase; enroll convenience
methods again on the new device. Forgetting all device access leaves the
passphrase-protected vault and notes unchanged.

Notes use URLs such as `/documents#document-id`. Fragment-based navigation stays
on the cached app shell and does not send note IDs or content to the server.

## Sticky Notes

Open a page and choose **Add sticky note** in its toolbar. Type directly into
the yellow note, and drag its top handle with a mouse or touch to reposition it
within the writing area. You can also focus the handle and use arrow keys to
move 10 pixels, or **Shift + arrow keys** to move 50 pixels.

Sticky notes belong to individual pages. Their text and positions are saved
automatically inside the same encrypted document, work offline, and are included
in encrypted backups. Older vaults and backups continue to work without a
migration. Stickies are kept visible inside the writing area on smaller screens;
resizing alone does not overwrite their saved positions.

Use the trash icon on a sticky and confirm to delete it. Archived pages retain
their stickies as read-only; restore the page to edit or move them again.

## Optional AI Features

AI is **disabled by default**, including when the flag is missing. Both the
**Generate with AI** control and its modal are hidden, and direct calls to
`POST /api/ai/generate` return HTTP 404 without contacting an AI provider.

To opt in later, set `NEXT_PUBLIC_AI_ENABLED=true`, configure the server-only
`DEEPSEEK_ENDPOINT` and `DEEPSEEK_API_KEY`, and restart development or rebuild
the production app. The public flag is embedded at build time, so changing only
a deployed runtime variable is not enough. Never prefix API keys with
`NEXT_PUBLIC_`. The current route requests `deepseek/deepseek-chat:free`;
the chosen endpoint must support that model, or the route must be updated.
When enabled, AI sends the entered generation prompt to the configured provider;
local vault operations do not require AI or network access.

## Desktop App (PWA)

Serve ThinkSpace over **HTTPS** (or `localhost` for testing). No app store or
separate desktop build is needed.

- **Chrome / Edge**: Open ThinkSpace and click **Install app** when offered on the
  landing page or in **My Settings > Desktop app**. You can also use the address
  bar's install icon or the browser menu's install option.
- **Safari on macOS Sonoma or later**: Choose **File > Add to Dock**.
- Browsers without PWA installation support can still use the website normally.
  The in-app install button only appears when the browser offers installation.

The installed app opens `/documents` and offers the configured unlock methods
(or opens automatically while remembered access is valid).
The service worker caches only the **public app shell and build assets**;
decrypted notes, attachments, and API responses are never put in Cache Storage.
After **ThinkSpace is ready to use offline** appears, the local workspace can
be unlocked and used without an internet connection.

The service worker is registered only in production to avoid caching development
builds. To test installation and offline use locally, run:

```bash
npm run build
npm start
```

Open http://localhost:3000 in Chrome or Edge, check **DevTools > Application >
Manifest / Service Workers**, install the app, and verify it opens in a standalone
window. Wait for offline readiness, create a note, then switch DevTools to
offline and reload. Unlock with the same passphrase and verify that notes,
editor tools, and local images work. Unknown uncached routes show a reconnect
page with a link back to the local workspace.

`npm run build` generates `public/pwa-assets.js` from the production build.
Always deploy the complete output of that command. The generated list is
gitignored and includes a build-specific cache version. Updates wait until
all app windows are closed to avoid mixing old and new editor chunks.
Updating app-shell caches never clears the encrypted IndexedDB vault.

## Validation

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

Tests cover encryption/tampering, local persistence, lock/unlock, concurrent
edits, tab exclusion, nested page/trash operations, encrypted attachments and
backups, PIN limits, WebAuthn validation/PRF failures, remembered-access expiry
and revocation, AI gating, and offline app-shell caching.

## Dev Container

Install Docker Desktop with WSL integration enabled for Ubuntu and the VS Code Dev Containers extension. Open this repository in VS Code and run **Dev Containers: Reopen in Container**.

The container provides Node.js 22, Git, GitHub CLI, ESLint and Tailwind CSS extensions, and installs the locked dependencies with `npm ci`. Port 3000 is forwarded to the host.

Copy `.env.example` to `.env.local` (ignored by Git), then start Next.js:

```bash
npm run dev
```

Open http://localhost:3000. No separate database/backend process is needed.

## Dev Container GitHub Authentication

Never put a GitHub token in a remote URL, this configuration, or a tracked file. Revoke any token shared in chat and create a replacement, preferably a fine-grained token restricted to this repository with **Contents: Read and write** permission.

The container forwards `GH_TOKEN` from the host environment to VS Code terminals and processes. GitHub CLI uses it directly, and startup checks the authenticated account. Container environment variables configure HTTPS Git authentication through GitHub CLI for `github.com`. They reset inherited credential helpers, including repository-local caches, before selecting GitHub CLI. This applies to all GitHub repositories used in the container; token permissions determine which repositories are accessible.

Authentication and commit authorship are separate: a token does not select the name or email recorded in a commit. The container uses **Mohammed Yasser &lt;mohammedyasserattwa@gmail.com&gt;** for future commits. Both the identity and credential-helper overrides use Git's `GIT_CONFIG_COUNT` / `GIT_CONFIG_KEY_*` / `GIT_CONFIG_VALUE_*` environment configuration, which takes precedence over file-based Git settings. They apply to VS Code processes and terminals inside this container without changing Windows/WSL Git configuration or repository-local settings. Existing commits are not rewritten.

On the **host**, securely enter the replacement token without putting it in shell history (Bash):

```bash
read -rsp 'GitHub token: ' GH_TOKEN
printf '\n'
export GH_TOKEN
code .
```

Fully quit any existing VS Code instances first so the new process inherits the exported variable. For a WSL-hosted container, run these commands in the WSL host terminal. Run **Dev Containers: Rebuild Container** after applying this configuration.

Inside the rebuilt container, verify authentication without printing the token:

```bash
gh api user --jq .login
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
git ls-remote origin HEAD
```

Git token authentication requires an HTTPS GitHub remote; SSH remotes use SSH credentials instead. The container's environment-based helper overrides repository-local credential helpers; there is no need to remove them or change authentication on the host. A successful `git ls-remote` against a public repository alone does not prove token authentication; check that `gh api user` reports the intended account too.

If `GH_TOKEN` is missing, startup prints a warning. The GitHub CLI credential helper remains selected rather than falling back to the host's Git credential helpers; GitHub CLI needs the token or its own existing login to authenticate. An invalid token causes the startup account check to fail. The token is not stored in the repository or image, but it is available to processes running in the container. Re-enter it on the host after restarting your host shell, and reopen the container after changing it. Never add it to `.env.local`, the devcontainer configuration, or shell startup files.
