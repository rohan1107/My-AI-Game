# Frostline reference study

The clearest lesson for a three-team flag fight is how the camera keeps an objective readable from different heights. At ground level, the operator leaves an open lane toward the objective. From above, the low walls, gaps and roofs form a map of the same fight. At the gun sight, the center stays legible even as the rest of the frame darkens.

The local reference is *Ghost Recon Wildlands 60FPS PS5 Gameplay 4K.mp4*. The **actual video stream** is 1920 × 1080, 60 fps, 13 minutes 24.850 seconds. FFmpeg decoded **48,291 frames** in presentation order. Each has a row in [the compressed CSV](frames.csv.gz), from frame 0 at 00:00.000 through frame 48,290 at 13:24.833. The script checked each timestamp against the 60 Hz timeline and verified the total frame count. No audio, footage or still images are included.

## What to carry into the game

The measurements cover every frame. The visual review used a full-length contact sheet at 7.5-second intervals, denser samples of camera changes and consecutive frames around the transitions below. The design suggestions are interpretations of those observations. This pass cannot identify the original renderer's shader settings, camera field of view or input latency.

| Time in video | What changes on screen | Design implication |
| --- | --- | --- |
| 00:00–00:15 | The opening landscape separates sharp nearby rock from hazy ridges. The camera then moves behind a dark backpack, slightly left of center. | Put the player in the lower left with space for the weapon and a line of sight into the central base. Use atmospheric perspective to keep distant snow from competing with the flag. |
| 00:34–00:45 | A high-contrast map replaces the moving world. Frame 2,051 drops to near black. | Reserve full-screen overlays for decisions between fights. Gameplay needs only direction, status and the remaining hold time. |
| 00:52–02:00 | A winding road passes bright cliff faces, grass and a dark grove. Road edges and long shadows reveal speed and slope. | Mark the three approaches with worn ground, rock clusters and different silhouettes. Leave the middle of each route clear. |
| 02:08–02:30 | Tall grass fills the lens. By 02:14.5 an elevated view clears it. Paths between buildings, low walls and tagged figures become visible together. | A Recon scan should reveal both enemy positions and their relation to cover. Keep marks readable across changes of viewpoint and make expiry clear. |
| 02:51.933–03:15 | The camera returns to grass, then peers across low cover. From 03:00 to 03:15, median luma is 138 in the top third and 82 in the bottom third. | Keep the ground and character darker than the horizon. Give the flag a distinct edge against both sky and shadow. |
| 03:25–03:35 | A crouched approach leads to a centered optic beneath a shaded roof. The bright gap beyond it remains visible. | Preserve the aim point when tightening the camera. Avoid geometry, weapon parts and objective labels directly over the reticle. |
| 04:03–04:09 | A quick pullback from the sight precedes an edge flash in a dim interior. | Respond quickly to aim release. Make incoming damage directional and transient while keeping the center clear. |
| 05:15–05:30 | The aerial view reveals several mountain ranges. Median top and bottom luma are 164 and 74. The frame's median blue mean is 130 against 114 red. | Grade the distant slopes cooler and reduce their contrast by depth. Let nearby materials retain warmer color and texture. |
| 06:15–07:15 | A dark dialogue sequence has median luma 12 and a median 91% of the image below level 32. | Exclude this sequence from tuning daylight exposure. An average across the entire clip would mix unrelated lighting conditions. |
| 07:45–08:00 | Fast travel changes image content much more rapidly than the sighted view. Median adjacent-frame change is 6.75, compared with 1.23 at 03:29–03:30.5. | Tie motion effects to speed and camera rotation. Reduce them during aiming. Keep all HUD elements sharp. |
| 08:52–10:15 | A distant compound first reads as a tower and wall. On approach, concrete barriers, gaps, a narrow passage and alternating light and shade replace the skyline. | Use one tall central landmark and staggered chest-high cover. Ensure each team can see where to go before it can see every defender. |
| 10:15–11:30 | Exterior sunlight gives way to windows and silhouettes in shadow. | Preserve ambient fill and clear team markings so defenders do not disappear in backlight. |
| 11:52.900–12:20 | A directional edge flash appears at a doorway. A later sight line runs down a narrow gap between cover. | Make a hit visible without blocking the opening. Check that teammates can reach a downed player without crossing the whole base. |
| 12:45–13:00 | Reflections break up below the horizon. A bright wake contrasts with the darker water. | Confine specular movement and particles to the affected surface. Reserve the sharpest contrast for players and the objective. |
| 13:03.250–13:24.850 | Frame 46,995 drops to black and the channel outro follows. | Exclude this section from gameplay tuning. It remains in the dataset for complete coverage. |

