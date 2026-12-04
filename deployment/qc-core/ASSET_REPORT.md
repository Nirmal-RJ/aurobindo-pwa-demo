# QC Core staged asset report

Generated locally; no upload or deployment.

- Files: 1481
- Total uncompressed file bytes: 355316055 (338.86 MiB). This is the full deployment, not one user's download.
- Root service-worker precache: 190 unique paths, 32.90 MiB uncompressed. Games may separately preload additional packages after launch; repeat visits depend on cache state/version changes.
- All staged files were SHA-256 compared against source. No game or UI source was rewritten.
- Media fallback files are retained so existing offline/fallback behavior is preserved. YouTube-first playback does not itself download those fallback videos.

## By directory

| Directory | Uncompressed size |
|---|---:|
| assets/see-saw-assets | 51.84 MiB |
| assets/test-tube-game-assets | 41.69 MiB |
| assets/pill-game-video-assets | 31.57 MiB |
| assets/rocket-game-assets | 28.24 MiB |
| assets/solvent-master-game-assets | 27.89 MiB |
| assets/my-carz-game-assets | 24.01 MiB |
| assets/sample-preparation-game-assets | 19.37 MiB |
| assets/match-it-blast-it-assets | 15.52 MiB |
| assets/ab-express-assets | 12.56 MiB |
| assets/pipette-assets | 10.64 MiB |
| assets/7-steps-assets | 9.15 MiB |
| assets/good-bad-ugly-assets | 8.03 MiB |
| assets/wave-rider-assets | 7.28 MiB |
| assets | 6.31 MiB |
| audio | 6.08 MiB |
| assets/mission-perfect-tray-assets | 5.53 MiB |
| assets/wanted-assets | 5.45 MiB |
| assets/start-up-express-assets | 4.70 MiB |
| assets/hazard-spotter-game-assets | 4.19 MiB |
| assets/back-to-school-assets | 3.89 MiB |
| assets/tile-match-game-assets | 2.99 MiB |
| assets/lane-rush-game-assets | 2.59 MiB |
| assets/snake-game-assets | 2.17 MiB |
| assets/working-standard-game-assets | 1.92 MiB |
| app shell | 1.27 MiB |
| assets/audit-game-assets | 0.82 MiB |
| assets/positive-stickers | 0.80 MiB |
| assets/negative-stickers | 0.46 MiB |
| assets/my-carz-game-scripts | 0.19 MiB |
| assets/rocket-game-scripts | 0.16 MiB |
| review | 0.16 MiB |
| assets/see-saw-scripts | 0.15 MiB |
| assets/start-up-express-scripts | 0.15 MiB |
| assets/7-steps-scripts | 0.14 MiB |
| assets/checklist-game-assets | 0.13 MiB |
| assets/pipette-scripts | 0.13 MiB |
| assets/solvent-master-game-scripts | 0.10 MiB |
| assets/wanted-scripts | 0.10 MiB |
| assets/ab-express-scripts | 0.10 MiB |
| assets/wave-rider-scripts | 0.10 MiB |
| assets/train-track-scripts | 0.08 MiB |
| assets/mission-perfect-tray-scripts | 0.07 MiB |
| assets/match-it-blast-it-scripts | 0.07 MiB |
| assets/back-to-school-scripts | 0.06 MiB |
| icons | 0.01 MiB |

## Largest files

| File | Uncompressed size |
|---|---:|
| assets/pill-game-video-assets/5-retention-time-sample.mp4 | 12.09 MiB |
| assets/test-tube-game-assets/landscape-videos/column-cleaning.mp4 | 9.34 MiB |
| assets/sample-preparation-game-assets/walkthrough-video-with-logo.mp4 | 9.17 MiB |
| assets/pill-game-video-assets/1-rsd.mp4 | 6.21 MiB |
| assets/sample-preparation-game-assets/walkthrough-video.mp4 | 5.91 MiB |
| assets/test-tube-game-assets/landscape-videos/column-storage.mp4 | 5.54 MiB |
| assets/test-tube-game-assets/landscape-videos/strong-wash.mp4 | 5.37 MiB |
| assets/pill-game-video-assets/4-plate-count.mp4 | 5.07 MiB |
| assets/see-saw-assets/videos/high-pressure-v1.mp4 | 4.49 MiB |
| assets/pill-game-video-assets/2-resolution.mp4 | 4.25 MiB |
| assets/see-saw-assets/videos/low-pressure-v1.mp4 | 4.09 MiB |
| assets/rocket-game-assets/cleaning-solution-videos/needle-wash.webm | 4.05 MiB |
| assets/solvent-master-game-assets/lesson-videos/needle-wash.webm | 4.05 MiB |
| assets/see-saw-assets/videos/retention-time-shift-v1.mp4 | 3.98 MiB |
| assets/rocket-game-assets/cleaning-solution-videos/strong-wash.webm | 3.97 MiB |
| assets/solvent-master-game-assets/lesson-videos/strong-wash.webm | 3.97 MiB |
| assets/pill-game-video-assets/3-trailing-factor-sample.mp4 | 3.94 MiB |
| assets/rocket-game-assets/cleaning-solution-videos/d-column-wash.webm | 3.88 MiB |
| assets/solvent-master-game-assets/lesson-videos/d-column-wash.webm | 3.88 MiB |
| assets/rocket-game-assets/cleaning-solution-videos/c-column-wash.webm | 3.81 MiB |

## Transfer planning

These are filesystem sizes, not measured CDN transfer, compression or user traffic. As an illustrative calculation, 100 fresh clients each downloading 10 MB is approximately 1 GB of transfer. A storage total alone cannot establish whether a free transfer quota is sufficient. Existing caches, per-game loaders, fallback videos and updates affect real consumption. No preload/cache/animation/audio behavior was changed to reduce size.

The JSON manifest lists every published file/hash and excluded path. Backend, credentials, tests, artifacts, documentation and development tools are excluded by construction.
