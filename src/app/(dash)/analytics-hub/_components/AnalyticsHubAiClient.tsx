'use client';

// K-MONEY-GRAIN kỳ 4 · δ · client island around AiPanel.

import { AiPanel } from '@/components/analytics-hub';
import type { AiProviderRow, AiScopeRow } from '@/lib/analytics-hub/ai-providers.d.mts';

export type AnalyticsHubAiClientProps = {
  providers: readonly AiProviderRow[];
  scopes: readonly AiScopeRow[];
  defaultProviderId: string;
};

export function AnalyticsHubAiClient(props: AnalyticsHubAiClientProps) {
  return (
    <AiPanel
      variant="ahub"
      providers={props.providers}
      scopes={props.scopes}
      defaultProviderId={props.defaultProviderId}
    />
  );
}
