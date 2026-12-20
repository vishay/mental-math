# Numera — Mental Math Studio

A crisp, zero-dependency mental math brain training web app with adaptive difficulty, instant strategy shortcuts, and local progress analytics.

## Features

- **Training Modes:** Sprint (`30s` / `60s` / `2m`), Precision (`10` / `20` / `50` questions), Zen (untimed with live hints), and a deterministic daily 3-stage **Daily Workout**.
- **Operations:** Addition, Subtraction, Multiplication, clean integer Division, Squares & Square Roots, and clean integer Percentages.
- **Difficulty & Custom Ranges:** Warm-up, Steady, Sharp, Grandmaster, and **Adaptive** scaling, plus custom operand max ranges.
- **Smart Strategy Hints & Tricks Library:** Operand-specific mental math shortcuts for live Zen hints, post-session review, and 8 drillable technique cards.
- **Local Progress & Analytics:** XP/level progression, daily streaks, per-operation mastery, 28-day activity heatmap, speed/accuracy trend charts, and one-click **Train weakest** / **Retry Missed** drills (stored in `localStorage`).
- **Keyboard-First & Touch-Friendly:** Auto-advance on exact match, Web Audio feedback (mutable), light/dark themes, and an on-screen keypad.

## Run Locally

No build step required. Serve the directory with any static HTTP server, for example:

```bash
python3 -m http.server 8765
```

Then open `http://localhost:8765`.

## Deploy to Render

This repository includes a [`render.yaml`](render.yaml) Blueprint configured as a Render **Static Site** publishing `.`.

1. Push this repo to GitHub.
2. On [Render](https://dashboard.render.com/), choose **New → Blueprint** (or **New → Static Site**) and select this repository.
3. Render publishes the root directory directly with zero build command required.
