This is a web application similar to Notion, designed to help you organize your thoughts, tasks, and projects in one place.

## Features

- **Rich Text Editing**: Create and format notes with a powerful rich text editor.
- **Task Management**: Organize your tasks with to-do lists, deadlines, and reminders.
- **Database Integration**: Create and manage databases to store structured information.
- **Collaboration**: Share your notes and projects with others and collaborate in real-time.
- **Customization**: Customize the appearance and functionality to suit your needs.

## Dev Container

Install Docker Desktop with WSL integration enabled for Ubuntu and the VS Code Dev Containers extension. Open this repository in VS Code and run **Dev Containers: Reopen in Container**.

The container provides Node.js 22, Git, GitHub CLI, ESLint and Tailwind CSS extensions, and installs the locked dependencies with `npm ci`. Port 3000 is forwarded to the host.

Configure the application's service credentials in `.env.local` (ignored by Git), then start Next.js:

```bash
npm run dev
```

Open http://localhost:3000. Run `npx convex dev` in a separate terminal when developing against Convex.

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
