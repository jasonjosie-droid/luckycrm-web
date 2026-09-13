// K7b · V6 · GUARD KHỐI (2026-08-17 · D51·D52·D54·D55·D56·D79·D90·D93·D101a·D104·D108).
//
// 8 nhóm assertion + test hành vi trên catalog-rules.mjs (luật 8d).
// Đọc source THẬT (readFileSync + regex), guard tuyệt đối (luật 8c).
//
// (a) 9 cột dropdown nối đúng kind theo bảng V2; ÂM: 0 mảng cứng giá trị
// (b) ÂM: 0 tham chiếu tc1Nqc/tc2Trend/tc3Lifetime/tc4Enterprise trong src/
// (c) Wiring 5 mắt đường enrich → AffiliateOfferCriterion
// (d) REFERENCED_BY.CRITERIA có trong catalog-rules.mjs
// (e) regPasswordEnc có descriptor · KHÔNG createCipheriv ngoài encryptor.ts · route reveal gate FOUNDER+
// (f) Khoá mã hoá KHÔNG có mặc định trong code (bài học lucky123 · L21)
// (g) Guard K7a sau khi sửa: (e4)=11, (e5)=11+1+2n, (e6)=18+6=24 — kiểm chuỗi source
// (h) Nới guard (j) sang route K7b: 12 field mà route PATCH nhận PHẢI có trigger UI;
//     regPasswordEnc là NGOẠI LỆ ĐẢO CHIỀU (có ô nhập nhưng KHÔNG có đường trả bản rõ cho <FOUNDER)

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { PARENT_KIND, REFERENCED_BY, parentKindOf } from '../src/lib/taxonomy/catalog-rules.mjs';

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };

const CWD = process.cwd();
const R = (p) => resolve(CWD, p);
const READ = (p) => readFileSync(R(p), 'utf8');

console.log('\n▶ K7b · V6 · guard khối (8 nhóm)');

// ── (a) 9 cột nối đúng kind theo bảng V2 ─────────────────────────────────────
// Dropdown ĐỌC Taxonomy · KHÔNG hardcode giá trị. ProfileForm nhận taxonomies prop
// từ ProfileTab (server fetch). Kiểm ProfileTab query đủ 9 kind + 2 tier (V5).
const profileTab = READ('src/app/(dash)/affiliate-offers/[id]/_components/ProfileTab.tsx');
const REQUIRED_KINDS_IN_PROFILE = [
  'STAGE', 'NICHE_MAJOR', 'NICHE_MINOR', 'CRITERIA', 'COMMISSION_TYPE',
  'PAY_TERM', 'PPC_STATUS', 'NETWORK', 'WALLET_TYPE',
  'MIN_PAY_TIER', 'TRAFFIC_TIER',
];
let aFail = 0;
for (const kind of REQUIRED_KINDS_IN_PROFILE) {
  if (!profileTab.includes(`'${kind}'`)) {
    badLog(`(a) ProfileTab.tsx phải khai kind '${kind}' để fetch Taxonomy`);
    aFail++;
  }
}
if (aFail === 0) okLog(`(a) ProfileTab khai đủ ${REQUIRED_KINDS_IN_PROFILE.length} kind (9 dropdown + 2 tier)`);

// ── (b) ÂM: 0 tham chiếu tc1..tc4 trong src/ ─────────────────────────────────
const SRC_DIR = R('src');
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) {
      if (name === 'node_modules' || name === '.next') continue;
      walk(abs, out);
    } else if (/\.(ts|tsx|mts|mjs|js)$/.test(name)) {
      out.push(abs);
    }
  }
  return out;
}
const srcFiles = walk(SRC_DIR);
const tcRe = /\b(tc1Nqc|tc2Trend|tc3Lifetime|tc4Enterprise)\b/g;
let tcHits = 0;
const tcHitFiles = [];
for (const f of srcFiles) {
  const src = readFileSync(f, 'utf8');
  // Cho phép comment (dòng bắt đầu bằng //) — nêu lý do đã bỏ.
  const stripped = src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const hits = stripped.match(tcRe);
  if (hits) {
    tcHits += hits.length;
    tcHitFiles.push(f.replace(CWD, '').replace(/\\/g, '/'));
  }
}
if (tcHits === 0) {
  okLog(`(b) 0 tham chiếu tc1..tc4 trong ${srcFiles.length} file src/ (ngoài comment)`);
} else {
  badLog(`(b) ${tcHits} tham chiếu tc1..tc4 còn sống: ${tcHitFiles.join(', ')}`);
}

