# Hollowbound • 400 pixel-art surfaces

Sheets 071–080 contain 200 independently illustrated side-view platform toppers. Each spans 124 pixels, or two of Hollowbound's 62-unit tiles at native scale. The transparent upper and lower silhouettes follow the individual construction.

Sheets 081–090 contain 200 fully opaque 80 × 80 material tiles. Use these for terrain fills, wall faces, architecture and backgrounds.

Each sheet is an 800 × 640 PNG with five columns and four rows of 160 × 160 cells. Extract the precise rectangle in `atlas.json` before repeating a piece. The four frame values are left, top, width and height in pixels. Use nearest-neighbor sampling at runtime. Keep the drawn silhouettes crisp by displaying them at native scale or an integer multiple.

Each topper repeats horizontally with itself. Each material wraps horizontally and vertically with itself. Open `Repeat_Preview.html` after extraction to browse all 400 designs and see three copies across, plus three rows for material tiles.

(Sheets stored here as lossless WebP; atlas paths updated. Drawn by the game as they are; tools/themes_new/refs.py only indexes them.)
