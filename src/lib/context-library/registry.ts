// Context Library — Runtime registry implementation.
// v0.1.0 (2026-07-30) — impl types.ts contracts.
//
// Usage:
//   import { registry } from '@/lib/context-library';
//   const key = registry.getField('AiKey', 'keyEnc');
//   if (key?.encryption === 'aes-256-gcm') { ... }
//
//   for (const f of registry.fieldsByEncryption('aes-256-gcm')) {
//     // Audit / rotation / bulk re-encrypt operations.
//   }

import type {
  ContextLibrary,
  EntityDescriptor,
  FieldDescriptor,
  SourceDescriptor,
  EncryptionTag,
  PiiClass,
} from './types';

const VERSION = '0.1.0';

class RegistryImpl implements ContextLibrary {
  version = VERSION;
  entities = new Map<string, EntityDescriptor>();
  sources = new Map<string, SourceDescriptor>();

  register(entity: EntityDescriptor): void {
    if (this.entities.has(entity.name)) {
      throw new Error(`Context Library: entity "${entity.name}" already registered.`);
    }
    this.entities.set(entity.name, entity);
  }

  registerSource(source: SourceDescriptor): void {
    if (this.sources.has(source.id)) {
      throw new Error(`Context Library: source "${source.id}" already registered.`);
    }
    this.sources.set(source.id, source);
  }

  getEntity(name: string): EntityDescriptor | null {
    return this.entities.get(name) ?? null;
  }

  getField(entityName: string, fieldKey: string): FieldDescriptor | null {
    const e = this.entities.get(entityName);
    if (!e) return null;
    return e.fields.find((f) => f.key === fieldKey) ?? null;
  }

  fieldsByEncryption(tag: EncryptionTag) {
    const out: Array<{ entity: string; field: FieldDescriptor }> = [];
    for (const e of this.entities.values()) {
      for (const f of e.fields) {
        if (f.encryption === tag) out.push({ entity: e.name, field: f });
      }
    }
    return out;
  }

  fieldsByPii(cls: PiiClass) {
    const out: Array<{ entity: string; field: FieldDescriptor }> = [];
    for (const e of this.entities.values()) {
      for (const f of e.fields) {
        if (f.pii === cls) out.push({ entity: e.name, field: f });
      }
    }
    return out;
  }

  sourcesFor(entityName: string): SourceDescriptor[] {
    const out: SourceDescriptor[] = [];
    for (const s of this.sources.values()) {
      if (s.producesEntities.includes(entityName)) out.push(s);
    }
    return out;
  }

  // Introspection helpers for CLI / admin panel.
  toJSON() {
    return {
      version: this.version,
      entities: [...this.entities.values()],
      sources: [...this.sources.values()],
    };
  }
}

export const registry = new RegistryImpl();

// Convenience re-export.
export type { EntityDescriptor, FieldDescriptor, SourceDescriptor } from './types';
