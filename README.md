# Secret Santa, Sorted — Zero-Leak Blind Draw on AWS

**Team WinterDaemon (`A3EWW7`)** · Solo build by **Ammar Mulla (`@ammarcraft`)** · **Winter Hacks (Dec 17–20, 2026)** · Region: `ap-south-1`

- **Live App:** https://secret-santa-sorted.amplify.app
- **Instant Judge Room:** `DEMO-26` (zero login required — click **Launch Live Demo (6 Friends)** or **Festive Game (Guess Santa)** on the home page)

![Secret Santa, Sorted hero in Evergreen Pine theme](docs/screenshots/landing-evergreen.jpg.png)

---

## Problem & Winter Use Case

Organizing a Secret Santa exchange across hostels, college campuses, and remote cities usually breaks down in group chats: organizers see who drew whom (spoiling the surprise), couples or roommates accidentally match each other, wishlist links are scattered across platforms, and a single late dropout forces an entire re-draw.

**Secret Santa, Sorted** solves this with a strict blind-organizer architecture:
- Set shared **INR budgets** (`₹300 Hostel`, `₹500 Campus`, `₹1,000 Remote`, or custom) with an optional **`₹100` remote shipping buffer**.
- Define mutual or one-way **exclusions** (`Roommates`, `Couples`, `Last Year`) with live feasibility conflict diagnostics.
- Add **platform-agnostic wishlists** (any store URL + INR estimate) and **Vibe Check** fallback tags.
- Handle **late dropouts** cleanly via O(1) cycle splicing without regenerating pairs or exposing assignments to the organizer.

---

## Screenshots Gallery

### Core Experience

| View | Preview |
| :--- | :--- |
| **Blind Organizer View**<br/>Visual Exclusion Matrix, INR budget controls, conflict diagnostics, and zero-leak Blind Audit Timeline. | ![Blind Organizer View](docs/screenshots/blind-organizer.jpg.png) |
| **Masked Cycle Graph**<br/>Shuffled `P1..Pn` labels with cycle breakdown (`Single Hamiltonian Cycle` or multi-loop cover) and repaired-edge highlights. | ![Masked Cycle Graph](docs/screenshots/masked-cycle-graph.jpg.png) |
| **Participant View**<br/>Ice-sealed giftee unwrap, progress tracker, anonymous Whisper Q&A, Vibe Check quiz, and wishlist. | ![Participant View](docs/screenshots/participant-view.jpg.png) |
| **Candy Coins Economy**<br/>Portaled dropdown showing starter balance and one-time server-side quest rewards (`+25`, `+15`, `+30`, `+10`). | ![Candy Coins Economy Popover](docs/screenshots/candy-coins-dropdown.jpg.png) |
| **Guess Your Santa & Support Circle**<br/>3-clue mini-game (always free to unlock), anonymous `Gift +1 Heart` Mystery Lifeline, and Accuracy Leaderboard. | ![Guess Your Santa and Support Circle](docs/screenshots/guess-santa-lifeline.jpg.png) |
| **Optional Cognito Lock & Conflict Diagnostics**<br/>Locked organizer controls when signed out of owner account, plus proactive rule conflict explanations. | ![Cognito Protected Room and Conflict Diagnostics](docs/screenshots/cognito-protected-conflict.jpg.png) |

### Four Festive Themes

| Evergreen Pine | Crimson Frost (Default) |
| :---: | :---: |
| ![Evergreen Pine Theme](docs/screenshots/landing-evergreen.jpg.png) | ![Crimson Frost Theme](docs/screenshots/landing-crimson.jpg.png) |
| **Midnight Chalet** | **Glacier Frost** |
| ![Midnight Chalet Theme](docs/screenshots/landing-midnight.jpg.png) | ![Glacier Frost Theme](docs/screenshots/landing-glacier.jpg.png) |

---

## Key Features