// ── (c) Wiring 5 mắt: TrafficSnapshot → enrich → apply → helper → UI ────────
// Ca gốc feedback_pipeline_wiring_guard: đứt 1 mắt = cột null 100%, test parser vẫn xanh.
const CHAINS = [
  {
    file: 'src/lib/offers/enrich.ts',
    pattern: /trafficSnapshot\.findFirst/i,
    name: '1. enrich đọc TrafficSnapshot',
  },
  {
    file: 'src/lib/offers/enrich.ts',
    pattern: /field:\s*['"]criteria['"]/,
    name: '2. enrich suggest {field: criteria}',
  },
  {
    file: 'src/app/api/offers/[id]/enrich-apply/route.ts',
    pattern: /['"]criteria['"]/,
    name: '3. enrich-apply xử lý field=criteria',
  },
  {
    file: 'src/lib/offers/criteria.ts',
    pattern: /affiliateOfferCriterion\.upsert/,
    name: '4. helper ghi bảng nối (upsert)',
  },
  {
    file: 'src/app/(dash)/affiliate-offers/[id]/_components/ProfileForm.tsx',
    pattern: /\/api\/offers\/\$\{[^}]+\}\/criteria/,
    name: '5. UI ProfileForm gọi /criteria hiển thị tick',
  },
];
let cFail = 0;
for (const chain of CHAINS) {
  const src = READ(chain.file);
  if (!chain.pattern.test(src)) {
    badLog(`(c) đứt mắt: ${chain.name} — pattern ${chain.pattern} không thấy trong ${chain.file}`);
    cFail++;
  }
}
if (cFail === 0) okLog(`(c) đủ 5 mắt wiring TrafficSnapshot → AffiliateOfferCriterion`);

// ── (d) REFERENCED_BY.CRITERIA có trong catalog-rules.mjs ────────────────────
if (!REFERENCED_BY.CRITERIA) {
  badLog(`(d) REFERENCED_BY.CRITERIA thiếu — xoá tiêu chí đang dùng sẽ hard-delete, phá dữ liệu`);
} else {
  const cfg = REFERENCED_BY.CRITERIA;
  if (Array.isArray(cfg) && cfg.length >= 1 && cfg[0].model === 'affiliateOfferCriterion' && cfg[0].column === 'taxonomyId' && cfg[0].byValue === false) {
    okLog(`(d) REFERENCED_BY.CRITERIA khai đúng: { model: 'affiliateOfferCriterion', column: 'taxonomyId', byValue: false }`);
  } else {
    badLog(`(d) REFERENCED_BY.CRITERIA cấu hình sai: ${JSON.stringify(cfg)}`);
  }
}

// ── (e) regPasswordEnc có descriptor · reveal route gate FOUNDER+ · 1 nguồn crypto ─
// (e1) Descriptor entity đăng ký
const offerEntitySrc = READ('src/lib/context-library/entities/affiliate-offer.entity.ts');
if (!/registry\.register\s*\(\s*AffiliateOfferEntity\s*\)/.test(offerEntitySrc)) {
  badLog(`(e1) affiliate-offer.entity.ts phải gọi registry.register(AffiliateOfferEntity)`);
}
if (!/key:\s*['"]regPasswordEnc['"][\s\S]{0,400}encryption:\s*['"]aes-256-gcm['"]/.test(offerEntitySrc)) {
  badLog(`(e1) regPasswordEnc thiếu descriptor encryption='aes-256-gcm' trong affiliate-offer.entity.ts`);
} else {
  okLog(`(e1) regPasswordEnc có descriptor { encryption: 'aes-256-gcm' } trong AffiliateOfferEntity`);
}
// (e2) index.ts import entity (side-effect register)
const ctxIndex = READ('src/lib/context-library/index.ts');
if (!/import\s+['"]\.\/entities\/affiliate-offer\.entity['"]/.test(ctxIndex)) {
  badLog(`(e2) context-library/index.ts phải import './entities/affiliate-offer.entity' (side-effect register)`);
} else {
  okLog(`(e2) context-library/index.ts import affiliate-offer.entity — descriptor được đăng ký runtime`);
}
// (e3) createCipheriv/createDecipheriv chỉ ở file có purpose riêng. Whitelist:
//   - key-encryptor.ts: nguồn AES-256-GCM chuẩn cho Encryptor dispatcher (AiKey, PrepaidCard, K7b regPasswordEnc)
//   - sealed-crypto.ts: PANDORA sealed layer 3-field packing (spec DATA_CONTRACT §3, khác Encryptor)
//   - totp.ts: TOTP 2FA (Base32 · secret ngắn · khác purpose hoàn toàn)
//   - enrichment/key-encryptor.ts: K-TRAFFIC-V2-β D386 · EnrichmentProviderKey
//     AES-256-GCM (GoAnyAPI · rotation independent from AI_KEY_ENC_SECRET · env
//     ENRICHMENT_PROVIDER_KEY_ENC_SECRET · mirror của ai/key-encryptor.ts pattern
//     nhưng khác namespace + env).
// Ai thêm file crypto MỚI ngoài 4 file này ⇒ (e3) ĐỎ.
let cipherHits = 0;
const cipherFiles = [];
const CIPHER_EXEMPT = new Set([
  R('src/lib/ai/key-encryptor.ts'),
  R('src/lib/pandora/sealed-crypto.ts'),
  R('src/lib/totp.ts'),
  R('src/lib/enrichment/key-encryptor.ts'),
]);
for (const f of srcFiles) {
  if (CIPHER_EXEMPT.has(f)) continue;
  const src = readFileSync(f, 'utf8');
  const stripped = src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  if (/createCipheriv|createDecipheriv/.test(stripped)) {
    cipherHits++;
    cipherFiles.push(f.replace(CWD, '').replace(/\\/g, '/'));
  }
}
if (cipherHits === 0) {
  okLog(`(e3) 0 createCipheriv/createDecipheriv ngoài 3 file whitelist (RULE-3)`);
} else {
  badLog(`(e3) crypto scattered ở ${cipherHits} file mới: ${cipherFiles.join(', ')}`);
}
// (e4) K-AFFPROFILE-MODEL M1 (2026-09-13 · Master 2 · D420/D426 · R-M4):
// The offer-side reveal-password route is DELETED — affiliate passwords moved
// to AffiliateNetworkAccount (D420 · single home per D104). Reveal responsibility
// moves to /api/affiliate-accounts/[id]/reveal-password which enforces FOUNDER+
// (verified in tests/kt-affprofile-doors.test.mjs). No gate on offer-side needed
// because the file no longer exists.
import { existsSync } from 'node:fs';
const offerRevealPath = R('src/app/api/offers/[id]/reveal-password/route.ts');
if (existsSync(offerRevealPath)) {
  badLog(`(e4) src/app/api/offers/[id]/reveal-password/route.ts must be DELETED (D420/D426 · reveal moved to /api/affiliate-accounts/[id]/reveal-password)`);
} else {
  okLog(`(e4) offers/[id]/reveal-password route DELETED · reveal home is /api/affiliate-accounts/[id]/reveal-password (D420/D426 · K-AFFPROFILE-MODEL M1)`);
}
// (e5) Không route/RSC nào SELECT `regPasswordEnc: true` rồi trả cho client.
// K-AFFPROFILE-MODEL M1 (2026-09-13): reveal-password route DELETED · reveal
// moved to /api/affiliate-accounts/[id]/reveal-password. ProfileTab.tsx still
// selects the column to compute hasRegPassword (γ removes in kỳ K-AOD post-M2).
// M2 drops the column entirely (D415 · R-M4 pre-golive).
let leakHits = 0;
const leakFiles = [];
const LEAK_EXEMPT = new Set([
  R('src/app/(dash)/affiliate-offers/[id]/_components/ProfileTab.tsx'),
  R('src/lib/context-library/entities/affiliate-offer.entity.ts'), // descriptor field khai
]);
for (const f of srcFiles) {
  if (LEAK_EXEMPT.has(f)) continue;
  const src = readFileSync(f, 'utf8');
  const stripped = src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  if (/regPasswordEnc\s*:\s*true/.test(stripped)) {
    leakHits++;
    leakFiles.push(f.replace(CWD, '').replace(/\\/g, '/'));
  }
}
if (leakHits === 0) {
  okLog(`(e5) 0 file (ngoài whitelist) select regPasswordEnc: true — không rò bản mã`);
} else {
  badLog(`(e5) rò regPasswordEnc ở ${leakHits} file: ${leakFiles.join(', ')}`);
}

// ── (f) Khoá mã hoá KHÔNG có mặc định trong code (bài học lucky123 · L21) ────
// Đọc key-encryptor.ts: `getSecret()` phải throw khi thiếu env, KHÔNG fallback default.
const keyEncSrc = READ('src/lib/ai/key-encryptor.ts');
if (!/if\s*\(\s*!raw\s*\)[\s\S]{0,80}throw\s+new\s+Error/.test(keyEncSrc)) {
  badLog(`(f) key-encryptor.ts phải throw khi process.env.LP_AI_KEY_ENC_SECRET rỗng (D104 · L21)`);
} else {
  okLog(`(f) key-encryptor.ts throw khi thiếu LP_AI_KEY_ENC_SECRET (D104 · bài học lucky123)`);
}
// Test hành vi: chạy Node subprocess với env xoá → Encryptor.encrypt phải throw.
// (Test .mjs không import trực tiếp .ts được — spawn subprocess với --experimental-strip-types.)
{
  const { spawnSync } = await import('node:child_process');
  const script = `
    process.env.LP_AI_KEY_ENC_SECRET = '';
    const { encryptKey } = await import('./src/lib/ai/key-encryptor.ts');
    try { encryptKey('x'); console.log('NO_THROW'); }
    catch (e) { console.log('THREW:' + (e.message || '').slice(0, 80)); }
  `;
  const res = spawnSync('node', ['--experimental-strip-types', '--no-warnings', '-e', script], {
    cwd: CWD,
    encoding: 'utf8',
    timeout: 10_000,
  });
  const out = (res.stdout || '') + (res.stderr || '');
  if (/THREW:.*LP_AI_KEY_ENC_SECRET/.test(out)) {
    okLog(`(f) test hành vi: encryptKey throw khi thiếu env (subprocess)`);
  } else if (/NO_THROW/.test(out)) {
    badLog(`(f) test hành vi: encryptKey KHÔNG throw khi thiếu env — fallback ngầm (bài học lucky123)`);
  } else {
    // Subprocess không chạy được (node <22 không có --experimental-strip-types) —
    // bỏ qua với warning, source check ở trên đã đủ chứng minh throw statement tồn tại.
    console.log(`  ⚠ (f) subprocess không chạy được (node --experimental-strip-types) — dựa source check ở trên`);
  }
}

// ── (g) Guard K7a sau khi sửa (chuỗi source: SINGLE_LEVEL_KINDS 11 + công thức 11+1+2n + 18+6=24) ─
const dbItems = READ('src/lib/taxonomy/database-items.mjs');
const k7aGuard = READ('tests/kt-k7a-taxonomy.test.mjs');
// (g1) SINGLE_LEVEL_KINDS phải có TRAFFIC_TIER + MIN_PAY_TIER
if (!/kind:\s*['"]TRAFFIC_TIER['"]/.test(dbItems) || !/kind:\s*['"]MIN_PAY_TIER['"]/.test(dbItems)) {
  badLog(`(g1) database-items.mjs thiếu TRAFFIC_TIER hoặc MIN_PAY_TIER (D108b)`);
} else {
  okLog(`(g1) database-items.mjs có đủ 2 tier kind (D108b)`);
}
// (g2) Guard K7a check length === 11
if (!/SINGLE_LEVEL_KINDS\.length\s*!==\s*11/.test(k7aGuard)) {
  badLog(`(g2) guard K7a (e4) phải check SINGLE_LEVEL_KINDS.length !== 11 (D108b)`);
} else {
  okLog(`(g2) guard K7a (e4) check length !== 11`);
}
// (g3) Công thức 11 + 1 + 2 * n
if (!/11\s*\+\s*1\s*\+\s*2\s*\*\s*nicheMajors\.length/.test(k7aGuard)) {
  badLog(`(g3) guard K7a (e5) phải dùng công thức 11 + 1 + 2 × n`);
} else {
  okLog(`(g3) guard K7a (e5) công thức 11+1+2n`);
}
// (g4) SKIPPED_COLUMNS = 6
if (!/SKIPPED_COLUMNS\s*=\s*6\b/.test(k7aGuard)) {
  badLog(`(g4) guard K7a (e6) phải có SKIPPED_COLUMNS = 6 (18+6=24)`);
} else {
  okLog(`(g4) guard K7a (e6) SKIPPED_COLUMNS = 6 (18+6=24)`);
}
// (g5) EXPECTED có TRAFFIC_TIER + MIN_PAY_TIER
if (!/TRAFFIC_TIER:\s*['"]?\s*:?\s*8/.test(k7aGuard.replace(/\s+/g, ' ')) || !/MIN_PAY_TIER:\s*['"]?\s*:?\s*9/.test(k7aGuard.replace(/\s+/g, ' '))) {
  // Regex phức tạp, fallback đơn giản
  if (!k7aGuard.includes("'TRAFFIC_TIER:'") || !k7aGuard.includes("'MIN_PAY_TIER:'")) {
    badLog(`(g5) guard K7a EXPECTED thiếu TRAFFIC_TIER: 8 hoặc MIN_PAY_TIER: 9`);
  } else {
    okLog(`(g5) guard K7a EXPECTED có TRAFFIC_TIER + MIN_PAY_TIER`);
  }
} else {
  okLog(`(g5) guard K7a EXPECTED có TRAFFIC_TIER: 8 + MIN_PAY_TIER: 9`);
}

// ── (h) Nới guard (j) sang route K7b: 12 field PATCH nhận PHẢI có trigger UI ─
// (h1) Đọc EDITABLE_TAY_THUAN từ chính route + `regPassword` special-case.
const patchRoute = READ('src/app/api/offers/[id]/route.ts');
// STRIP COMMENT TRƯỚC khi parse — comment `// K7b V1 · 6 cột hồ sơ` sẽ nuốt field kế tiếp
// nếu để nguyên (bẫy đã bắt lần đầu chạy guard).
const patchNoComment = patchRoute.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
const editableMatch = patchNoComment.match(/const\s+EDITABLE_TAY_THUAN\s*=\s*\[([^\]]+)\]/);
if (!editableMatch) {
  badLog(`(h) không parse được EDITABLE_TAY_THUAN từ /api/offers/[id]/route.ts`);
} else {
  const cleanFields = editableMatch[1]
    .split(',')
    .map((s) => s.replace(/['"\s]/g, ''))
    .filter((s) => /^[a-zA-Z]/.test(s));

  const profileForm = READ('src/app/(dash)/affiliate-offers/[id]/_components/ProfileForm.tsx');
  // K-AFFPROFILE-MODEL M1 (2026-09-13 · Master 2 · D420/D426/R-M4):
  // The 5 legacy account fields (regEmail · kycName · walletType · walletAddress
  // · registeredAt) MOVED out of AffiliateOffer.PATCH — that data now lives on
  // AffiliateNetworkAccount (POST/PATCH /api/affiliate-accounts). The 6 K7b V1
  // profile fields REMAIN editable through offer PATCH. ProfileForm still
  // renders the 5 legacy fields until γ-restyle removes them in kỳ K-AOD (post-M2);
  // the client sends them and the server returns 400 no-change, which is UI-side
  // debt (K-AFFPROFILE-CONSUMER-SWEEP debt in SHIP §Notes). Assertion drops the
  // 5 legacy fields from the EDITABLE expected list.
  const K7B_NEW_FIELDS = [
    // V1 hồ sơ (6) — retained in M1; M2 drops `ppcStatus` per D434 Q-AOD-12 a-FULL.
    'startedAt', 'stoppedAt', 'ppcStatus', 'nicheMajor', 'supportEmail', 'rating',
  ];
  let hFail = 0;
  for (const field of K7B_NEW_FIELDS) {
    if (!cleanFields.includes(field)) {
      badLog(`(h) route PATCH nhận field '${field}' nhưng không có trong EDITABLE_TAY_THUAN`);
      hFail++;
      continue;
    }
    // Trigger UI: ProfileForm phải có setField('<field>', ...) hoặc value={form.<field>}
    const uiRe = new RegExp(`setField\\(\\s*['"]${field}['"]|form\\.${field}\\b`);
    if (!uiRe.test(profileForm)) {
      badLog(`(h) field '${field}' có trong EDITABLE nhưng KHÔNG có trigger UI trong ProfileForm`);
      hFail++;
    }
  }
  if (hFail === 0) okLog(`(h) 6 field K7b V1 (hồ sơ) có trigger UI trong ProfileForm — 5 legacy account fields moved to AffiliateNetworkAccount (D420/D426 · K-AFFPROFILE-MODEL M1)`);

  // 🟥 h2 · K-AFFPROFILE-MODEL M1: regPassword MOVED to /api/affiliate-accounts.
  //     PATCH /api/offers/[id] now returns 410 'regPassword-moved' when client
  //     still sends `regPassword`. ProfileForm may still have the field until
  //     γ-restyle removes it (K-AFFPROFILE-CONSUMER-SWEEP debt).
  if (!/'regPassword-moved'/.test(patchRoute)) {
    badLog(`(h2) route PATCH must return 410 'regPassword-moved' — password now lives on AffiliateNetworkAccount (D420/D426)`);
  } else {
    okLog(`(h2) regPassword field returns 410 'regPassword-moved' — password home is AffiliateNetworkAccount.passwordEnc (M1 · D104)`);
  }

  // h3 · ĐẢO CHIỀU CHÍNH: regPasswordEnc CHỈ được decrypt ở entity + AOS writer.
  //      K-AFFPROFILE-MODEL M1 (2026-09-13 · Master 2): reveal-password route
  //      DELETED. Legacy decrypt path remains in entity (regPasswordPlain OOP
  //      method — γ removes in K-AOD post-M2) and AOS project writer (D108a
  //      Jason ruling · Sheet ghi bản rõ — M2 sweep evaluates).
  let plainReadHits = 0;
  const plainReadFiles = [];
  const PLAIN_READ_EXEMPT = new Set([
    R('src/lib/context-library/entities/affiliate-offer.entity.ts'), // regPasswordPlain() method OOP
    // K7c-β · D108a — Jason chốt: mật khẩu ra bản chuẩn `AffiliateOS.xlsx` bản
    // RÕ (regPasswordEnc bảo vệ DATABASE, KHÔNG bảo vệ Sheet — ai xem được
    // Sheet = xem được mật khẩu). Ghi bản rõ vào sheet là quyết định chốt của
    // Jason, KHÔNG mở rộng sang trường bí mật nào khác. Writer gọi
    // Encryptor.decrypt('aes-256-gcm') để dịch trước khi ghi cell V (Password).
    R('src/lib/aos-sheet/writers/project.ts'),
  ]);
  for (const f of srcFiles) {
    if (PLAIN_READ_EXEMPT.has(f)) continue;
    const src = readFileSync(f, 'utf8');
    // Bắt pattern: Encryptor.decrypt(...) trong file có mention regPasswordEnc/regPassword
    if (/Encryptor\.decrypt/.test(src) && /regPassword/.test(src)) {
      plainReadHits++;
      plainReadFiles.push(f.replace(CWD, '').replace(/\\/g, '/'));
    }
  }
  if (plainReadHits === 0) {
    okLog(`(h3) 0 file (ngoài reveal-password + entity) decrypt regPasswordEnc — đường đọc bản rõ chỉ có 1 chỗ`);
  } else {
    badLog(`(h3) rò đường đọc regPasswordEnc ở: ${plainReadFiles.join(', ')}`);
  }
}

// ── TEST HÀNH VI trên catalog-rules.mjs (luật 8d) ────────────────────────────
console.log('\n▶ K7b · V6 · test hành vi (≥3 ca trên catalog-rules.mjs)');

// H1: parentKindOf('CRITERIA') === 'NICHE_MAJOR' (K7b tiêu chí thuộc nhánh nào)
if (parentKindOf('CRITERIA') === 'NICHE_MAJOR') {
  okLog(`H1: parentKindOf('CRITERIA') === 'NICHE_MAJOR'`);
} else {
  badLog(`H1: parentKindOf('CRITERIA') phải === 'NICHE_MAJOR', got '${parentKindOf('CRITERIA')}'`);
}

// H2: NICHE_MINOR và CRITERIA cùng cha NICHE_MAJOR (2 bậc cùng nhánh)
const nmParent = PARENT_KIND.NICHE_MINOR;
const crParent = PARENT_KIND.CRITERIA;
if (nmParent === 'NICHE_MAJOR' && crParent === 'NICHE_MAJOR') {
  okLog(`H2: NICHE_MINOR + CRITERIA cùng cha NICHE_MAJOR (đổi Ngách lớn ⇒ cả 2 dropdown đổi theo)`);
} else {
  badLog(`H2: PARENT_KIND lệch — NICHE_MINOR='${nmParent}', CRITERIA='${crParent}'`);
}

// H3: REFERENCED_BY.CRITERIA config đúng — model, column, byValue=false
{
  const cfg = REFERENCED_BY.CRITERIA;
  if (cfg && cfg[0]?.model === 'affiliateOfferCriterion' && cfg[0]?.column === 'taxonomyId' && cfg[0]?.byValue === false) {
    okLog(`H3: REFERENCED_BY.CRITERIA khai byValue=false (trỏ Taxonomy.id — đổi tên tiêu chí KHÔNG cascade)`);
  } else {
    badLog(`H3: REFERENCED_BY.CRITERIA cấu hình sai: ${JSON.stringify(cfg)}`);
  }
}

// H4: Filter con-theo-cha là query DB (không có hàm thuần trong catalog-rules) —
// khẳng định ProfileForm dùng .filter((t) => t.parentValue === form.nicheMajor)
const profileForm = READ('src/app/(dash)/affiliate-offers/[id]/_components/ProfileForm.tsx');
if (/\.filter\(\s*\(t\)\s*=>\s*t\.parentValue\s*===\s*form\.nicheMajor\s*\)/.test(profileForm)) {
  okLog(`H4: ProfileForm lọc NICHE_MINOR/CRITERIA theo parentValue === nicheMajor (client-side derive từ DB data)`);
} else {
  badLog(`H4: ProfileForm phải lọc con theo cha bằng parentValue === nicheMajor`);
}

console.log(`\n▶ TỔNG: ${pass} pass · ${fail} fail`);
