# Hollowbound platform toppers • sheets 041–070

Thirty side-view environment sheets contain 600 pieces. Each transparent PNG is 800 × 640 pixels with five columns and four rows of 160 × 160 cells. Every biome has its own surface, weathered treatment, deeper facing material and suspended ledge artwork.

## Place and repeat

Use the exact `frame` rectangle in `atlas.json` when tiling. It contains left, top, width and height in PNG pixels. The surrounding cell padding is for atlas sampling. Set the sampler to nearest neighbor. If your renderer wraps an entire texture, extract the frame first.

The square **seamless material** at row 2, column 4 wraps along both axes. Use it to fill large platform bodies, retaining walls or background masses. The flat toppers, single-tile flat, thin topper, deep platform face and underside fascia repeat horizontally. All repeat directions are recorded in the manifest.

For shaped modules, align a piece's `join_right` with the next piece's `join_left`. Both points are relative to their own frames. Match the biome and `profile`. The standard profile connects flat variants, caps, inclines and stairs. Thin, deep and fascia strips each have their own repeat profile. Free ends and suspended landings have their own finished silhouettes.

## Scale and footholds

Start with one world unit per pixel. A standard span is 124 units (two Hollowbound tiles). The single-tile flat and square material are 62 units across. Shallow and steep inclines rise 31 and 62 units respectively. Each surface entry includes a `walk_line` in local coordinates. For stairs, use the horizontal treads or a slope between the endpoints to suit the game's movement. The material fill and underside fascia are decorative.

These are standalone assets for level assembly. Gameplay collision and rendering depend on the consuming map and importer.

(Sheets stored here as lossless WebP; atlas paths updated. Drawn by the game as they are; tools/themes_new/refs.py only indexes them.)
