// K-MONEY-HF-δ-2 · Analytics Hub v8 · SPEC aside atom (RSC)
// Canonical lines 121/173/215/278/310/388/438: <aside data-noprint="1"> Geist Mono 11px
// #64748b · bg #f8fafc · border-left 2px solid #cbd5e1 · padding 8px 12px · max-width 360px
// · white-space:pre-line. Rendered inside the section-head flex row (right side), guarded
// by the shell's showSpec prop (canonical default true).

export type SpecAsideProps = {
  text: string;   // multi-line SPEC copy · '\n' preserved by white-space:pre-line
};

export function SpecAside({ text }: SpecAsideProps) {
  return (
    <aside className="ahub-spec" data-noprint="1">
      {text}
    </aside>
  );
}
