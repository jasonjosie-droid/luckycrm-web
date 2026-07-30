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
export { AiKey, AiKeyEntity } from './entities/ai-key.entity';
