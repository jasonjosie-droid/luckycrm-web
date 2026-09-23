// PANDORA · shared types
// Shape aligned with DATA_CONTRACT §1.

export type PandoraPage = { href: string; file: string; hash: string };
export type PandoraApiRoute = { path: string; file: string; hash: string; methods: string[] };
export type PandoraModel = { name: string; fields: number; line: number };
export type PandoraNavItem = {
  href: string; label: string; section: string;
  elevatedOnly: boolean; leaderOnly: boolean;
};
export type PandoraLib = { path: string; loc: number; hash: string };
export type PandoraLppFile = { path: string; loc: number; hash: string };
export type PandoraLppColumn = {
  key: string; title: string;
  inStandard: boolean; inExpert: boolean; conditional?: boolean;
};

export type PandoraCard = {
  id: string;
  file: string;
  title: string;
  mechanism: string | null;
  layer: string[];
  sealed: boolean;
  ownsRoutes: string[];
  ownsFiles: string[];
  invariants: string[];
  related: string[];
  updatedAt: string | null;
  bodyHash: string | null;
  // P2 FIX-1: body inline cho card sealed:false (seed cho editor).
  // sealed:true → body === null luôn luôn (PLAN §7 R6).
  body: string | null;
};

export type PandoraDriftType =
  | 'DEAD_LINK' | 'MISSING_CARD' | 'ORPHAN_CARD'
  | 'STALE_DRAFT' | 'PENDING_DRAFT' | 'STALE_CARD' | 'ORPHAN_COLUMN';

export type PandoraDrift = {
  type: PandoraDriftType;
  severity: 'red' | 'yellow';
  subject: string;
  detail: string;
};

export type PandoraAtlas = {
  generatedAt: string;
  gitSha: string;
  counts: {
    pages: number; apiRoutes: number; models: number; libs: number;
    navItems: number; lppFiles: number; lppBackground: number;
    lppLibs: number; lppParsers: number; lppColumns: number;
    cards: number; drift: number;
  };
  pages: PandoraPage[];
  apiRoutes: PandoraApiRoute[];
  models: PandoraModel[];
  navItems: PandoraNavItem[];
  libs: PandoraLib[];
  lppFiles: PandoraLppFile[];
  lppColumns: PandoraLppColumn[];
  cards: PandoraCard[];
  drift: PandoraDrift[];
};
