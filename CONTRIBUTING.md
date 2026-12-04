# Contributing to LegacyChat

Thank you for helping improve LegacyChat! Contributions from the community ensure this application remains performant, feature-rich, and compatible with legacy WebKit browsers.

Please review these guidelines before submitting issue reports or opening Pull Requests.

---

## 1. Core Principles & Architecture Rules

1. **Zero-Build Static Constraint**: LegacyChat uses plain static HTML, CSS ([`css/styles.css`](css/styles.css)), and modular ES5 IIFEs ([`js/`](js/)) loaded via classic `<script src="...">` tags. Do not introduce package managers (npm dependencies), bundlers (Webpack, Vite), preprocessors (Sass, LESS), or transpilers (Babel).
2. **Strict ES5 & Strict CSP Compatibility**: Target environment is Safari 9.3.6 on iPad Mini 1st Gen with `script-src 'self'` CSP enforced. Do not use ES6+ features (`const`, `let`, `=>`, `async`/`await`, `fetch`, `import`/`export`) or inline `<script>` / `on*=` / `style=` attributes in [`index.html`](index.html).
3. **Low CPU Overhead**: Optimizations must respect legacy dual-core hardware (Apple A5 processor). Always buffer streaming DOM updates with dirty-flag throttling.

---

## 2. Issue Reporting & Feature Requests

### Reporting Bugs
Before opening an issue:
1. Search active and closed issues to avoid duplicate reports.
2. If new, submit a detailed bug report specifying:
   - Target device and OS version (e.g., iPad Mini 1st Gen on iOS 9.3.6, iPhone 5c on iOS 10.3.3).
   - Exact steps to reproduce the failure.
   - Remote Web Inspector console output or error tracebacks (if available via USB debugging).

### Suggesting Features
When proposing new capabilities:
1. Explain the practical value of the feature for legacy tablet users.
2. Verify that the feature can be implemented using pure ES5 JavaScript and CSS flexbox.
3. Assess the impact on browser `localStorage` bounds (5MB quota limit).

---

## 3. Code Style & Quality Standards

- **Variable Declarations**: Always use `var`. Never use `let` or `const`.
- **Function Syntax**: Declare standard functions (`function name() {}`). Do not use arrow functions.
- **DOM Traversal & Removal**: Use safe element tree traversal functions like `findParentRow(element)` instead of hardcoded `parentNode` chains, and use `parentNode.removeChild()` instead of modern `element.remove()`.
- **Event Dispatching**: Use `triggerInputEvent()` instead of modern DOM4 `new Event('input')` constructors.
- **Vendor Prefixes & Flex Spacing**: Include `-webkit-` prefixes for Flexbox and visual filters (`-webkit-backdrop-filter`). Provide margin fallbacks for Flexbox spacing (do not rely on `gap`).
- **Sanitization**: Ensure all dynamic text content rendered into bubbles is processed via `escapeHTML()` and `sanitizeHTML()`.
- **No Emojis**: Do not use emojis in documentation files or codebase comments.

---

## 4. Pull Request Checklist

When submitting a Pull Request:

- [ ] PR targets the `main` branch.
- [ ] All modules under `js/` pass `npx --yes acorn --ecma5 js/*.js` with zero ES6+ syntax.
- [ ] Verified [`index.html`](index.html) has zero inline `<script>`, `<style>`, `on*=`, or `style=` attributes and passes strict `script-src 'self'` CSP.
- [ ] Verified visual layout responsiveness across Light and Dark themes.
- [ ] Updated corresponding documentation in [`COMPONENTS.md`](COMPONENTS.md) and [`CHANGELOG.md`](CHANGELOG.md).
- [ ] Included descriptive commit messages (e.g., `feat: add markdown strikethrough support` or `fix: resolve canvas upload ratio bug`).
