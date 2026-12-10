# StarRupture Base Designer

A free, client-side **2D spatial base planner, thermal monitor, and production/rail simulator** for *StarRupture*, built with React, TypeScript, and Vite for zero-cost static hosting on **GitHub Pages**.

## Features

- **Multiple Base Cores & Levels (Lv.1–Lv.8):** Place any number of Base Cores across the grid, select/upgrade their level (`1,000` up to `100,000` cooling capacity), and visualize coverage radii.
- **Thermal & Heat Warnings:** Real-time per-core heat gauges with `OK` (`<75%`), `WARNING` (`75–89%`), `CRITICAL` (`90–100%`), and `OVERHEATED` (`>100%`) alerts, Base Core Amplifier (`v.1` / `v.2`) cooling bonuses, multi-core overlap heat detection (`2×`), and unshielded building warnings (`!`).
- **All Buildings & All Versions:** Full categorized palette (Extraction, Refining, Manufacturing, Power, Thermal, Storage, Logistics, Defense, Structural) with in-place version upgrading (`v.1`, `v.2`, etc.) and multi-floor stacking (`F0`–`F3`).
- **All Rail Versions & Speed Simulation:** Connect buildings with `Rail v.1` (120/m), `Rail v.2` (240/m), `Rail v.3` (480/m), `Multirail 3` (720/m), or `Multirail 5` (1,200/m) and get live bottleneck alerts with 1-click rail tier upgrades.
- **Production Numbers & Power Grid:** Live recipe throughput scaled by building version speed multipliers, net item balance (highlighting deficits), and net power (`MW`).
- **Patch-Ready & Portable:** Autosaves to `localStorage`, supports JSON export/import for both base designs and custom game-data catalog patches.

## Local Development

```bash
npm install
npm run dev
```

### Verification Commands

```bash
npm run typecheck
npm test
npm run build
```

## Free Hosting on GitHub Pages

This repository includes [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) and `base: './'` in `vite.config.ts`:

1. Push this repository to GitHub (`main` branch).
2. In GitHub: **Settings → Pages → Build and deployment → Source** → select **GitHub Actions**.
3. Every push to `main` automatically runs typecheck, tests, Vite build, and publishes `dist/` for free at `https://<your-username>.github.io/<repo-name>/`.
