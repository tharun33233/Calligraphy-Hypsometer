# G1429: Calligraphy Hypsometer

A responsive, four-level HTML5 Canvas arcade game built with plain HTML, CSS, and JavaScript. Game artwork is drawn locally or loaded from the included `assets/` directory; there are no runtime package or network dependencies.

## Run

Open `index.html` in a modern browser. Progress, best scores, unlocked scrolls, and sound preferences are saved in browser `localStorage`.

## Controls

- **← / →** or **A / D**: adjust the hypsometer sight
- **↑ / ↓** or **1–4**: choose a vertical shaft
- **Space** or a canvas click: make a measurement stroke
- **Esc**: pause or resume
- **H** or the **Guide** button: show or hide contextual player assistance
- **R**: restart the current scroll
- **Mouse**: drag across the canvas to adjust the sight

Match the marked angle, select the indicated shaft, wait for a moving ink blot to clear the target, then make one clean stroke. Clean chains add score and extend timed levels.
The in-game field companion gives step-specific angle and shaft directions, points out when an ink blot is blocking the target, and explains how to finish each scroll.

## Scrolls

1. Parchment Practice Studio — safe alignment and stroke tutorial
2. Blotting Ink Workshop — two shafts, moving ink, countdown, and exit
3. Illuminated Scroll Archive — three routed shafts and precision targets
4. Grand Calligraphy Atelier — four shafts and the master trial

Use the Settings page to adjust or mute generated sound effects and reset saved progression. Each scroll is unlocked by completing the previous one.
