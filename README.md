# TamoNest — Focus, Themes & Virtual Pet

**TamoNest** is a lightweight, offline-first **Chrome Extension (Manifest V3)** that turns everyday browsing into a calm, gamified productivity workspace.

## Features

- **Background Pomodoro Timer:** Persistent 25m Focus / 5m Break sessions powered by `chrome.alarms` (keeps running even when the Popup is closed).
- **Quick Tasks + XP Loop:** Track daily tasks with progress bars and earn `+10 XP` per completed task (with anti-cheat protection).
- **Theme Studio & Website Profiles:** 6 built-in themes (Midnight, Forest, Sunset, Ocean, Lavender, Warm Paper), Dark/Light mode toggle, debounced Accent Color picker, and per-website saved profiles.
- **Floating Virtual Pet (Shadow DOM):** Interactive companion across webpages with Walking, Sitting, and Sleeping animations, drag-and-drop movement, hide/show toggle, live focus reactions, and XP-based evolution.
- **Smart Reminders:** Background desktop notifications for Water (hydration), Eye-Rest (20-20-20 rule), and Pomodoro session alerts.
- **Settings Dashboard (Options Page):** Manage account sign-in, Cloud Backup/Restore (Pro), reminder schedules, pet name, and saved website profiles.

## Free vs. Pro Tiers

| Feature | Free | Pro |
| :--- | :--- | :--- |
| Pomodoro Timer & Smart Reminders | Included (fixed intervals) | Included + custom intervals |
| Active Quick Tasks | Up to 5 active tasks | Unlimited |
| Website Theme Profiles | Up to 3 websites | Unlimited |
| Virtual Pet Evolution | Up to Level 3 | Up to Level 5 |
| Cloud Backup & Sync | Local-only | Multi-device Cloud Sync |

## Architecture Overview

TamoNest follows a 4-part isolated **Manifest V3** architecture:

- **`src/popup/`** — Quick daily controls (Focus, Tasks, Themes, Pet XP bar).
- **`src/options/`** — Full-tab Settings Dashboard (Account, Sync, Reminders, Profiles).
- **`src/background/`** — Event-driven Service Worker (`chrome.alarms`, notifications, API/Auth layer, message router).
- **`src/content/`** — Lightweight (`~3.3 kB` gzipped) Shadow DOM Virtual Pet + CSS-injection-safe webpage Theme Applier.
- **`src/shared/`** — Shared TypeScript types, `chrome.storage.local` helpers, security validators, and API/Auth clients.

## Tech Stack

- **UI & Styling:** React, TypeScript, Tailwind CSS v4, Lucide Icons
- **Build & Extension Tooling:** Vite, CRXJS (`@crxjs/vite-plugin`), Manifest V3
- **Testing:** Vitest

## Local Development Setup

### 1. Install dependencies
```bash
npm install