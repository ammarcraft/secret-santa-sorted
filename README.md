# Secret Santa, Sorted

Zero-leak Secret Santa exchange with constrained Hamiltonian matching, O(1) dropout cycle repair, frosted winter glass UI, and serverless AWS SAM backend.

## Highlights

- **Constrained Derangement Solver (`src/lib/solver.ts`):** Prefers single Hamiltonian cycles for clean O(1) splicing (`giver -> dropped -> receiver` becomes `giver -> receiver`), falls back to minimum-perturbation local repair via min-cost max-flow when an exclusion blocks the splice, and pinpoints bottlenecks with Hall's Marriage Theorem diagnostics instead of throwing.
- **Strict Blind Organizer Projection (`src/lib/api.ts`):** Organizers control INR budgets, shipping buffers, and mutual/one-way exclusions without ever receiving raw `giver -> receiver` mappings.
- **Masked Cycle Graph:** Interactive SVG topology using per-draw shuffled `P1..Pn` aliases, highlighting only newly repaired edges after a dropout (`1 changed · 4 unaffected`).
- **Festive Game Mechanics:** Vibe Check mini-quiz, platform-agnostic wishlist, ice-shatter unwrap reveal, anonymous Whisper Q&A, Gift Progress Tracker, and "Guess Your Santa" 3-clue mini-game with accuracy leaderboard.
- **Centralized Theme Engine (`src/lib/themes.ts`) & Interactive Snow Canvas (`src/components/SnowCanvas.tsx`):** 4 presets (`crimson-frost` default, `midnight-chalet`, `evergreen-pine`, `glacier-frost`), cursor breeze scatter & melt-ring canvas, `Snow: ON/OFF`, and zero-asset Web Audio API chimes (`Sound: OFF/ON`).

## Architecture

```mermaid
flowchart LR
  UI["Next.js App Router + Tailwind + CSS Themes"] --> Adapter["src/lib/api.ts (Blind Projection Adapter)"]
  Adapter -->|"NEXT_PUBLIC_API_URL unset"| Local["localStorage + In-Memory + Solver"]
  Adapter -->|"NEXT_PUBLIC_API_URL set"| APIGW["AWS HTTP API Gateway"]
  APIGW --> Lambda["Lambda Node.js 20 Handlers (aws/handlers/*.mjs)"]
  Lambda --> Solver["Constrained Solver & Dropout Repair"]
  Lambda --> DDB["DynamoDB Single-Table (PK=ROOM#CODE, SK=METADATA)"]
```

## Local Development

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`.

## Verification

```powershell
npm test
npx tsc --noEmit
npm run lint
npm run build
```

## AWS SAM Deployment

The serverless backend lives under `aws/template.yaml` and `aws/handlers/` (HTTP API Gateway + Node.js 20 ARM64 Lambdas + DynamoDB PAY_PER_REQUEST single-table).

```powershell
cd aws/handlers
npm install --omit=dev
cd ..
sam build
sam deploy --guided --region ap-south-1
```

After deployment, copy the `ApiUrl` CloudFormation output into `.env.local`:

```env
NEXT_PUBLIC_API_URL=https://<api-id>.execute-api.ap-south-1.amazonaws.com/prod
```
