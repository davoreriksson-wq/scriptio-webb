<p align="center">
  <img src="public/pwa-192x192.png" alt="Scriptio Icon" width="96" height="96" />
</p>

<h1 align="center">Scriptio</h1>

<p align="center">
  <strong>Screenplay &amp; Storyboard Studio for the Web</strong><br />
  Write industry-standard scripts, design visual title pages, sketch camera shots, track scene runtimes, and export production-ready PDFs — online with cloud sync or offline as an installable PWA.
</p>

---

## Features

### Screenplay Studio
- **Industry-Standard Formatting**: Dedicated screenplay blocks for *Scene Heading*, *Action*, *Character*, *Parenthetical*, *Dialogue*, *Transition*, and *Shot* with automatic capitalization, parenthetical wrapping, and `FADE IN:` / transition alignment.
- **Final Draft-Inspired Workflow**: Full keyboard shortcut set (`Alt+1–7` / `Ctrl+1–7`, `Tab` format cycling, `Enter` logical flow), SmartType cast & location autocomplete, and context-aware **Next-Step Suggestions** with an inline element picker (`Ctrl/Cmd+Space` or `Alt+Enter`).
- **Visual WYSIWYG Title Page Editor**: Edit title, author, multi-line contact details, and draft label directly on a print-accurate 12pt Courier sheet with US Letter / A4 preview, optional `1.5" / 1.0"` margin guides, draft presets, logline, and storyboard linking.
- **Scene Organization & Beat Board**: Drag-and-drop scene reordering, collapsible scenes, scene beats & notes, Beat Board index-card view, Find & Replace, and 100-step Undo/Redo.
- **Scene Duration Tracking & Outline Navigator**: Set estimated durations (in minutes) per scene with toggleable visibility, plus a collapsible Outline, Cast, Location, and Runtime statistics sidebar.

### Storyboard Studio
- **Freehand Sketch Canvas**: Pen, Pencil, Marker, Eraser, Line, Rectangle, and Arrow tools with adjustable brush sizes, colors, composition guides, and onion-skinning.
- **Shot Inspector & Runtime Stats**: Capture shot size, camera angle, movement, lens, duration (minutes), action description, dialogue, and audio notes with total runtime tracking.
- **Slides & Grid Views**: Switch between focused slide sketching and an overview grid with drag-and-drop shot reordering.

### Bidirectional Script ↔ Storyboard Linking
- Link any screenplay to a storyboard to create pre-filled shots directly from screenplay scenes, attach existing shots to scenes, and jump seamlessly between a scene and its corresponding storyboard frame.

### Import & Production Export
- **Screenplay PDF**: Strict 12pt Courier formatting (US Letter or A4), unnumbered title page, page numbers starting on page 2, automatic `(CONT'D)` and `(MORE)` dialogue page breaks, plus optional scene numbers, scene durations, and linked shot references.
- **Final Draft (`.fdx`) & Fountain (`.fountain`)**: Export and import standard `.fdx` and `.fountain` files including title page metadata, beats, and notes.
- **Storyboard PDF**: Export multi-frame storyboard sheets with sketches, camera metadata, notes, and optional shot durations.

### Design, Themes & Offline PWA
- **Material You (Material Design 3)**: Complete light and dark tonal palettes seeded from `#51DCFF` (Primary), `#006780` (Secondary), and `#7C6CF0` (Tertiary) with WCAG AA contrast, automatic OS theme detection, manual light/dark switching, and additional selectable color seeds.
- **Curated Typography**: `IBM Plex Sans` (headings), `IBM Plex Mono` (UI), `Courier Prime` (screenplay editor & title page), and `Source Code Pro` (brand mark).
- **Offline-First & Cloud Sync**: Works immediately offline using `localStorage` and IndexedDB caching, installs cleanly as a Progressive Web App (PWA), and optionally syncs in real time across devices with Google Sign-In and Firebase Firestore (auto-migrating local projects on sign-in).

---

## Keyboard Shortcuts

Press `Ctrl + /` (`⌘ + /` on macOS) or `?` inside either workspace to open the built-in shortcut reference.

