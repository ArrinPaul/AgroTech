# Design System — Universal Inventory & Warehouse Operations Platform

## 1. Visual Identity & Tone

**Direction:** Calm, trustworthy operational software ("Operational Ledger"). Built for warehouse managers, inventory planners, and floor operators across industries (Agriculture, General, Retail, Manufacturing, Cold Chain) who spend hours scanning capacities, stock levels, and ledger movements.

- **Neutral-led:** 90%+ of the interface uses warm stone and slate neutrals. Color is reserved for primary actions, active navigation, and semantic status.
- **Borders over shadows:** Structure comes from crisp `1px` borders, subtle surface elevation steps, and generous whitespace — never glow shadows, glassmorphism, or decorative gradients.
- **Legible data density:** Tabular numbers (`tabular-nums`) and monospace alignment for quantities, capacities, percentages, and timestamps.
- **Plain, calm copy:** Sentence case, active verbs, no exclamation marks, no marketing hype, no emojis. Consistent core nouns: **Warehouse**, **Item** (themed per industry preset), **Resource / Supply**, **Allocation**, **Stock Movement**.

---

## 2. Color Palette & Tokens

Implemented as Tailwind 4 `@theme` tokens and `:root` / `.dark` CSS custom properties in `frontend/src/index.css`.

### Neutrals
| Token | Light Mode | Dark Mode | Usage |
|---|---|---|---|
| `--color-bg` | `#F6F7F5` | `#0E1110` | App canvas background |
| `--color-surface` | `#FFFFFF` | `#161A18` | Cards, tables, dialogs |
| `--color-surface-subtle` | `#F0F2EF` | `#1D221F` | Table headers, secondary panels, hover |
| `--color-border` | `#DDE2DC` | `#282F2B` | Primary 1px borders & dividers |
| `--color-border-strong` | `#C5CDC3` | `#37413B` | Input borders, focus/hover edges |
| `--color-text` | `#161B18` | `#EEF1EE` | Primary headings & body |
| `--color-text-secondary` | `#4A544E` | `#A7B2AB` | Secondary labels & metadata |
| `--color-text-muted` | `#69756E` | `#7D8982` | Captions, placeholders (AA compliant) |

### Single Brand Accent (Forest Pine)
| Token | Light Mode | Dark Mode | Usage |
|---|---|---|---|
| `--color-accent` | `#1E6B47` | `#34A874` | Primary buttons, active nav, focus rings |
| `--color-accent-hover` | `#175538` | `#43BC86` | Hover state for primary actions |
| `--color-accent-subtle` | `#EBF5F0` | `#152E22` | Active nav pill, subtle highlights |
| `--color-accent-text` | `#155235` | `#6ED4A4` | Text on subtle accent surfaces |

### Semantic Status Colors
| Status | Light Mode (Text / Bg / Border) | Dark Mode (Text / Bg / Border) |
|---|---|---|
| **Success** | `#166534` / `#ECFDF3` / `#BBF7D0` | `#6EE7B7` / `#0F291E` / `#1D4D38` |
| **Warning** | `#92400E` / `#FFFBEB` / `#FDE68A` | `#FCD34D` / `#2A210D` / `#523E14` |
| **Danger** | `#991B1B` / `#FEF2F2` / `#FECACA` | `#FCA5A5` / `#2D1414` / `#592323` |
| **Info** | `#1E40AF` / `#EFF6FF` / `#BFDBFE` | `#93C5FD` / `#122038` / `#233C66` |

### Chart Palette (5-Color Accessible Series)
- `--chart-1`: `#1E6B47` (Forest Pine — primary metric / healthy stock)
- `--chart-2`: `#2563EB` (Slate Blue — secondary series / growing)
- `--chart-3`: `#B45309` (Amber Ochre — warning / harvested)
- `--chart-4`: `#0F766E` (Deep Teal — stored / cumulative)
- `--chart-5`: `#B91C1C` (Terracotta Red — critical / depleted)
- `--chart-grid`: `#E5E9E4` (Light) / `#252C28` (Dark)
- `--chart-track`: `#EDF0EC` (Light) / `#222825` (Dark)

---

## 3. Typography

- **UI & Headings:** `"Plus Jakarta Sans"`, system-ui, sans-serif (`--font-sans`)
- **Telemetry, IDs & Numbers:** `"IBM Plex Mono"`, ui-monospace, monospace (`--font-mono`)

| Role | Size / Line-Height | Weight | Tracking |
|---|---|---|---|
| Page Title (`h1`) | `1.5rem` (24px) / `1.25` | `600` | `-0.02em` |
| Section Title (`h2`) | `1.0625rem` (17px) / `1.35` | `600` | `-0.01em` |
| Card / Table Header | `0.875rem` (14px) / `1.4` | `600` | `0` |
| Body | `0.875rem` (14px) / `1.5` | `400` | `0` |
| Caption / Table Meta | `0.75rem` (12px) / `1.4` | `500` | `0.01em` |
| KPI Figure | `1.75rem` (28px) / `1.15` | `600` | `-0.02em`, `tabular-nums` |

---

## 4. Spacing, Radii & Elevation

- **Spacing:** 4px base grid (`4, 8, 12, 16, 20, 24, 32, 40, 48px`). Page padding `24px` desktop, `16px` mobile.
- **Radii:**
  - `--radius-sm`: `6px` (buttons, inputs, badges, pills)
  - `--radius-md`: `8px` (cards, dropdowns, tooltips)
  - `--radius-lg`: `12px` (dialogs, drawers)
- **Elevation:** Flat 1px borders (`1px solid var(--color-border)`) for cards and tables. Minimal `0 8px 24px rgba(0,0,0,0.08)` shadow reserved strictly for floating popovers, dialogs, and drawers.

---

## 5. Iconography & White-Labeling

- **Icons:** `lucide-react` exclusively (`16px` inline/button, `18px` nav, `20px` header). Never mix emoji glyphs or custom SVG shapes for UI icons.
- **White-Label Config:** `frontend/src/config/brand.ts` centralizes `name`, `tagline`, `logoMark`, and optional `accentColor` override so clients can rebrand in one file.

---

## Localization

All visible text goes through `react-i18next`. English is the source language and Hindi is the second locale.

- **Files:** `frontend/src/i18n/locales/en.ts` and `hi.ts`. The Hindi file is typed against the English one, so a missing or extra key fails the type check, and `i18n.test.ts` also checks empty values and matching `{{placeholders}}`.
- **Keys:** grouped by area (`nav`, `common`, `dashboard`, `account`, ...). Reuse a `common.*` key before adding a duplicate.
- **Values in sentences:** use placeholders, never string concatenation (`t("lots.created", { number })`), because word order differs between languages.
- **Labels in constants:** a module-level constant cannot call the hook, so use a getter that reads the active language when it is rendered: `get label() { return i18n.t("nav.items"); }`.
- **Dates, numbers and currency:** use `formatDate`, `formatNumber` and `formatCurrency` from `frontend/src/i18n`.
- **Ratchet:** `npm run i18n:check` counts hardcoded UI strings and fails if the count rises above `frontend/i18n-baseline.json` (now 0). It is a heuristic scan, so review new JSX by eye as well.
- **Not translated on purpose:** messages thrown by the server (they stay English), the Agriculture preset terms in `frontend/src/config/domain.ts`, and the marketing landing page.
