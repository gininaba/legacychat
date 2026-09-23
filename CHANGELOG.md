# Changelog

All notable changes to the LegacyChat project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.5.1] - 2026-09-23
### Added
- **Application Brand Logo**: Integrated high-resolution `logo.png` and optimized 180x180 `apple-touch-icon.png` across WebApp touch icons, setup card, navigation bar, and empty chat state greeting with SVG fallback.
- **Active Model Catalog**: Curated 14 active, live-verified OpenRouter models with active upstream providers.

### Changed
- **Default AI Model**: Switched default model to `google/gemma-4-31b-it:free` (100% free, multimodal text+vision, 262k context), allowing users to start chatting immediately without requiring credits.
- **Model Migration Guard**: Added automatic migration in `window.onload` that detects obsolete or removed model slugs from earlier sessions and safely resets to the verified default model.

---

## [1.5.0] - 2026-09-23
### Added
- **Markdown Tables & Lists**: Expanded `formatMarkdown()` to parse GFM tables (`<table>`) and ordered/unordered lists (`<ol>`, `<ul>`), including full inline formatting.
- **Cross-Browser Input Event Dispatching**: Added `triggerInputEvent()` falling back to DOM Level 2 `.initEvent()` for iOS 9 Safari compatibility.
- **Flexbox Spacing Fallbacks**: Added adjacent-sibling margin fallbacks for CSS Flexbox `gap` across input bars, drawer footer actions, and message button bars.
- **Model Filter Selection Retention**: Added `selectedModelId` tracking so live model filtering does not overwrite or drop user selections.

### Changed
- **In-Place Stream Finalization**: Streamed assistant responses are finalized in-place rather than destroying and recreating the DOM row, eliminating entrance animation flashes and scroll jumping.
- **Error Bubble Isolation**: Added `.is-error` class markers so message action handlers (`editMessage`, `regenerateMessage`, `deleteSingleMessage`) skip error bubbles and map accurately to conversation history.

### Fixed
- **Multimodal Chat Title Crash**: Resolved uncaught `TypeError` in `saveCurrentChat()` when first message contains image arrays without string `.substring()` methods.
- **Clear Conversation Persistence**: `clearChat()` now updates the active chat in storage, resets session tokens, and commits to `localStorage`.
- **Model Refresh Sorting**: Guarded `refreshModels()` sorting against models with null or missing `name` attributes.
- **DOM Removal Compatibility**: Replaced modern `Element.prototype.remove()` in `exportHistory()` with `parentNode.removeChild()`.
- **Documentation Standards**: Removed all emoji characters across project documentation files.

---

## [1.4.0] - 2026-09-03
### Added
- **Glassmorphism UI**: Upgraded navigation and input bars with semi-transparent backdrops (`-webkit-backdrop-filter: blur(20px)`), with graceful fallback for legacy WebKit engines.
- **Bubble Entrance Animations**: Messages smooth-slide into view via CSS `@keyframes slideInUp`.
- **Code Block Copy Buttons**: Individual code block headers now feature an instant inline "Copy" button (`copyCodeBlock()`) with feedback state.
- **Textarea Character Counter**: Live character counter appears below the textarea when messages exceed 500 characters.
- **Markdown Strikethrough**: Extended `formatMarkdown()` to render `~~text~~` strikethrough markup (`<del>`).
- **Clear All History**: Dedicated "Clear All" action button in the History Drawer footer backed by a double-confirmation modal (`#confirm-all-overlay`).
- **History Message Count Badges**: Chat list items display message count badges (e.g. `4 msgs`).
- **Stale Draft Cleanup**: `pruneStaleDrafts()` automatically purges orphaned `draft_*` keys from `localStorage` on app startup.

### Changed
- **60ms Streaming Render Throttle**: Token chunks received via SSE are buffered and re-rendered every 60ms (`~16fps`), eliminating DOM layout thrashing and stutter on low-power dual-core Apple A5 processors (iPad Mini 1st Gen).
- **Refactored Generation Pipeline**: Consolidated streaming logic between `sendMessage()` and `regenerateMessage()` into a unified `runGeneration()` pipeline.
- **Robust DOM Traversal**: Replaced brittle `parentNode.parentNode.parentNode` chains with `findParentRow()` element tree search.
- **Debounced Operations**: Debounced search input (`filterHistory()`, 150ms) and storage serialization (`saveChatsToStorage()`, 500ms).
- **Token Counter Label**: Updated token counter badge label from `tkns` to `tokens`.

### Fixed
- **Debug Log Cleanup**: Removed internal `console.log` statements that exposed request body details and full chat text in developer tools.
- **Dark Mode Contrast**: Improved styling and contrast for search input focus states, code header copy buttons, and action buttons in Dark Mode.

---

## [1.3.0] - 2026-06-30
### Added
- **Real-time Model Search**: Users can now filter models by typing in the search bar under settings.
- **HTML Sanitization**: Introduced a lightweight HTML purifier that strips dangerous elements (`<script>`, `<iframe>`, link/style tags) and DOM event handlers to protect against XSS injection.
- **Storage Quota Management**: Gracefully handles `QuotaExceededError` limitations by prompting the user and cleaning up older images from the message history to free up `localStorage`.
- **Predefined Personas**: Select pre-configured personas directly from settings (Helpful Assistant, Coding Assistant, Translator) or save your own custom personas persistently.

### Changed
- Refined UI styling with improved CSS compatibility for older WebKit engines.
- Updated project screenshots and README references to match the newer interface layouts.

---

## [1.2.0] - 2026-06-15
### Added
- **Image Upload Compression**: Large photos uploaded from a camera roll are now dynamically compressed using a hidden `<canvas>` element (scaled to max 800x800, JPEG quality 0.6) before conversion to Base64.
- **Streaming Completeness**: Stable character-by-character text streaming using pure `XMLHttpRequest` chunk processing on state changes.

### Changed
- Improved error messages for network timeouts (60 seconds threshold) and OpenRouter API errors.

---

## [1.1.0] - 2026-06-01
### Added
- **Per-Message Actions**:
  - **Edit**: Allows users to rewrite their previous messages, which truncates subsequent thread history to spawn a clean rewrite.
  - **Regenerate**: Truncates from that point in history and queries the model again.
  - **Delete**: Remove single messages from both user interface bubbles and history array.
  - **Copy**: Copy AI text to browser clipboard with a dynamic "Copied!" button feedback state.
- **History Search Bar**: Instantly filter and search past chat histories by title.
- **Stop Generation**: Dedicated abort button that utilizes `xhr.abort()` to immediately halt incoming AI response chunks.
- **Session Token Tracking**: Keep track of aggregate token usage inside the navigation bar dynamically updated on every response.
- **Dynamic Model Selection**: Support for pulling available models list from OpenRouter dynamically and updating select options.

---

## [1.0.0] - 2026-05-10
### Added
- **Initial Release**: Complete, standalone single-file chat app targeting older iPad and iPhone devices (specifically running Safari on iOS 9.3.6).
- **ES5 Compatibility**: Strict ES5 JavaScript syntax with no ES6 features (such as `let`, `const`, arrow functions, `fetch()`, or `async`/`await`).
- **PWA Capabilities**: Out-of-the-box support for installation on home screen with custom web app configuration, icon, and full-screen standalone window.
- **MIT License**: Included terms of use and permission structure.
