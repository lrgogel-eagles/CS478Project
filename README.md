# Campaign Keeper

A web app for running tabletop RPG campaigns. Characters, quests, NPCs, session notes, and a calendar for scheduling the next game night, with role-based views.

Team 6 - CS478 Software Development, USI, Fall 2026

- Cooper Clark (team lead)
- Yingjing Yang
- Landen Gogel

## Stack

React with TypeScript and Bootstrap on the front end, Node.js with Express on the back end, PostgreSQL for data, Jest and Vitest for tests, Socket.IO for live updates. The dice use three.js models served from `server/public/dice-models`.

## Setup

You need Node 20 or newer and PostgreSQL (we use 18).

1. Make an empty database, for example `createdb campaign_keeper`.
2. Set these before starting the server:
   - `DATABASE_URL`, like `postgres://postgres:yourpassword@localhost:5432/campaign_keeper`
   - `JWT_SECRET`, any long random string
   - `PORT` if you don't want 3000
3. From the project root:

```
npm run install:all
npm run db:migrate --prefix server
npm run build
npm start
```

Open http://localhost:3000. The server also prints its address on your local network so other people at the table can join from their own laptops.

## Demo data

To fill an empty database with sample accounts, run this after `db:migrate`:

```
npm run db:seed --prefix server
```

It adds a campaign called The Sunken Keep (invite code `KEEP42`) and three accounts, all with the password `demo1234`:

- `gm@example.com`, the GM
- `thorne@example.com`, a player
- `pip@example.com`, a player

The seed refuses to run if the database already has users.

There's a second, larger demo campaign, The Shattered Crown. Log in, then use "Restore a saved campaign" on the campaigns page with `demo-campaigns/The-Shattered-Crown.campaign.json`. Characters can be imported from `demo-characters`.

## Working on the client

Run the server as above, then `npm run dev` from the root. Vite serves the client at http://localhost:5173 and forwards `/api`, `/socket.io` and `/dice-models` to port 3000.

## Tests

```
npm run test:client
npm run test:server
```

The server tests need `DATABASE_URL` pointing at a separate test database, because they clear it before each test.

## Jenkins

The Jenkinsfile builds both halves, runs both test suites, then deploys to `%LOCALAPPDATA%\CampaignKeeper-Jenkins-3100` and starts the server on port 3100. It needs two secret text credentials:

- `campaign-keeper-test-db`: the test database URL
- `campaign-keeper-db`: the database URL for the deployed app

The deploy makes its own JWT secret the first time and keeps it in the deploy folder so logins survive a redeploy.

## Docs

The [project proposal](https://github.com/lrgogel-eagles/CS478Project/wiki) lives on the wiki, along with the API routes, design notes and weekly progress.
