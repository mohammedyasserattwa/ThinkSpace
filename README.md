This is a web application similar to Notion, designed to help you organize your thoughts, tasks, and projects in one place.

## Features

- **Rich Text Editing**: Create and format notes with a powerful rich text editor.
- **Task Management**: Organize your tasks with to-do lists, deadlines, and reminders.
- **Database Integration**: Create and manage databases to store structured information.
- **Collaboration**: Share your notes and projects with others and collaborate in real-time.
- **Customization**: Customize the appearance and functionality to suit your needs.

## Dev Container

Install Docker Desktop with WSL integration enabled for Ubuntu and the VS Code Dev Containers extension. Open this repository in VS Code and run **Dev Containers: Reopen in Container**.

The container provides Node.js 22, Git, ESLint and Tailwind CSS extensions, and installs the locked dependencies with `npm ci`. Port 3000 is forwarded to the host.

Configure the application's service credentials in `.env.local` (ignored by Git), then start Next.js:

```bash
npm run dev
```

Open http://localhost:3000. Run `npx convex dev` in a separate terminal when developing against Convex.

## Project-Local GitHub Authentication

Never put a GitHub token in a remote URL, this configuration, or a tracked file. Revoke any token shared in chat and create a replacement, preferably a fine-grained token restricted to this repository with **Contents: Read and write** permission.

To keep HTTPS authentication scoped to this repository and cache credentials only in memory for eight hours, run these commands from the repository's terminal:

```bash
git config --local credential.https://github.com.useHttpPath true
git config --local --replace-all credential.https://github.com.helper ""
git config --local --add credential.https://github.com.helper "cache --timeout=28800"
git push
```

At the prompts, enter your GitHub username and paste the replacement token directly into the password prompt. Do not enter the token as a shell command. These settings live in the untracked Git configuration, not the devcontainer image. Run `git push` inside the container to populate its in-memory cache; credentials expire after eight hours or when the cache process stops, including when the container stops. This requires an HTTPS GitHub remote.




