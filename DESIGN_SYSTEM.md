# UI/UX Spec - Fire Ops Console

## Low-Fi Wireframes

### Dark Operational (principal)

```text
+-------------------------------------------------------------------------------------------+
| [●] FIRE OPS | Session demo              [● Online] [SIM 00:12:41]           [Settings]  |
+-------------------------------------------------------------------------------------------+
| +---+                                                                        +-----------+|
| | D |                                                                        | Control   ||
| | B |                                                                        | Panel     ||
| | E |                                                                        | Tabs:     ||
| | X |                                                                        | Layers    ||
| | P |                                                                        | Fire Prop ||
| | R |                                                                        | Simulation||
| +---+                                                                        | Logs      ||
|                                                                 |            +-----------+|
|                                     MAP / FIRE CANVAS                        | fields... ||
|                                                                              | sliders...||
|                                                                              | toggles...||
|                                                                              +-----------+|
+-------------------------------------------------------------------------------------------+
| Cursor --,-- | Zoom 6 | FPS 60 | Latency 34 ms | Memory 142 MB | Strokes 18              |
+-------------------------------------------------------------------------------------------+
```

### Light Concept (solo conceptual)

```text
+-------------------------------------------------------------------------------------------+
| FIRE OPS (light concept) | Session demo | Online | SIM 00:12:41                 Settings |
+-------------------------------------------------------------------------------------------+
| Compact rail icons | Map monochrome claro | Right panel con tabs y controles               |
+-------------------------------------------------------------------------------------------+
| Status strip con cursor, zoom, FPS, latencia, memoria                                     |
+-------------------------------------------------------------------------------------------+
```

## Layout Grid

- Base spacing: `8px`.
- Top Bar: `48px` height, full width with `16px` margins.
- Left Tool Rail (admin): `44px` width, icon buttons `30px`.
- Right Info Panel: `328px` expanded, `56px` collapsed.
- Bottom Status Strip: `28px` min height.
- Map canvas: full viewport behind all floating UI blocks.

## Component List

- `TopBar`
- `ConnectionPill`
- `SimulationClockPill`
- `ReadOnlyBadge`
- `ToolRail` (admin only)
- `ToolButton` (icon-only + tooltip)
- `InfoPanel` (collapsible)
- `PanelTabs`
- `LayersTab`
- `FirePropertiesTab`
- `SimulationTab`
- `LogsTab`
- `StatusStrip`
- `StateOverlay` (loading, reconnecting, empty, waiting admin, socket error)
- `MapSurface` (Leaflet base)
- `FireCanvasOverlay` (stroke render)

## Design Tokens

### Colors

- `--bg-main: #0E1116`
- `--surface-1: #151A21`
- `--surface-2: #1A2029`
- `--border: rgba(34, 42, 53, 0.95)`
- `--text-primary: #E6EDF3`
- `--text-secondary: #9AA4B2`
- `--fire-1: #FFB000`
- `--fire-2: #FF5A00`
- `--fire-3: #D9381E`
- `--risk-high: #FF3B30`
- `--normal: #2ECC71`
- `--warn: #F7C948`
- `--accent: #4DA3FF`

### Typography

- Font stack: `IBM Plex Sans`, `Inter`, `Source Sans 3`, sans-serif
- Weights: `400`, `500`, `600`
- Base size: `14px`
- Small labels: `11px` to `12px`

### Spacing and Radius

- Spacing scale: `8px`, `16px`, `24px`
- Radius: `6px`, `8px`, `10px`
- Border width: `1px`

### Motion

- Duration: `140ms` (`120-160ms` band)
- Easing: `ease-out`
- No bounce, no overshoot

## States (copy)

- `Loading`: `Initializing operational map workspace.`
- `Reconnecting`: `Restoring realtime channel with command server.`
- `Empty session`: `Session active. No fire fronts published yet.`
- `Viewer waiting for admin`: `No active admin in this session. Awaiting control input.`
- `Error socket`: dynamic socket error message
- `Read-only mode`: persistent pill for viewer role

## Accessibility

- Minimum font size `14px`.
- AA contrast targets respected in dark palette.
- Keyboard focus rings on all actionable controls.
- Tool buttons keep `aria-label` and `title`.
