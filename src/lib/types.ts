export type ParticipantStatus = "READY" | "WAITING" | "DROPPED";

export interface VibeTags {
  cozyVsTech: "Cozy" | "Tech";
  funnyVsUseful: "Funny" | "Useful";
  sweetVsPractical: "Sweet" | "Practical";
}

export interface WishlistItem {
  id: string;
  title: string;
  url: string;
  priceInr: number;
  priority: boolean;
}

export type RewardKey =
  | "wishlist_saved"
  | "vibe_saved"
  | "clues_saved"
  | "whisper_sent";

export type RewardFlags = Partial<Record<RewardKey, boolean>>;

export interface ParticipantWallet {
  candyCoins: number;
  rewardFlags: RewardFlags;
  heartGiftsSent: number;
  heartGiftsReceived: number;
  giftedToIds: string[];
  unseenLifelines: number;
  pendingLifelineNotice: boolean;
}

export interface SupportCircleMember {
  id: string;
  name: string;
  hearts: number;
  droppedOut: boolean;
  guessedCorrectly: boolean;
  heartGiftsReceived: number;
}

export interface Participant {
  id: string;
  name: string;
  handle?: string;
  isHost?: boolean;
  status: ParticipantStatus;
  vibeTags?: VibeTags;
  wishlist: WishlistItem[];
  candyCoins?: number;
  hearts?: number;
  rewardFlags?: RewardFlags;
  heartGiftsSent?: number;
  heartGiftsReceived?: number;
  giftedToIds?: string[];
  unseenLifelines?: number;
  pendingLifelineNotice?: boolean;
}

export type ExclusionDirection = "mutual" | "directed";

export interface ExclusionRule {
  id: string;
  fromId: string;
  toId: string;
  direction: ExclusionDirection;
  label?: string;
}

export interface BudgetConfig {
  preset: "hostel" | "campus" | "remote" | "custom";
  amountInr: number;
  includeShippingBuffer: boolean;
}

export type AssignmentMap = Record<string, string>;

export interface ConflictBottleneck {
  participantId: string;
  participantName: string;
  reason: string;
  validOutCount: number;
  validInCount: number;
}

export interface ConflictRuleSummary {
  id: string;
  fromName: string;
  toName: string;
  direction: ExclusionDirection;
  label?: string;
}

export interface FeasibilityDiagnostics {
  feasible: boolean;
  activeCount: number;
  zeroOutParticipants: { id: string; name: string }[];
  zeroInParticipants: { id: string; name: string }[];
  deadlockedIds: string[];
  outCounts: Record<string, number>;
  inCounts: Record<string, number>;
  threePlayerMutualWarning: boolean;
  messages: string[];
  suggestedRule?: {
    id: string;
    fromId: string;
    toId: string;
    fromName: string;
    toName: string;
    direction: ExclusionDirection;
    label?: string;
    canConvertToDirected: boolean;
  };
}

export interface ConflictReport {
  summary: string;
  bottlenecks: ConflictBottleneck[];
  blockingRules: ConflictRuleSummary[];
}

export interface DrawResult {
  ok: boolean;
  assignments?: AssignmentMap;
  isHamiltonianCycle?: boolean;
  conflict?: ConflictReport;
}

export interface RepairEdge {
  giverId: string;
  oldReceiverId?: string;
  newReceiverId: string;
  kind: "spliced" | "rerouted";
}

export interface RepairResult {
  ok: boolean;
  nextAssignments?: AssignmentMap;
  changedCount: number;
  unaffectedCount: number;
  repairedEdges: RepairEdge[];
  auditSummary: string;
  method?: "splice" | "min-perturbation";
  conflict?: ConflictReport;
}

export type GiftStatus = "CLAIMED" | "ORDERED" | "SHIPPED" | "UNDER_TREE";

export interface WhisperMessage {
  id: string;
  senderRole: "santa" | "receiver";
  text: string;
  createdAt: string;
}