- **Zero-Leak Blind Draw Solver:** Prefers a Single Hamiltonian Cycle for clean O(1) dropout splicing (`giver -> dropped -> receiver` becomes `giver -> receiver`) and falls back to minimum-perturbation local repair (multi-cycle derangement cover) when exclusions prevent a single cycle. Organizers never receive raw assignments.
- **Constraint Conflict Diagnostics:** Detects deadlocked `0`-match participants by name, explains mathematical bottlenecks (such as mutual rules in an `N = 3` room or `< 3` active players), and offers 1-click inline rule removal or mutual-to-one-way conversion.
- **Dynamic Room Capacity (`3–24` Players):** Steppers and quick presets on room creation enforced consistently across frontend, solver, and DynamoDB room records (`DEMO-26` remains seeded with 6 friends).
- **Festive Gameplay:** Ice-shatter unwrap card, gift progress tracker (`Claimed -> Ordered -> Shipped -> Under the Tree`), anonymous Whisper Q&A, 3-pick Vibe Check quiz, and free-to-unlock 3-clue **Guess Your Santa** mini-game with accuracy leaderboard.
- **Candy Coins & Anonymous Heart Gifting:** Server-side integer-only virtual economy (`60` starting coins; one-time `+25` wishlist, `+15` vibe, `+30` 3 clues, `+10` whisper = `140` max earnable). Spending `50` Candy Coins sends an anonymous `+1 Heart` Mystery Lifeline to another active, unsolved player (hearts clamped `0–3`, max `2` sent/received per player, `1` per pair, optimistic `version` locking in DynamoDB).
- **Optional Amazon Cognito Organizer Lock:** Public rooms, `DEMO-26`, and invited friends remain 100% login-free. Organizers can optionally sign up/in with email OTP verification, set/edit their Display Name (`name` claim), lock organizer mutations (`Run Draw`, `Dropout`, `Exclusions`, budget updates) to their Cognito `sub`, and browse `My Protected Rooms` via `GET /my-rooms`.
- **Interactive Snow Physics & Theme Engine:** Per-card `SnowLedgeCap` snowdrifts with cursor/touch brushing, ambient animated aurora glow, 4 theme presets (`crimson-frost`, `evergreen-pine`, `midnight-chalet`, `glacier-frost`), themed scrollbars, and independent `Snow: ON/OFF` + zero-asset Web Audio `Sound: OFF/ON` toggles.

---

## Architecture

```mermaid
flowchart TB
  subgraph FE["Frontend — AWS Amplify · Next.js App Router (ap-south-1)"]
    UI["Frosted Glass UI · 4 Themes · SnowLedgeCap · Cycle Graph · Candy Coins Portal"]
    CognitoSDK["src/lib/cognito.ts · Cognito Identity Provider Client (optional)"]
    Adapter["src/lib/api.ts · Blind Projection Adapter"]
    LocalFB["localStorage Fallback · Local Solver (when NEXT_PUBLIC_API_URL unset)"]
    UI --> Adapter
    UI --> CognitoSDK
    Adapter -->|API URL unset| LocalFB
  end

  subgraph Auth["Optional Auth — Amazon Cognito"]
    UserPool["SecretSantaUserPool (email OTP · Display Name attr · USER_PASSWORD_AUTH · REFRESH_TOKEN_AUTH)"]
  end

  CognitoSDK -. "Sign up / Sign in / Refresh" .-> UserPool

  subgraph API["API & Compute — AWS SAM · HTTP API Gateway + Lambda Node.js 20 (ARM64)"]
    APIGW["SecretSantaHttpApi (HTTP API v2 · prod · CORS Content-Type & Authorization)"]
    JWT["aws/handlers/auth.mjs (aws-jwt-verify · optional on public routes, required on protected mutations & /my-rooms)"]
    Lambdas["15 Lambda Handlers (Solver, O(1) Dropout Splice, Server-Side Candy Coins & Heart Gifting)"]
    APIGW --> JWT --> Lambdas
  end

  Adapter -->|"NEXT_PUBLIC_API_URL set (+ Bearer idToken if signed in)"| APIGW
  JWT -. "Verify ID token" .-> UserPool

  subgraph Data["Data & Observability"]
    DDB[("Amazon DynamoDB Single-Table\nPK=ROOM#CODE, SK=METADATA (version lock + 60d TTL)\nPK=USER#SUB, SK=ROOM#CODE (protected index)")]
    CW["Amazon CloudWatch Logs (structured Lambda error & execution telemetry)"]
  end

  Lambdas -->|"removeUndefinedValues: true"| DDB
  Lambdas --> CW
```

