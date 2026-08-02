import { requireSession, isOwner , hasWsRole } from '@/lib/auth';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function DebugPlaybookPage() {
  const session = await requireSession();
  if (!await hasWsRole(session, 'FOUNDER')) redirect('/dashboard');

  return (
    <div className="max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold mb-1">🧪 Debug Playbook — MASTERMIND</h1>
      <p className="muted text-sm mb-6">
        Full-flow bước-từng-bước để fix / upgrade / debug mọi chức năng &amp; panel trong LPP + LKCRM.
        Áp dụng nguyên tắc KISS + scope hẹp. Chỉ MASTERMIND (Jason) thấy trang này.
      </p>

      <Section title="🔒 7 nguyên tắc bất di bất dịch">
        <ol className="list-decimal ml-6 space-y-2 text-sm">
          <li><strong>Scope hẹp một block</strong> — user nói "sửa X" → chỉ đụng block X. KHÔNG refactor hàng xóm, KHÔNG rename cleanup.</li>
          <li><strong>Khóa cơ chế khi user OK</strong> — user confirm "ổn" cho scope A → treat như CONTRACT, cấm sửa A tới khi cho phép.</li>
          <li><strong>Xin dump trước khi code</strong> — không suy đoán DOM. Bảo user dump HTML element + trạng thái trước/sau tương tác.</li>
          <li><strong>Restore cơ chế cũ + thêm fallback</strong>, KHÔNG viết lại. Guard: <code>if (!selectorCũ) → fallback</code>.</li>
          <li><strong>Version bump + steps log rõ ràng</strong> — mỗi fix = 1 version. Board log ghi step name cụ thể (VD <code>focus:picked-clicks</code>).</li>
          <li><strong>Ship xong → hỏi 5 câu phụ</strong> (2026-07-31) — edge case / retry / follow-up / bảo mật / UX — TRƯỚC khi khóa scope.</li>
          <li><strong>Regression = so 2 HTML dump</strong> (2026-08-01) — user báo "trước chạy được giờ không", PHẢI so cũ vs mới. Angular ID suffix rotate ≠ bug. Structure change mới là bug.</li>
        </ol>
      </Section>

      <Section title="⚙️ Cross-window popup dismiss pattern (2026-08-01)">
        <p className="text-sm mb-2">Google reauth / OAuth popup mở tab/window mới — click retry PHẢI:</p>
        <ol className="list-decimal ml-6 space-y-1 text-sm">
          <li><strong>Wait ≥3s sau click</strong> (Google dismiss animation + cross-window mở chậm)</li>
          <li><strong>Dual signal check</strong>: popup gone <em>HOẶC</em> new tab appeared cross-window</li>
          <li><strong>Max attempts 6</strong> — không spam infinite</li>
          <li><strong>Pre-check</strong>: nếu tab cross-window đã open → skip click hoàn toàn</li>
          <li><strong>Log attempts + signals</strong> để debug nếu fail</li>
        </ol>
        <p className="text-xs muted mt-2">Case study: Confirm-you popup v1.0.187→189. Single signal + 700ms = spam 6 clicks. Dual + 3s = ok 1 click.</p>
      </Section>

      <Section title="🔄 Workflow chuẩn cho mỗi bug report">
        <ol className="list-decimal ml-6 space-y-2 text-sm">
          <li><strong>Xác định scope</strong> — user report "X không được" → xác nhận X = block/function nào cụ thể</li>
          <li><strong>Xin dump nếu chưa có</strong> — HTML element bug, DOM state trước/sau tương tác</li>
          <li><strong>Đọc code hiện tại của scope</strong> — tìm exact line bug</li>
          <li><strong>Fix minimum</strong> — patch chỗ đó thôi, giữ mọi thứ khác</li>
          <li><strong>Version bump + log</strong> — user biết đang test bản nào, fix gì</li>
          <li><strong>Chờ user confirm "ổn"</strong> — mới khoá scope + qua bug tiếp</li>
        </ol>
      </Section>

      <Section title="🎯 Selector Tier System (Google Ads DOM)">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
              <th className="text-left py-2 pr-3">Tier</th>
              <th className="text-left py-2 pr-3">Anchor</th>
              <th className="text-left py-2">Stability</th>
            </tr>
          </thead>
          <tbody className="text-xs">
            <TierRow tier="1a" anchor="URL currentStep param (e.g. currentStep=keywords_and_ads)" stab="★★★★★ Google Angular router" />
            <TierRow tier="1b" anchor="Custom element tag (<languages>, <sitelink-asset-editor>, <callout-panel>)" stab="★★★★★ semantic contract" />
            <TierRow tier="2a" anchor="Stable class prefix (.location-suggest-popup, .path1-rsa)" stab="★★★★ hiếm đổi" />
            <TierRow tier="2b" anchor="material-button.class-name (.add-button, .btn-yes, .close-button)" stab="★★★★ stable component API" />
            <TierRow tier="3a" anchor="aria-label exact match (Location options, Callouts, Sitelink text)" stab="★★★ có thể i18n" />
            <TierRow tier="3b" anchor="Text content match (button text 'Save', 'Create', 'Apply')" stab="★★ i18n changes text" />
            <TierRow tier="4" anchor="ID hash (aB6BC048E-...)" stab="★ đổi mỗi render" />
          </tbody>
        </table>
        <p className="text-xs muted mt-3">
          <strong>Luôn ưu tiên Tier 1 → 3.</strong> Tier 4 chỉ dùng trong 1 session (aria-labelledby lookup ngay lập tức).
        </p>
      </Section>

      <Section title="⚠️ Common Traps (Google Material Angular)">
        <div className="space-y-3 text-sm">
          <TrapBox title="material-icon text prefix" body="material-icon render <i>add</i> font ligature → textContent của material-button = 'add' + label thật. Regex phải cover: /^(?:\+|add|add_circle)?\s*headline/i" />
          <TrapBox title="material-radio textContent dính icon" body="textContent của <material-radio> = 'radio_button_unchecked' + label. Query .content div child trực tiếp thay vì textContent." />
          <TrapBox title="norm() collapse \\s+ → 1 space" body="Regex /^X$/im mất line boundary. Không dùng regex trên body.innerText đã norm — dùng URL guard hoặc heading role query." />
          <TrapBox title="Enter KHÔNG commit trong autocomplete" body="Google Location picker: Enter không select. Phải click material-button.add DOM trực tiếp." />
          <TrapBox title="Angular ng-if content" body="Collapsed panel (.main.hidden) KHÔNG có form fields trong DOM. Phải expand trước khi query input." />
          <TrapBox title="InputEvent vs Event" body="Angular ngModel listens InputEvent(inputType,data). Fire cả 3: focus → setter + InputEvent → blur. Xem setInputValue helper." />
          <TrapBox title="MV3 ISOLATED CSP block eval" body="chrome.scripting.executeScript func phải standalone. Không import, không closure. Inline helpers vào mỗi page fn." />
        </div>
      </Section>

      <Section title="📋 Full flow: fix bug 1 panel step-by-step">
        <ol className="list-decimal ml-6 space-y-3 text-sm">
          <li>
            <strong>User report bug</strong> — VD: "Panel X, nút Y không click được"
            <div className="muted text-xs mt-1">→ Xác nhận: X = scope nào? Y = element cụ thể?</div>
          </li>
          <li>
            <strong>Xin dump</strong>
            <div className="muted text-xs mt-1">→ HTML element Y + parent container (nếu có collapse/modal)</div>
          </li>
          <li>
            <strong>Locate code</strong>
            <div className="muted text-xs mt-1">
              → <code>Grep pattern='X.*Y' path='src/'</code> → tìm block hiện tại xử lý Y
            </div>
          </li>
          <li>
            <strong>Phân tích lỗi</strong>
            <div className="muted text-xs mt-1">
              → Selector đổi? Text i18n? Timing race? Event type sai? Fill 4 category trap trên
            </div>
          </li>
          <li>
            <strong>Fix minimum</strong>
            <div className="muted text-xs mt-1">
              → Chỉ đổi 1 block, dùng Tier 1-2 selector. Không đụng helper shared, không refactor
            </div>
          </li>
          <li>
            <strong>Bump manifest.json version</strong>
            <div className="muted text-xs mt-1">→ Format: <code>1.0.NNN-panel-scope-what-fix</code></div>
          </li>
          <li>
            <strong>Push steps log rõ ràng</strong>
            <div className="muted text-xs mt-1">→ Log <code>scope:action-result</code> mỗi bước quan trọng</div>
          </li>
          <li>
            <strong>User reload → test → confirm "ổn"</strong>
            <div className="muted text-xs mt-1">→ Nếu fail → dump lại + iterate. Nếu OK → khóa scope + qua bug tiếp</div>
          </li>
          <li>
            <strong>Commit khi feature complete</strong>
            <div className="muted text-xs mt-1">
              → Rule <code>feedback_ship_online_first</code>. Message format <code>feat(scope): summary (v1.0.NNN)</code>
            </div>
          </li>
        </ol>
      </Section>

      <Section title="🧩 Per-panel debug entry points">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
              <th className="text-left py-2 pr-3">Panel</th>
              <th className="text-left py-2 pr-3">File chính</th>
              <th className="text-left py-2 pr-3">Guard anchor</th>
              <th className="text-left py-2">Test mode</th>
            </tr>
          </thead>
          <tbody className="text-xs">
            <PanelRow
              name="$CAMP wizard M1-M8"
              file="src/background/actions-camp.js"
              guard="URL currentStep param (search-max, keywords_and_ads, review, budget, ...)"
              test="🧪 Test mode toggle — stop sau Callouts trước wait-10s + Done"
            />
            <PanelRow
              name="Verify docs"
              file="src/background/actions-verify.js"
              guard="URL /aw/documentupload + h1/h2 anchor"
              test="Debug modal manual step-by-step"
            />
            <PanelRow
              name="Account List"
              file="src/background/actions-accounts.js + service-worker.js"
              guard="RPC whitelist 5 endpoint /aw/_/rpc/"
              test="Legacy 🐢 vs Parallel ⚡ Quick Refresh"
            />
            <PanelRow
              name="LKCRM web (settings)"
              file="src/app/(dash)/settings/*"
              guard="requireSession() + hasAtLeast(role, min)"
              test="Login as OWNER (mastermind) → localhost:3000"
            />
          </tbody>
        </table>
      </Section>

      <Section title="🔑 Login as MASTERMIND">
        <div className="space-y-3 text-sm">
          <div className="card p-4" style={{ background: 'var(--surface-2)' }}>
            <div className="font-semibold mb-2">Default seed credentials</div>
            <div className="font-mono text-xs">
              email: <span className="font-bold">owner@luckycrm.local</span>
              <br />
              password: <span className="font-bold">lucky123</span>
              <br />
              role: <span className="font-bold">OWNER</span> (= MASTERMIND functionally, ROLES enum chưa thêm MASTERMIND riêng)
            </div>
          </div>
          <div className="text-xs muted">
            <strong>Nếu prod seed dùng env khác:</strong> SSH droplet SGP1 (178.128.62.210) →{' '}
            <code>psql</code> vào db → check bảng <code>User</code> → reset password bằng bcrypt hoặc chạy lại{' '}
            <code>SEED_ADMIN_PASSWORD=xxx npx prisma db seed</code>.
          </div>
          <div className="text-xs muted">
            <strong>2FA:</strong> nếu prod bật 2FA nhưng chưa scan QR → login lần đầu sẽ được request setup. Nếu đã bật mà mất device → cần backup code (đã save khi enable) hoặc reset qua db.
          </div>
        </div>
      </Section>

      <Section title="💾 Memory reference">
        <ul className="list-disc ml-6 space-y-1 text-xs">
          <li><code>feedback_debug_scope_narrow_kiss</code> — 5 nguyên tắc cứng + workflow</li>
          <li><code>feedback_google_material_selectors</code> — 6 trap Google Material</li>
          <li><code>feedback_ui_upgrade_playbook</code> — 10 section UI upgrade</li>
          <li><code>feedback_ship_online_first</code> — commit + push khi feature complete</li>
          <li><code>project_panel_camp_iter_final</code> — case study v1.0.138→175</li>
          <li><code>project_verify_master_playbook</code> — Verify panel architecture</li>
          <li><code>project_account_list_v1</code> + <code>v2_expansion</code> — Account List roadmap</li>
        </ul>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 mb-6">
      <h2 className="text-lg font-semibold mb-3">{title}</h2>
      {children}
    </section>
  );
}

function TierRow({ tier, anchor, stab }: { tier: string; anchor: string; stab: string }) {
  return (
    <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
      <td className="py-2 pr-3 font-mono font-bold">{tier}</td>
      <td className="py-2 pr-3 font-mono">{anchor}</td>
      <td className="py-2">{stab}</td>
    </tr>
  );
}

function TrapBox({ title, body }: { title: string; body: string }) {
  return (
    <div className="border-l-2 pl-3" style={{ borderColor: 'var(--fire, #d94f4a)' }}>
      <div className="font-semibold">{title}</div>
      <div className="muted text-xs mt-1">{body}</div>
    </div>
  );
}

function PanelRow({ name, file, guard, test }: { name: string; file: string; guard: string; test: string }) {
  return (
    <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
      <td className="py-2 pr-3 font-semibold">{name}</td>
      <td className="py-2 pr-3 font-mono text-xs">{file}</td>
      <td className="py-2 pr-3 muted">{guard}</td>
      <td className="py-2 muted">{test}</td>
    </tr>
  );
}
