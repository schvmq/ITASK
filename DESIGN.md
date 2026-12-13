---
name: ITASK Design System
description: High-clarity institutional governance workspace with #0F171E dark-ink rail, Warm Ember (#C94A0C) action accents, Archivo/IBM Plex typography, tabular numerals, and flat hairline card boundaries.
colors:
  primary: "#C94A0C"
  primary-dark: "#AE3E08"
  primary-active: "#923306"
  ink-rail: "#0F171E"
  surface-light: "#FFFFFF"
  bg-light: "#F6F7F9"
  soft-light: "#F0F2F5"
  border-light: "#DFE4EA"
  text-light: "#111820"
  muted-light: "#4B5866"
  surface-dark: "#0F1216"
  bg-dark: "#14181F"
  soft-dark: "#1E232B"
  border-dark: "#262626"
  text-dark: "#F3F4F6"
  muted-dark: "#9CA3AF"
  success: "#126B46"
  warning: "#8F4F00"
  danger: "#B42318"
typography:
  headline:
    fontFamily: "Archivo, IBM Plex Sans, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Archivo, IBM Plex Sans, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "IBM Plex Sans, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  mono:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.primary-dark}"
---

## Overview

ITASK operates in **Operate mode**: `#0F171E` dark-ink sidebar rail over `#F6F7F9` canvas with `#FFFFFF` flat `1px` bordered surfaces, crisp typographic hierarchy (`Archivo` headings, `IBM Plex Sans` UI copy, and `IBM Plex Mono` `.tabular-nums` strictly for dates/counts/ratios), and Warm Ember (`#C94A0C`) reserved strictly for active focus, current nav selection, and primary actions.

## Colors

- **Primary:** Warm Ember (`#C94A0C` default / `#AE3E08` hover). Never use saturated orange as decorative background fills.
- **Surfaces:** `--canvas` (`#F6F7F9`) behind `--surface` (`#FFFFFF`) cards, `--soft-surface` (`#F0F2F5`) nested controls, and `--ink` (`#0F171E`) navigation rail.
- **Semantic:** Emerald (`#126B46`) for completed/verified, Amber (`#8F4F00`) for warning/attention, Crimson (`#B42318`) for overdue/returned/errors.

## Typography

Fixed `px` scale (`26px` H1, `18px` H2, `16px` H3, `14px` body, `11px–12px` metadata) with tabular numerals on deadlines, scores, and counts.

## Layout

Persistent 240px desktop dark-ink sidebar (collapsible to 72px) + 56px sticky topbar (`Jump to event, task, or member Ctrl K` + `Join event` + single primary CTA), `max-w-7xl` content container, and 64px fixed bottom mobile bar (`< 768px`).

## Elevation & Depth

Flat tonal layering with `1px solid var(--border)` (`box-shadow: none` on cards and dialogs; `--shadow-xs` only on floating popovers/dropdowns). No side-tab thick left/right accent borders on cards.

## Shapes

Consistent radii: `6px` small chips/buttons, `8px` inputs/buttons/nav pills, `12px` cards/modals, `full` pills for status badges and avatars.

## Components

Shared primitives live in `frontend/resources/js/Components/` (`Button`, `Card`, `Badge`, `Modal`, `Alert`, `Tabs`, `Pagination`, `EmptyState`, `CommandPalette`).

## Do's and Don'ts

- **Do:** Reference semantic CSS custom properties (`--card`, `--surface`, `--soft-surface`, `--text`, `--muted`, `--border`, `--primary`) so light and dark modes stay balanced.
- **Don't:** Reference undefined CSS variables like raw `--surface` without token definitions, mix raw `slate-*` utility colors into tokenized panels, or hide key workflows behind keyboard-only shortcuts.