## Four transitions at frame resolution

Each sequence below was inspected in consecutive frames. Times refer to the first displayed frame of the change. An adjacent-frame change measures mean absolute luma difference over the picture. Camera cuts, motion and flashes can all produce high values.

| Frame | Time | Observed sequence |
| ---: | --- | --- |
| 10,316 | 02:51.933 | The last aerial frame has 0.86% dark pixels. One frame later the player is back inside foliage with 42.51% dark pixels. Orange markers remain visible across the switch. |
| 14,626 | 04:03.767 | A centered sight gives way to a shoulder view. Change peaks at 73.74, the highest single-frame value in this file. It falls to 6.61 after five frames (83 ms) and 1.69 after nine (150 ms). |
| 14,913 | 04:08.550 | Edge light lifts mean luma from 36.27 to 107.98 in one frame. The bright edge turns orange as it recedes. Eight frames later, luma is 74.06 and mean chroma has risen from 17.93 to 53.69. |
| 42,774 | 11:52.900 | The same cue recurs in sunlight. The share of very bright pixels jumps from zero to 22.14%, then falls to 1.53% in nine frames. The subject at the doorway remains visible through the center. |

These values describe a compressed recording, including its overlays. For the browser game, the short duration and edge placement of damage cues matter more than reproducing the brightness of the flash.

## Read the data

Decompress [frames.csv.gz](frames.csv.gz) with any gzip utility or open it with the [local frame viewer](frame-review.html). Each row summarizes a bilinearly downsampled 128 × 72 RGB grid. Downsampling reduces decoding output and smooths small details. The values describe display brightness and color, not physical light levels. Numbers are rounded to two decimal places except timestamps.

| Columns | Definition |
| --- | --- |
| `frame`, `seconds` | Zero-based display index and presentation time in seconds, rounded to six decimals. |
| `r`, `g`, `b`, `chroma` | Mean channel levels and average difference between the largest and smallest channel at each pixel, on a 0–255 scale. |
| `luma`, `contrast` | Mean and population standard deviation of per-pixel luma, rounded per pixel using BT.709 coefficients. |
| `dark_pct`, `light_pct` | Percentage of pixels below luma 32 or above 223, respectively. |
| `top`, `bottom` | Mean luma in the upper and lower thirds of the picture. |
| `delta1`, `delta6` | Mean absolute pixel luma change from 1 and 6 frames earlier, about 16.7 ms and 100 ms. |
| `dx6`, `dy6`, `gain_pct` | Estimated image translation over 100 ms in grid pixels, right and down positive. The search tests ±7 horizontally and ±4 vertically on a sparse interior sample. Gain measures the percentage reduction in matching error over zero shift. A small gain, a scene change or a match at the search limit makes displacement unreliable. This is not a world-space velocity. |

Cells are empty when an earlier frame is unavailable. The table covers every frame, including black screens, menus and the outro. The medians above use half-open time ranges and the nearest ranked sample to the midpoint.

## Reproduce locally

Use Node 20 or newer and FFmpeg plus ffprobe on your path. Alternatively, the following commands install the optional binaries in an ignored folder, separate from the game. The original run used these package versions. Different FFmpeg builds may produce slightly different scaling results.

```sh
npm install --prefix .analysis --ignore-scripts @ffmpeg-installer/ffmpeg@1.1.0 @ffprobe-installer/ffprobe@2.1.2
node scripts/analyze-reference.mjs "References/Ghost Recon Wildlands 60FPS PS5 Gameplay 4K.mp4"
```

The script accepts an optional second argument for a different output file. The `FFMPEG` and `FFPROBE` environment variables override the detected binary paths. The decoder uses only the first video stream. The source check expects this recording's constant 60 fps timeline and one video packet per frame.
