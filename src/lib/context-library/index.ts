// Context Library — public entrypoint.
// v0.1.0 (2026-07-30).
//
// Import path: `import { registry, Encryptor, AiKey } from '@/lib/context-library';`
//
// Adding a new entity:
//   1. Create `entities/<name>.entity.ts` with fields + domain class + register().
//   2. Import the file below (side-effect: register runs on module load).
//   3. Import `AiKey` (or the class) from index.ts.
//
// Adding a new source (RPC endpoint, DOM, external API):
//   1. registry.registerSource({ id, boundary, kind, ... producesEntities: [...] })
//   2. Use registry.sourcesFor('EntityName') to trace lineage.

export * from './types';
export { registry } from './registry';
export { Encryptor } from './encryptor';

// Register entities (side-effect imports).
import './entities/ai-key.entity';
import './entities/fund-contribution.entity';
import './entities/expense.entity';
import './entities/campaign-topup.entity';
import './entities/prepaid-card.entity';
import './entities/card-assignment.entity';
// K7b V4 (2026-08-17 · D51·D104): AffiliateOffer với regPasswordEnc mã hoá AES-256-GCM.
import './entities/affiliate-offer.entity';

export { AiKey, AiKeyEntity } from './entities/ai-key.entity';
export { FundContribution, FundContributionEntity } from './entities/fund-contribution.entity';
export { Expense, ExpenseEntity, EXPENSE_CATEGORIES } from './entities/expense.entity';
export { CampaignTopup, CampaignTopupEntity, TOPUP_STATUSES } from './entities/campaign-topup.entity';
export { PrepaidCard, PrepaidCardEntity, CARD_STATUSES } from './entities/prepaid-card.entity';
export { CardAssignment, CardAssignmentEntity } from './entities/card-assignment.entity';