### Screenplay Editor
| Action | Shortcut (Windows/Linux) | Shortcut (macOS) |
| --- | --- | --- |
| Format element (Scene, Action, Character, Paren, Dialogue, Transition, Shot) | `Alt + 1` … `Alt + 7` | `⌥ + 1` … `⌥ + 7` |
| Next logical element | `Enter` | `Enter` |
| Cycle format / accept SmartType suggestion | `Tab` / `Shift + Tab` | `Tab` / `⇧ + Tab` |
| Open inline Next-Step Picker | `Ctrl + Space` | `⌘ + Space` |
| Apply top Next-Step pivot suggestion | `Alt + Enter` | `⌥ + Enter` |
| Insert new scene | `Ctrl + Shift + N` | `⌘ + ⇧ + N` |
| Move active scene up / down | `Alt + ↑ / ↓` | `⌥ + ↑ / ↓` |
| Toggle scene beat & note | `Ctrl + Shift + M` | `⌘ + ⇧ + M` |
| Find / Find & Replace | `Ctrl + F` / `Ctrl + H` | `⌘ + F` / `⌘ + H` |
| Toggle Outline, Cast & Stats | `Ctrl + \` | `⌘ + \` |
| Toggle Beat Board Cards / Script | `Ctrl + Shift + B` | `⌘ + ⇧ + B` |
| Export PDF / FDX / Fountain | `Ctrl + P` | `⌘ + P` |
| Undo / Redo | `Ctrl + Z` / `Ctrl + Shift + Z` | `⌘ + Z` / `⌘ + ⇧ + Z` |

### Storyboard Editor
| Action | Shortcut |
| --- | --- |
| Drawing tools (Pen, Pencil, Marker, Eraser, Line, Rect, Arrow) | `B`, `P`, `M`, `E`, `L`, `R`, `A` |
| Brush size smaller / larger | `[` / `]` |
| Previous / Next shot | `← / ↑` and `→ / ↓` |
| Add new shot / Duplicate shot | `N` / `D` |
| Toggle Slides / Grid view | `G` |
| Toggle Shot Inspector & Stats | `I` |
| Export Storyboard PDF | `Ctrl/⌘ + P` |

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8
- **Styling**: Tailwind CSS v4, custom Material Design 3 CSS variables & tonal tokens
- **Icons**: Lucide React
- **PDF & Formats**: `jspdf` (Courier 12pt screenplay & storyboard PDFs), custom `.fdx` & `.fountain` parsers/exporters
- **Backend & Sync**: Firebase Authentication (Google Sign-In) & Cloud Firestore with persistent multi-tab offline cache
- **PWA**: `vite-plugin-pwa` (Workbox precaching & Google Fonts runtime caching)

---

## Getting Started

### Prerequisites
- **Node.js** 18+ (or **Bun**)
- Optional: A [Firebase](https://firebase.google.com/) project with **Authentication (Google)** and **Cloud Firestore** enabled if you want cloud sync across devices.

### 1. Clone & Install

```bash
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>
npm install
```

### 2. Configure Firebase (Optional for Cloud Sync)

Scriptio reads its Firebase client configuration from `firebase-applet-config.json` in the project root:

```json
{
  "apiKey": "YOUR_FIREBASE_API_KEY",
  "authDomain": "YOUR_PROJECT.firebaseapp.com",
  "projectId": "YOUR_PROJECT_ID",
  "storageBucket": "YOUR_PROJECT.appspot.com",
  "messagingSenderId": "YOUR_MESSAGING_SENDER_ID",
  "appId": "YOUR_APP_ID",
  "firestoreDatabaseId": "(default)"
}
```

Deploy the included Firestore security rules (`firestore.rules`) to your Firebase project so user projects remain private and schema-validated:

```bash
firebase deploy --only firestore:rules
```

> **Note:** Never commit private server secrets or service account credentials to the repository. Client-side Firebase config only identifies your Firebase project; data access is enforced by `firestore.rules`.

### 3. Run Locally

```bash
npm run dev
```

The development server runs on `http://localhost:3000`.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite development server on port 3000 |
| `npm run build` | Build production bundle and PWA assets into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Remove build output (`dist/`) |

---

## Project Structure

```text
├── public/                     # PWA icons, favicons, and static assets
├── src/
│   ├── components/
│   │   ├── BoardLibrary.tsx            # Unified Screenplay & Storyboard project library
│   │   ├── ScreenplayWorkspace.tsx     # Main screenplay editor, toolbar & shortcuts
│   │   ├── ScreenplayTitlePage.tsx     # Visual WYSIWYG Courier Title Page editor
│   │   ├── ScreenplayBeatBoard.tsx     # Index-card beat board view
│   │   ├── ScreenplayNavigator.tsx     # Outline, Cast, Locations & Runtime sidebar
│   │   ├── StudioWorkspace.tsx         # Storyboard workspace (Slides & Grid views)
│   │   ├── FrameCanvasEditor.tsx       # Sketch canvas with tools, guides & onion-skin
│   │   ├── ShotInspector.tsx           # Camera metadata & storyboard stats panel
│   │   ├── ScriptPdfExportModal.tsx    # PDF / FDX / Fountain export dialog
│   │   ├── PdfExportModal.tsx          # Storyboard PDF export dialog
│   │   ├── KeyboardShortcutsModal.tsx  # Interactive shortcut reference modal
│   │   └── SettingsModal.tsx           # Material You theme & account settings
│   ├── hooks/
│   │   ├── useTheme.ts                 # Light/Dark mode & Material You seed controller
│   │   └── useVisualViewport.ts        # Mobile virtual-keyboard viewport handling
│   ├── lib/
│   │   ├── firebase.ts                 # Firebase Auth & persistent offline Firestore
│   │   ├── firestoreSync.ts            # Real-time Firestore CRUD & local-to-cloud migration
│   │   ├── localStore.ts               # Offline localStorage persistence
│   │   ├── scriptPdfExport.ts          # 12pt Courier screenplay PDF generator
│   │   ├── screenplayFormats.ts        # Final Draft (.fdx) & Fountain import/export
│   │   ├── pdfExport.ts                # Storyboard PDF generator
│   │   └── sketchRenderer.ts           # Canvas vector stroke renderer
│   ├── theme/
│   │   └── materialYou.ts              # MD3 seed colors, tonal palettes & semantic tokens
│   ├── types/
│   │   ├── screenplay.ts               # Screenplay data models, stats & format helpers
│   │   └── storyboard.ts               # Storyboard & frame data models
│   ├── utils/
│   │   └── screenplaySuggestions.ts    # Context-aware next-step & Final Draft Tab engine
│   ├── App.tsx                         # Application shell & unified cloud/local state
│   └── index.css                       # Tailwind v4 setup & Material You CSS variables
├── firestore.rules                     # Firestore security rules
├── firebase-blueprint.json             # Firestore schema blueprint
├── vite.config.ts                      # Vite & PWA manifest/Workbox configuration
└── package.json
```

---

## License

- **Source Code:** The source code of this web app is licensed under the [MIT License](./LICENSE).
- **Creative Content & Media:** Original creative content and media (such as videos, images, audio, and text) created by the author are licensed under [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).
- **Third-Party Assets:** Third-party libraries, APIs, and external assets remain subject to their respective licenses.
