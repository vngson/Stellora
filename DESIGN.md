---
name: Stellora — Faedra family UI
description: Private family location sharing using Faedra/Perlora's established visual system.
colors:
  primary: "#a32c24"
  primary-dark: "#d37865"
  background: "#f8f3eb"
  background-dark: "#211916"
  card: "#fffdfa"
  card-dark: "#30231f"
  foreground: "#352722"
  foreground-dark: "#f7e9d9"
  muted-foreground: "#75665d"
  muted-foreground-dark: "#c5afa0"
  border: "#e5d9cb"
  input: "#b9a597"
  heritage-gold: "#bd934a"
  success: "#28684c"
  success-dark: "#8fc8aa"
typography:
  display:
    fontFamily: "Georgia, Times New Roman, serif"
    fontSize: "30px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.7px"
  body:
    fontFamily: "Lexend, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.6
  auth-title:
    fontFamily: "Lexend, Arial, sans-serif"
    fontSize: "25px"
    fontWeight: 600
    lineHeight: 1.4
rounded:
  control: "10px"
  panel: "14px"
  dialog: "16px"
spacing:
  compact: "8px"
  group: "16px"
  panel: "22px"
  screen: "28px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.card}"
    rounded: "{rounded.control}"
    height: "42px"
  input:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.control}"
    height: "42px"
---

## Overview

User-approved direction: follow Faedra styling throughout Stellora. The visual authority is the local Faedra/Perlora implementation: `apps/perlora/DESIGN.md`, `src/app/globals.css`, `src/app/faedra.css`, and its UI button/table/empty-state/pagination/dialog components. Stellora's supplied logo remains unchanged. This supersedes the original HTML's red-sidebar/system-body styling; the original HTML remains archived in `docs/reference/` for feature/history reference.

Source of truth for shipped styling: `apps/web/app/faedra-theme.css`, built on the existing functional layout in `globals.css`. Operate mode: prioritize legible location status, safe privacy controls and clear administration.

## Colors

Use Faedra's warm ivory surfaces, oxblood text, vermilion primary actions and restrained heritage gold. Dark mode follows Perlora's oxblood-brown surfaces, warm ivory text and salmon primary. Use semantic success/warning/destructive colors with explicit text; color alone does not express account or sharing status.

## Typography

Locally hosted Lexend carries body copy, controls, labels and tables, including Vietnamese. Georgia carries page and section headings; authentication/dialog titles use Lexend. The three Lexend subsets and OFL license are copied unchanged from Faedra/Perlora's public fonts. No remote font requests.

## Layout

Desktop retains Stellora's map-first workspace with a 238px neutral sidebar and 72px header. Tablet narrows the sidebar; phones use horizontally scrollable labelled navigation, a visible family selector and stacked content. Account records become labelled cards on phones. Search/filter controls form one aligned grid. Pagination has one primary previous/next pair; extra 100-account groups appear only when needed.

## Elevation & Depth

Use Faedra's soft, restrained panel and overlay shadows with thin warm boundaries. Keep theme-switch button backgrounds immediate to avoid low-contrast intermediate states. Map camera motion respects reduced-motion preferences and does not recenter on every polling refresh.

## Shapes

Use control/panel/dialog radii from the frontmatter. Inputs have the stronger Faedra input boundary. Maintain visible focus, at least 44px phone action targets and 48×44 switch hit areas.

## Components

- Dropdowns adapt Faedra/Perlora's Base UI Select with the same trigger/value, positioned popup, highlighted options and check indicator. Use Stellora tokens and existing SVG icons instead of importing Tailwind. Reuse `apps/web/components/Dropdown.tsx` for family/device selectors, filters and account forms; preserve keyboard navigation, labels and form values. Menus inside native dialogs portal into the dialog's top layer.
- EmptyState adopts Faedra's icon/title/description/next-action pattern, with Stellora copy.
- Dialogs use native focus containment, accessible names, explicit action labels and destructive treatment. Busy submissions cannot be dismissed midway. Password fields support show/hide.
- Settings keep location consent distinct from history consent; history sharing stays disabled until location sharing is enabled.
- Admin tables distinguish loading/error/empty and provide refresh. Audit rows show Vietnamese actions and resolved names rather than raw IDs.
- Browser favicon/ICO and home-screen icons derive from the original Stellora artwork; regenerate with `node scripts/generate-brand-assets.mjs`.

## Do's and Don'ts

Do reuse Faedra's tokens and component behavior. Keep the original Stellora logo, real Supabase integration and explicit privacy rules. Do not reintroduce a red-sidebar/system-font style over the current Faedra theme. Do not place credentials, internal IDs or implementation details in primary user flows. Never treat screenshots with fixtures as proof of production Auth or hardware behavior.
