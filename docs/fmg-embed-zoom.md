# Embedding and zoom

## Hosted FMG previews

Embed the existing [URL renderer](url-api.md) link in an iframe that fills the
preview. The web viewer supports wheel and double-click zoom, pinch and drag
in external embeds while keeping the editing wheel and standalone buttons
hidden. No additional URL parameter is needed.

Allow pointer events on the iframe and disable any outer drag handlers or CSS
zoom for this provider. The viewer uses the camera scale to fetch finer detail
from the same generated session. Connect the parent application's reset button
to the current fitted view without replacing the iframe.

```js
frame.contentWindow?.postMessage(
  { type: 'settlemaker:reset-camera' },
  new URL(frame.src).origin
);
```

Only the direct parent of an external preview can send this command. It has
no result message. Camera support depends on the deployed web viewer. The
npm package provides the rendering session for applications that host their
own viewer.

## Responsive preview

Put the map in a viewport-sized container and scale the SVG with CSS using its
`viewBox`. City and village roots need not have identical size attributes. Size
the displayed element explicitly rather than assuming that generated width and
height attributes alone implement a responsive layout.

```css
html, body, #map { margin: 0; width: 100%; height: 100%; }
#map svg { display: block; width: 100%; height: 100%; }
```

Keep the full view box as the initial fit if the preview is intended to show the
entire settlement and its surrounding terrain. Cropping the frame is a host
presentation decision; it changes what is visible, not the generated settlement.
There is no `fit=cover` URL parameter in the current library parser.

## Host-owned navigation

The retained renderer's `metadata.originalBounds` defines the initial fit, not
the limit of viewport rendering. A tiled host must request the whole visible
viewport, including when zooming out or panning beyond that initial frame;
otherwise a coastal tile ends abruptly against the host's land background.
Direction-only generated oceans continue across requested views. Their sampled
shoreline remains fixed, while artificial offshore closure is kept outside the
view. This presentation continuation does not change planning or GeoJSON.

Measured sessions also expose `metadata.surveyRadiusM`. Hosts must keep all four
viewport corners inside that disc, centred on the burg origin, when fitting,
zooming, panning or resizing. Do not extrapolate measured water or present
unsurveyed space as dry land. Finite lakes remain finite.

## Errors and diagnostics

Keep parse and generation errors readable without interaction in both previews
and standalone views. Include the required survey radius for coverage errors.
Never substitute a dry map after a measured-water failure. Successful renders
keep nonfatal survey issues in `waterContextResult` without overlaying the map.

## Multiple maps and tiles

Use separate image/iframe documents for independent maps. Inline SVGs can share
conflicting IDs even with different city `clipId` options. See the
[SVG embedding rules](scene-schema.md#embedding-svg) and
[local tile helpers](geojson.md#tiling). Preserve `data-bg="paper"` and village
scale metadata when post-processing output for those helpers.