### AWS Services & HTTP API Routes (`aws/template.yaml`)

| AWS Service | Resource / Role in App |
| :--- | :--- |
| **AWS Amplify** | Builds & hosts the Next.js App Router frontend (`secret-santa-sorted.amplify.app`). |
| **Amazon Cognito** | `SecretSantaUserPool` & `SecretSantaUserPoolClient` for optional organizer sign-up, email OTP, Display Name (`name`), and JWT sessions. |
| **API Gateway (HTTP API v2)** | `SecretSantaHttpApi` (`prod` stage) exposing 18 RESTful routes with CORS (`Content-Type`, `Authorization`). |
| **AWS Lambda (Node.js 20 ARM64)** | 15 single-purpose handlers (`aws/handlers/*.mjs`) executing constrained draw, dropout repair, blind projection, Coin rewards, and JWT guards. |
| **Amazon DynamoDB** | `SecretSantaTable` (`PAY_PER_REQUEST`, 60-day TTL) single-table storing `ROOM#<code>` state (`version` optimistic lock) and `USER#<sub>` protected room index. |
| **AWS SAM & CloudWatch Logs** | Infrastructure-as-code deployment (`aws/template.yaml`) and automatic structured Lambda logs. |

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

---

## How to Run & Verification

### Environment Variables (`.env.local` for local dev / Amplify Environment Variables)

```env
NEXT_PUBLIC_API_URL=
NEXT_PUBLIC_COGNITO_USER_POOL_ID=
NEXT_PUBLIC_COGNITO_CLIENT_ID=
NEXT_PUBLIC_AWS_REGION=ap-south-1
```

> Leaving `NEXT_PUBLIC_API_URL` blank runs the app cleanly against `localStorage` fallback. Leaving the Cognito variables blank hides the optional Organizer Sign-In UI without affecting public rooms or `DEMO-26`.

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

---

## Design Trade-offs & Known Limitations

- **Login-Free Demo & Friend Joining:** `DEMO-26`, **Festive Game (Guess Santa)**, and invited participant flows intentionally require only a room code so judges and friends can join and test immediately with zero onboarding friction.
- **Optional Organizer Auth:** Cognito protection locks organizer-only mutations (`Run Draw`, `Dropout`, `Exclusions`, budget updates) to the creator's verified Cognito `sub` when toggled on, rather than gating every casual party room behind an account wall.
- **Demo Participant Switcher Scope:** Because invited friends do not authenticate individually with Cognito, participants inside `Participant View` rely on room-code access and bounded server-side validation (such as optimistic locking and one-time reward flags); adding per-participant Cognito magic links/invites is the natural production hardening step.

---

## AI Tools & Open-Source Credits Disclosure

- **AI Tools Used:** **Google Gemini** and **Antigravity** (used for planning, code generation, AWS debugging, and documentation).
- **Open-Source Packages (`package.json` & `aws/handlers/package.json`):**
  - Frontend: `next`, `react`, `react-dom`, `@aws-sdk/client-cognito-identity-provider`, `lucide-react`, `tailwindcss`, `@tailwindcss/postcss`, `typescript`, `vitest`, `eslint`, `eslint-config-next`.
  - Backend Lambdas: `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, `aws-jwt-verify`.

---

## Demo Video

> Demo video link (under 3 min): [Coming soon — uploading before submission]
