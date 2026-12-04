# API Integration & Streaming Guide

This document describes how [`js/api.js`](js/api.js) connects to public **OpenRouter** API endpoints, applies authorization headers via the private closure in [`js/storage.js`](js/storage.js), formats text and multimodal vision payloads, and processes streaming responses using ES5 `XMLHttpRequest` techniques compatible with early browser engines (specifically iOS 9 Safari).

---

## 1. Public Endpoints Reference

LegacyChat connects directly from the browser to the following public endpoints:

### A. List Available Models
- **Method**: `GET`
- **URL**: `https://openrouter.ai/api/v1/models`
- **Authentication**: None required (public endpoint)
- **Role**: Refreshes local model dropdown options dynamically, sorting models alphabetically.

### B. Chat Completions (with SSE Streaming)
- **Method**: `POST`
- **URL**: `https://openrouter.ai/api/v1/chat/completions`
- **Authentication**: Bearer Token (`Authorization: Bearer <API_KEY>`)
- **Role**: Transmits conversation history and parameters to stream AI completions token by token.

---

## 2. Request HTTP Headers

The following headers are attached to completion write operations to satisfy security, CORS requirements, and OpenRouter rankings:

```http
Content-Type: application/json
Authorization: Bearer sk-or-v1-xxxxxxxxxxxxxxxxxxxxxxx
HTTP-Referer: https://your-host.example/ (origin-only via getSafeReferer())
X-Title: LegacyChat iPad
```

*Note: `getSafeReferer()` strips paths, query parameters, and local `file://` filesystem paths (defaulting to `https://legacychat.app/` on `file:` origins) so private URL data is never leaked to upstream providers.*

---

## 3. Request Payload Specifications

### Standard Text Payload
```json
{
  "model": "google/gemma-4-31b-it:free",
  "messages": [
    { "role": "system", "content": "You are a helpful assistant." },
    { "role": "user", "content": "Hello! What is 2+2?" }
  ],
  "max_tokens": 2048,
  "temperature": 0.7,
  "stream": true
}
```

### Vision Multimodal Payload (Image Uploads)
When a camera photo is attached, the user message converts to a multimodal array containing optimized JPEG Base64 data:

```json
{
  "role": "user",
  "content": [
    {
      "type": "text",
      "text": "Describe the contents of this image in detail."
    },
    {
      "type": "image_url",
      "image_url": {
        "url": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEA..."
      }
    }
  ]
}
```

---

## 4. ES5 Streaming & Adaptive Render Throttling Architecture

Modern web apps use `fetch()` and `ReadableStream`. Because iOS 9 Safari lacks both `fetch` and `ReadableStream`, [`js/api.js`](js/api.js) implements streaming in `LegacyChat.api.streamCompletion()` using `XMLHttpRequest` state change events (`readyState === 3` for LOADING and `readyState === 4` for DONE):

```mermaid
sequenceDiagram
    participant UI as js/app.js UI
    participant Store as js/storage.js (Private Auth Closure)
    participant API as js/api.js (XHR readyState 3/4)
    participant OR as OpenRouter API

    UI->>API: streamCompletion(options)
    API->>Store: applyAuthHeader(xhr)
    API->>OR: POST /chat/completions (stream: true)
    loop SSE Chunks Transmission
        OR-->>API: Send SSE chunks ("data: {...}\n\n")
        API->>API: Parse delta.reasoning & delta.content
        API-->>UI: Emit chunk & mark streamDirty = true
        loop Dirty-Flag Adaptive Timer (60ms-200ms)
            UI->>UI: formatMarkdown() -> sanitizeHTML() -> update DOM
            UI->>UI: scrollToBottom() unless userScrolledUp
        end
    end
    OR-->>API: data: [DONE] / readyState === 4
    API->>API: Flush remaining buffer & surface mid-stream errors
    API-->>UI: Finalize bubble & persist via debouncedSaveChats()
```

### Buffer Extraction & Adaptive Throttling Algorithm
1. `seenLength` stores character count processed so far.
2. On `readyState 3` or `4`, newly arrived text is sliced:
   ```javascript
   var newData = xhr.responseText.substring(seenLength);
   seenLength = xhr.responseText.length;
   buffer += newData;
   ```
3. Segments split on double newlines (`/\r?\n\r?\n/`), leaving trailing partial lines in the buffer. On `readyState === 4`, any remaining trailing `buffer` is flushed so final tokens are never dropped.
4. Segments stripped of `data:` prefix are parsed as JSON objects to:
   - Surface mid-stream provider error objects (`data.error.message`).
   - Update aggregate `sessionTokens` from `data.usage.total_tokens`.
   - Wrap `delta.reasoning` / `delta.reasoning_content` tokens into `<think>...</think>` blocks and append `delta.content` to `currentStreamText`.
5. **Context Window Slicing**: When `options.contextLimit > 0`, `LegacyChat.api.streamCompletion()` slices the latest `N` messages from `conversationHistory` (always preserving the `system` prompt at index 0) to reduce token spend and payload serialization overhead on Apple A5 hardware.
6. **Dirty-Flag Adaptive Renderer**: A `60ms` interval checks `streamDirty` before rendering (0% DOM work during idle stream pauses) and steps its minimum repaint interval from `60ms` (<2,500 chars) to `120ms` (2,500-6,000 chars) and `200ms` (>6,000 chars), respecting `userScrolledUp` smart scroll lock.

---

## 5. Comprehensive Error & Quota Handling Matrix

| Error Condition | HTTP Code / Trigger | User Interface Alert / Message | Remediation Action |
|---|---|---|---|
| **Unauthorized** | `401` | *"Unauthorized. Please check your API key."* | Prompt user to verify OpenRouter API key in Settings. |
| **Rate Limit Exceeded** | `429` | *"Rate limit exceeded. Please wait a moment and try again."* | Wait briefly before retrying request. |
| **Credit / Quota Limit** | `402` or `400` | Extracts provider error (e.g. *"This request requires more credits, or fewer max_tokens..."*) | Lower `Max Tokens` in Settings (e.g. `80`), switch to a Free model preset, or add OpenRouter credits. |
| **Request Timeout** | `xhr.ontimeout` (60s) | *"Request timed out. Please check your connection and try again."* | Check device WiFi network or select a faster model (e.g. Claude 3 Haiku). |
| **Network Error** | `xhr.onerror` | *"Network error. Check your connection."* | Verify URL connectivity or tunnel server. |
| **Local Storage Full** | `QuotaExceededError` | *"Storage Limit Exceeded: LegacyChat cannot save history..."* | Prompt user to run **Clear All** or **Export** history in History Drawer. |