export interface GuessState {
  unlockedCount: number;
  heartsLeft: number;
  guesses: string[];
  solved: boolean;
  failed: boolean;
  score: number;
}

export interface MaskedEdge {
  fromMasked: string;
  toMasked: string;
  repaired?: boolean;
  kind?: "spliced" | "rerouted";
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  type:
    | "ROOM_CREATED"
    | "MEMBER_JOINED"
    | "EXCLUSION_UPDATED"
    | "DRAW_RUN"
    | "DROPOUT_REPAIRED"
    | "GIFT_UPDATED"
    | "SANTA_GUESSED"
    | "HEART_GIFTED";
  message: string;
}

export interface LeaderboardEntry {
  participantId: string;
  name: string;
  solved: boolean;
  cluesUsed: number;
  heartsRemaining: number;
  score: number;
}

export interface ProtectedRoomSummary {
  code: string;
  title: string;
  maxPlayers: number;
  createdAt: string;
}

export interface BlindRoomView {
  code: string;
  title: string;
  exchangeDate: string;
  maxPlayers: number;
  seatCapacity: number;
  organizerProtected?: boolean;
  isOwner?: boolean;
  budget: BudgetConfig;
  status: "WAITING" | "DRAW_ACTIVE" | "CONFLICT";
  participants: Participant[];
  exclusions: ExclusionRule[];
  drawMeta: {
    hasDraw: boolean;
    isHamiltonianCycle: boolean;
    drawnAt?: string;
    maskedNodes: { maskedId: string; active: boolean }[];
    maskedEdges: MaskedEdge[];
    lastRepairStats?: {
      changedCount: number;
      unaffectedCount: number;
      method: "splice" | "min-perturbation";
      summary: string;
    };
  };
  auditTimeline: AuditEvent[];
  leaderboard: LeaderboardEntry[];
  supportCircle?: SupportCircleMember[];
  lastConflict?: ConflictReport;
}

export interface ParticipantSelfView {
  participant: Participant;
  hasDraw: boolean;
  unwrapped: boolean;
  receiver?: {
    id: string;
    name: string;
    vibeTags?: VibeTags;
    wishlist: WishlistItem[];
  };
  giftStatus: GiftStatus;
  cluesWrittenForReceiver: string[];
  whisperToReceiver: WhisperMessage[];
  incomingSantaClues: {
    unlockedClues: string[];
    totalClues: number;
    guessState: GuessState;
    candidates: { id: string; name: string }[];
  };
  whisperFromSanta: WhisperMessage[];
  wallet: ParticipantWallet;
  supportCircle: SupportCircleMember[];
  candyCoins?: number;
  rewardGranted?: RewardKey;
  rewardAmount?: number;
  rewardFlags?: RewardFlags;
}

export interface SecretRoomRecord {
  code: string;
  title: string;
  exchangeDate: string;
  maxPlayers: number;
  seatCapacity: number;
  organizerProtected?: boolean;
  ownerSub?: string;
  version?: number;
  budget: BudgetConfig;
  participants: Participant[];
  exclusions: ExclusionRule[];
  assignments: AssignmentMap;
  isHamiltonianCycle: boolean;
  drawnAt?: string;
  /** Randomized one-way mapping participantId -> P1..Pn for zero-leak Masked Cycle Graph */
  maskedAliasById: Record<string, string>;
  repairedEdgeKeys: Record<string, "spliced" | "rerouted">;
  lastRepairStats?: {
    changedCount: number;
    unaffectedCount: number;
    method: "splice" | "min-perturbation";
    summary: string;
  };
  lastConflict?: ConflictReport;
  unwrappedByGiver: Record<string, boolean>;
  giftStatusByGiver: Record<string, GiftStatus>;
  cluesByGiver: Record<string, string[]>;
  whispersByPair: Record<string, WhisperMessage[]>;
  guessByReceiver: Record<string, GuessState>;
  auditTimeline: AuditEvent[];
}
