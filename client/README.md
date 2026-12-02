# Campaign Keeper Client

React and TypeScript frontend for Campaign Keeper.

## Development

Start the backend separately (see the main README), then run:

```powershell
cd client
npm install
npm run dev
```

Open http://localhost:5173. The development server forwards `/api`, `/socket.io` and `/dice-models` to http://localhost:3000.

## Build and tests

```powershell
npm run build
npm test
```

## Layout

- `src/api/client.ts` has the fetch wrapper and the login, campaign and dice calls. The login token is kept in session storage and sent as a Bearer header.
- `src/api/campaign.ts` loads everything a campaign page needs.
- `src/api/live.ts` joins the campaign over Socket.IO and reloads when someone else changes something.
- `src/pages/workspace` has the campaign tabs: overview, characters, quests, NPCs, notes, events and the live session dice.
- `src/dice` draws the 3D dice with three.js.

The application includes account pages, campaign management, a campaign workspace, and a dice roller.
