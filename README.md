# Secret Santa, Sorted — Zero-Leak Blind Draw on AWS

**Team `WinterDaemon` (`A3EWW7`)** · Solo build by **Ammar Mulla (`@ammarcraft`)** · **Winter Hacks (Dec 17–20, 2026)** · Region: `ap-south-1`

| Quick Judge Links | Details |
| :--- | :--- |
| **Live App** | https://secret-santa-sorted.amplify.app |
| **Demo Video (< 3 min)** | https://youtu.be/pu08ykUdwvg |
| **Instant Judge Room** | `DEMO-26` — no login required; click **Launch Live Demo (6 Friends)** or **Festive Game (Guess Santa)** |
| **Team & Stack** | `WinterDaemon` (`A3EWW7`) · `@ammarcraft` · Next.js App Router + AWS SAM · `ap-south-1` |

[![Secret Santa, Sorted hero in Evergreen Pine theme](docs/screenshots/landing-evergreen.jpg.png)](https://youtu.be/pu08ykUdwvg)

## Problem & Winter Use Case

Organizing a Secret Santa exchange across hostels, campuses, and remote cities usually falls apart in group chats: the organizer sees every pairing, couples or roommates accidentally draw each other, wishlists scatter across apps, and one late dropout ruins the whole circle.

**Secret Santa, Sorted** fixes this with a strict blind-organizer workflow:
- Shared **INR budgets** (`₹300 Hostel`, `₹500 Campus`, `₹1,000 Remote`, or custom) with an optional **`₹100` remote shipping buffer**.
- Mutual or one-way **exclusions** (`Roommates`, `Couples`, `Last Year`) with live conflict diagnostics.
- **Platform-agnostic wishlists** (any store URL + INR estimate) and **Vibe Check** fallback tags.
- **O(1) dropout splicing** so late dropouts repair cleanly without re-running pairs or exposing who drew whom.

## Demo Video

**Watch the full walkthrough (< 3 min):** https://youtu.be/pu08ykUdwvg

[![Watch Demo Video](docs/screenshots/landing-evergreen.jpg.png)](https://youtu.be/pu08ykUdwvg)

**Walkthrough highlights:**
- **`DEMO-26` Blind Organizer & Masked Cycle Graph:** Exclusion matrix, conflict diagnostics, Hamiltonian cycle topology (`P1..P6`), and O(1) dropout repair.
- **Participant View & Candy Coins:** Ice-sealed giftee unwrap, progress tracker, anonymous Whisper Q&A, free 3-clue *Guess Your Santa*, and `+1 Heart` Mystery Lifeline gifting.
- **Optional Cognito Lock (`/room/AGENT`):** Logged-out organizer lock state, owner JWT enforcement, and protected room controls.
- **AWS Console Tour:** Live walkthrough of **AWS Amplify**, **Amazon Cognito**, **AWS Lambda**, and **Amazon DynamoDB** in `ap-south-1`.

## Screenshots Gallery

### Core Experience

| View | Preview |
| :--- | :--- |
| **Blind Organizer View**<br/>Visual Exclusion Matrix, INR budget presets, conflict diagnostics, and zero-leak Blind Audit Timeline. | ![Blind Organizer View](docs/screenshots/blind-organizer.jpg.png) |
| **Masked Cycle Graph**<br/>Shuffled `P1..Pn` labels with loop breakdown (`Single Hamiltonian Cycle` or multi-loop cover) and repaired-edge highlights. | ![Masked Cycle Graph](docs/screenshots/masked-cycle-graph.jpg.png) |
| **Participant View**<br/>Ice-sealed giftee unwrap, gift progress tracker, anonymous Whisper Q&A, Vibe Check quiz, and wishlist. | ![Participant View](docs/screenshots/participant-view.jpg.png) |
| **Candy Coins Economy**<br/>Portaled popover displaying starter balance and one-time server-side quest rewards (`+25`, `+15`, `+30`, `+10`). | ![Candy Coins Economy Popover](docs/screenshots/candy-coins-dropdown.jpg.png) |
| **Guess Your Santa & Support Circle**<br/>Free-to-unlock 3-clue mini-game, anonymous `Gift +1 Heart` Mystery Lifeline, and Accuracy Leaderboard. | ![Guess Your Santa and Support Circle](docs/screenshots/guess-santa-lifeline.jpg.png) |
| **Optional Cognito Lock & Conflict Diagnostics**<br/>Locked organizer controls when signed out of the owner account, alongside proactive rule conflict explanations. | ![Cognito Protected Room and Conflict Diagnostics](docs/screenshots/cognito-protected-conflict.jpg.png) |

### Four Festive Themes

| Evergreen Pine | Crimson Frost (Default) |
| :---: | :---: |
| ![Evergreen Pine Theme](docs/screenshots/landing-evergreen.jpg.png) | ![Crimson Frost Theme](docs/screenshots/landing-crimson.jpg.png) |
| **Midnight Chalet** | **Glacier Frost** |
| ![Midnight Chalet Theme](docs/screenshots/landing-midnight.jpg.png) | ![Glacier Frost Theme](docs/screenshots/landing-glacier.jpg.png) |

## Key Features

- **Zero-Leak Blind Draw Solver:** Prefers a Single Hamiltonian Cycle for clean O(1) dropout splicing (`giver -> dropped -> receiver` becomes `giver -> receiver`) and falls back to minimum-perturbation local repair (multi-cycle derangement cover) when exclusions block a single cycle. Raw pairings never reach the organizer view.
- **Constraint Conflict Diagnostics:** Flags `0`-match participants by name, catches mathematical deadlocks (such as mutual blocks in an `N = 3` room or `< 3` active seats), and provides 1-click inline rule removal or mutual-to-one-way conversion.
- **Dynamic Room Capacity (`3–24` Players):** Enforced consistently across the UI picker, solver, and DynamoDB room records (`DEMO-26` stays seeded with 6 friends).
- **Festive Gameplay:** Ice-shatter giftee reveal, gift progress tracker (`Claimed -> Ordered -> Shipped -> Under the Tree`), anonymous Whisper Q&A, 3-pick Vibe Check quiz, and free-to-unlock 3-clue **Guess Your Santa** with an accuracy leaderboard.
- **Candy Coins & Anonymous Heart Gifting:** Server-side integer-only economy (`60` starting coins; one-time `+25` wishlist, `+15` vibe, `+30` 3 clues, `+10` whisper = `140` max earnable). Spending `50` Candy Coins sends an anonymous `+1 Heart` Mystery Lifeline to another active, unsolved player (hearts clamped `0–3`, max `2` sent/received per player, `1` per pair, DynamoDB optimistic `version` locking).
- **Optional Amazon Cognito Organizer Lock:** `DEMO-26`, public rooms, and invited friends remain 100% login-free. Organizers can optionally sign up/in with email OTP verification, set/edit their Display Name (`name` claim), lock organizer mutations (`Run Draw`, `Dropout`, `Exclusions`, budget updates) to their Cognito `sub`, and browse `My Protected Rooms` via `GET /my-rooms`.
- **Interactive Snow Physics & Theme Engine:** Per-card `SnowLedgeCap` drifts with cursor/touch brushing, ambient moving aurora glow, 4 theme presets (`crimson-frost`, `evergreen-pine`, `midnight-chalet`, `glacier-frost`), themed scrollbars, and independent `Snow: ON/OFF` + zero-asset Web Audio `Sound: OFF/ON` toggles.

## Architecture

```mermaid
flowchart TB
  subgraph FE["Frontend — AWS Amplify · Next.js App Router (ap-south-1)"]
    UI["Frosted Glass UI, 4 Themes, SnowLedgeCap, Cycle Graph & Candy Coins"]
    CognitoSDK["src/lib/cognito.ts · Cognito Identity Provider Client (Optional)"]
    Adapter["src/lib/api.ts · Blind Projection Adapter"]
    LocalFB["localStorage Fallback & Local Solver (when API URL unset)"]
    UI --> Adapter
    UI --> CognitoSDK
    Adapter -->|NEXT_PUBLIC_API_URL unset| LocalFB
  end

  subgraph Auth["Optional Auth — Amazon Cognito"]
    UserPool["SecretSantaUserPool · Email OTP, Display Name, Password & Refresh Flows"]
  end

  CognitoSDK -. "Sign up, verify, sign in & refresh" .-> UserPool

  subgraph API["API & Compute — AWS SAM · API Gateway HTTP API + Lambda Node.js 20"]
    APIGW["SecretSantaHttpApi · HTTP API v2 (prod · CORS Content-Type & Authorization)"]
    JWT["aws/handlers/auth.mjs · aws-jwt-verify (optional public, required locked/my-rooms)"]
    Lambdas["15 Lambda Handlers · Solver, O(1) Dropout Splice, Candy Coins & Heart Gifting"]
    APIGW --> JWT --> Lambdas
  end

  Adapter -->|"NEXT_PUBLIC_API_URL set (+ Bearer idToken when signed in)"| APIGW
  JWT -. "Verify ID token" .-> UserPool

  subgraph Data["Data & Observability"]
    DDB[("Amazon DynamoDB Single-Table<br/>PK=ROOM#CODE SK=METADATA (version lock, 60d TTL)<br/>PK=USER#SUB SK=ROOM#CODE (protected index)")]
    CW["Amazon CloudWatch Logs · Structured Lambda execution & error telemetry"]
  end

  Lambdas -->|"removeUndefinedValues: true"| DDB
  Lambdas --> CW
```

### AWS Services & HTTP API Routes (`aws/template.yaml`)

| AWS Service | Resource / Role |
| :--- | :--- |
| **AWS Amplify** | Builds and hosts the Next.js App Router frontend (`secret-santa-sorted.amplify.app`). |
| **Amazon Cognito** | `SecretSantaUserPool` & `SecretSantaUserPoolClient` for optional organizer sign-up, email OTP, Display Name (`name`), and JWT sessions. |
| **API Gateway (HTTP API v2)** | `SecretSantaHttpApi` (`prod` stage) exposing 18 routes with CORS (`Content-Type`, `Authorization`). |
| **AWS Lambda (Node.js 20 ARM64)** | 15 handlers (`aws/handlers/*.mjs`) running constrained draw, dropout repair, blind projection, Coin rewards, and JWT checks. |
| **Amazon DynamoDB** | `SecretSantaTable` (`PAY_PER_REQUEST`, 60-day TTL) single-table storing `ROOM#<code>` state (`version` optimistic lock) and `USER#<sub>` protected index. |
| **AWS SAM & CloudWatch Logs** | Infrastructure-as-code deployment (`aws/template.yaml`) and automatic structured Lambda logging. |

| HTTP Route | Lambda Handler | Auth Model |
| :--- | :--- | :--- |
| `POST /rooms` | `CreateRoomFunction` (`create-room.mjs`) | Optional (`401` if `organizerProtected: true` without valid Bearer JWT) |
| `POST /rooms/{code}/join` | `JoinRoomFunction` (`join-room.mjs`) | Public (`maxPlayers` `3–24` enforced) |
| `GET /rooms/{code}/blind` | `BlindRoomViewFunction` (`blind-room-view.mjs`) | Public (returns `isOwner` if token matches `ownerSub`) |
| `PUT /rooms/{code}/budget` | `RoomSettingsFunction` (`room-settings.mjs`) | Owner JWT required when `organizerProtected` (`401`/`403`) |
| `POST /rooms/{code}/exclusions` | `RoomSettingsFunction` (`room-settings.mjs`) | Owner JWT required when `organizerProtected` (`401`/`403`) |
| `DELETE /rooms/{code}/exclusions/{ruleId}` | `RoomSettingsFunction` (`room-settings.mjs`) | Owner JWT required when `organizerProtected` (`401`/`403`) |
| `POST /rooms/{code}/draw` | `RunDrawFunction` (`run-draw.mjs`) | Owner JWT required when `organizerProtected` (`401`/`403`) |
| `POST /rooms/{code}/dropout` | `DropoutRepairFunction` (`dropout-repair.mjs`) | Owner JWT required when `organizerProtected` (`401`/`403`) |
| `GET /rooms/{code}/self/{participantId}` | `RevealSelfFunction` (`reveal-self.mjs`) | Public (room code + participant ID) |
| `POST /rooms/{code}/reveal` | `RevealSelfFunction` (`reveal-self.mjs`) | Public (room code + participant ID) |
| `PUT /rooms/{code}/wishlist` | `SaveWishlistFunction` (`save-wishlist.mjs`) | Public (grants one-time `+25` Candy Coins server-side) |
| `PUT /rooms/{code}/vibe` | `SaveVibeFunction` (`save-vibe.mjs`) | Public (grants one-time `+15` Candy Coins server-side) |
| `PUT /rooms/{code}/clues` | `SaveCluesFunction` (`save-clues.mjs`) | Public (grants one-time `+30` Candy Coins server-side) |
| `POST /rooms/{code}/whisper` | `WhisperQaFunction` (`whisper-qa.mjs`) | Public (grants one-time `+10` Candy Coins server-side) |
| `PUT /rooms/{code}/gift-status` | `UpdateGiftStatusFunction` (`update-gift-status.mjs`) | Public |
| `POST /rooms/{code}/guess-santa` | `GuessSantaFunction` (`guess-santa.mjs`) | Public (unlock clues or submit guess) |
| `POST /rooms/{code}/gift-heart` | `GiftHeartFunction` (`gift-heart.mjs`) | Public (`version` optimistic locking + strict wallet/cap checks) |
| `GET /my-rooms` | `MyRoomsFunction` (`my-rooms.mjs`) | Cognito Bearer JWT strictly required (`401` if missing/invalid) |

## How to Run & Verification

### Environment Variables (`.env.local` or Amplify Environment Variables)

```env
NEXT_PUBLIC_API_URL=
NEXT_PUBLIC_COGNITO_USER_POOL_ID=
NEXT_PUBLIC_COGNITO_CLIENT_ID=
NEXT_PUBLIC_AWS_REGION=ap-south-1
```

> Leaving `NEXT_PUBLIC_API_URL` blank runs the app locally against `localStorage` fallback. Leaving the Cognito variables blank hides the optional Organizer Sign-In UI without affecting public rooms or `DEMO-26`.

### Local Development & Checks (Windows PowerShell — separate commands)

```powershell
npm install
npm run dev
```

```powershell
npm test
npx tsc --noEmit
npm run lint
npm run build
```

Verified automated suite: **28 tests passed across 3 files** (`tests/economy.test.ts`, `tests/solver.test.ts`, `tests/auth.test.ts`).

### AWS SAM Backend Deployment (`ap-south-1`)

```powershell
cd aws/handlers
npm install --omit=dev
cd ..
sam build
sam deploy --region ap-south-1
```

## Design Trade-offs & Known Limitations

- **Login-Free Demo & Friend Joining:** `DEMO-26`, **Festive Game (Guess Santa)**, and invited participant flows intentionally require only a room code so judges and friends can join immediately with zero sign-up friction.
- **Optional Organizer Auth:** Cognito protection locks organizer-only mutations (`Run Draw`, `Dropout`, `Exclusions`, budget updates) to the creator's verified Cognito `sub` when enabled, rather than gating casual rooms behind an account wall.
- **Demo Participant Switcher Scope:** Because invited friends join without individual Cognito accounts, participant views inside a room rely on room-code access and bounded server-side validation (optimistic locking and one-time reward flags); per-participant Cognito invites are the natural production hardening step.

## AI Tools & Open-Source Credits Disclosure

- **AI Tools Used:** **Google Gemini** and **Antigravity** (used for planning, code generation, AWS debugging, and documentation).
- **Open-Source Packages (`package.json` & `aws/handlers/package.json`):**
  - Frontend: `next`, `react`, `react-dom`, `@aws-sdk/client-cognito-identity-provider`, `lucide-react`, `tailwindcss`, `@tailwindcss/postcss`, `typescript`, `vitest`, `eslint`, `eslint-config-next`.
  - Backend Lambdas: `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, `aws-jwt-verify`.
