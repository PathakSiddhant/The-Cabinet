<div align="center">

# The Cabinet

**A little office on your computer where your personal AI agents work, and you can watch them do it.**

Every agent is a *minister* with a portfolio, a desk, a personality and a set of house rules.
You hand them work, they get on with it, and the whole office lights up under the real sky outside your window.

![The Cabinet office at midday](docs/office.webp)

</div>

## Meet the first minister

**Balthazar, Minister of Outreach.** A common myna with a brass monocle. Mynas copy voices for fun; he does it for a living.

Give him a company and the people you want to reach. He will:

1. **Check the ledger** so you never write to the same company twice.
2. **Research** the company on the web: what they build, how big they are, what they care about.
3. **Pick the right play** from *your* playbook, based on the kind of company it is.
4. **Write the email in your voice**, learned from the outreach you already sent.
5. **Review it** against your rules: right recipients, no buzzwords, no invented facts, sensible length.
6. **File it as a Gmail draft** with your resume attached and your label applied.

Then he waits. **He never sends anything.** You read the draft, and you press send, in Gmail or in the Cabinet after a confirmation.

<p align="center"><img src="docs/minister-card.webp" alt="Balthazar's minister card" width="900"></p>

## How it works

- **The thinking runs on your Claude subscription.** Ministers call [Claude Code](https://claude.com/claude-code) in headless mode (`claude -p`) with a short, task-specific system prompt, a fixed tool list and a JSON schema for the answer. No API key, no per-call billing, and your own `CLAUDE.md` files are not loaded into their context.
- **Gmail through the official API.** You create your own OAuth client in Google Cloud, so the only app with access to your mail is the one on your machine. Balthazar asks for `gmail.modify`, which covers reading, drafting and labelling.
- **Everything lives locally.** Runs, events, the ledger and drafts sit in a SQLite file inside `data/`. The server listens on `127.0.0.1` only and rejects requests from other origins.
- **It is quiet until you give it work.** Nothing runs on a schedule except a light check every ten minutes that notices drafts you sent or deleted in Gmail yourself.

## Quick start

You need **Node 22.13 or newer** and **Claude Code**, installed and signed in (run `claude` once).

```bash
git clone https://github.com/PathakSiddhant/The-Cabinet.git
cd The-Cabinet
npm install
npm run setup     # creates data/ and tells you what is missing
npm run dev       # the office with hot reload on http://localhost:4748
```

The first start copies blank templates into `data/agents/balthazar/`. Make them yours:

| File | What to put there |
| --- | --- |
| `profile.json` | Your name, signature, the Gmail label to use, banned phrases, word limits |
| `playbook.md` | Your outreach templates and when to use each one. The example explains the format |
| `resume.pdf` | The resume to attach to every draft |

### Keeping it running

`npm run serve` runs the Cabinet on **http://localhost:4747** under a small supervisor: it builds the office if needed, restarts the server if it ever stops, and logs to `data/runtime/cabinet.log`.

On Windows, `npm run autostart:install` adds a "The Cabinet" shortcut to your Startup folder so it starts with Windows, hidden, and starts it right away. `npm run stop` stops it; `npm run autostart:remove` stops it and removes the shortcut.

`npm run dev` can run at the same time: its API uses port 4749 and leaves the housekeeping (recovering interrupted runs, syncing drafts with Gmail) to the always-on Cabinet.

### Connecting Gmail

Open **Settings** (the gear in the top right) and follow the three steps. In short:

1. In [Google Cloud](https://console.cloud.google.com), create a project, turn on the **Gmail API**, set up the **consent screen** as External and add yourself as a test user.
2. Create an **OAuth client** of type **Desktop app**, download its JSON, and drop it into Settings.
3. Click **Connect Gmail** and sign in with the account you send outreach from.

> While the consent screen is in *Testing*, Google expires the sign-in after seven days and you click Connect again. Publishing the app (it stays private to you) removes that limit.

Then open **Study** and let Balthazar read the outreach you already sent. It is read only. He writes himself a style guide and fills the ledger with every company you have written to.

## Using the office

<p align="center"><img src="docs/brief.webp" alt="Giving Balthazar a brief" width="900"></p>

| Do this | To |
| --- | --- |
| **Drag** the floor | Pan around |
| **Right-drag** | Rotate the view |
| **Scroll** | Zoom in towards the pointer |
| **Double-click** anywhere | Glide there |
| **Arrow keys** | Pan |
| **Click** a minister | Open their card |
| **Drag** a minister | Pick them up and put them somewhere else. They hang out there while idle |
| **N** | New brief |
| **R D L S** | Runs, Drafts, Ledger, Study |
| **The sky dial** | Scrub through the day and watch the office relight |

The light follows the actual sun at your location: dawn, golden hour, blue hour, night, the small hours. The lamps come on when it gets dark outside, and the interface switches between its day and night themes with the sky. Add `?t=19:10` to the URL to preview any time of day.

## What is private and what is not

Everything personal stays in `data/`, which is git-ignored:

```
data/
├── cabinet.db                 runs, events, ledger, drafts
├── secrets/                   your Google client and sign-in token
└── agents/balthazar/
    ├── profile.json           your details and rules
    ├── playbook.md            your templates
    ├── style-guide.md         what he learned from your sent mail
    └── resume.pdf
```

The repository only carries the blank examples in `server/src/agents/balthazar/examples/`. Fork it, fill in your own `data/`, and you have your own Cabinet.

## Inside

```
server/                 Express 5 + TypeScript, run with tsx
  src/core/             run engine and queues, event bus (SSE), SQLite, the Claude caller
  src/integrations/     Google OAuth, Gmail, MIME
  src/agents/balthazar/ pipeline, prompts, schemas, quality checks, ledger, study
web/                    Vite + React 19 + Tailwind 4
  src/scene/            the office in React Three Fiber: building, furniture, sky light, characters
  src/components/       top bar, dock, panels, minister card, settings
  src/lib/              live store, API client, sky engine (sun position and day phases)
scripts/                dev runner, setup check, portrait helpers
```

Built with React Three Fiber and drei, Motion, Solar icons, Microsoft Fluent Emoji, Iconify logos, Sonner, Number Flow, and Geist with Bricolage Grotesque for type.

## Adding a minister

A minister is a server module plus a character.

1. **Server.** Create `server/src/agents/<id>/index.ts` that exports an `AgentModule`: a manifest (name, portfolio, persona, palette, room, stations, stages), its routes, a readiness checklist and some stats. Register it in `server/src/index.ts`. Run work through `createRun` and `enqueue` so it shows up live in the office, and call `callClaude` for the thinking.
2. **Character.** Add a component in `web/src/scene/` and place it in `Office.tsx`. Every minister should look different and come from a different source: hand-built primitives, a glTF model, a sprite, anything you like.
3. **Card.** Put a portrait at `web/public/agents/<id>.webp`. If the persona uses an icon key the registry does not know yet, add it to `web/src/components/icons.tsx`.

## Scripts

| Command | Does |
| --- | --- |
| `npm run dev` | Office with hot reload on 4748 (API on 4749) |
| `npm run setup` | First-run check |
| `npm run serve` | Keep the Cabinet running on 4747, restarting it if it stops |
| `npm run autostart:install` | Windows: start with Windows (and now) |
| `npm run stop` / `autostart:remove` | Windows: stop it / stop and remove autostart |
| `npm run build` | Build the office for production |
| `npm start` | Serve everything from one port (4747), no supervisor |
| `npm run typecheck` | Type-check server and web |

## License

[MIT](LICENSE)
