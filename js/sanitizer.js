(function (root) {
  'use strict';

  var LegacyChat = root.LegacyChat = root.LegacyChat || {};

  var CLEARED_IMAGE_SVG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100'><rect width='100' height='100' fill='%23e5e5ea'/><text x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' font-family='sans-serif' font-size='10' fill='%238e8e93'>Image Cleared</text></svg>";

  var SANITIZE_ALLOWED_TAGS = {
    P: true, BR: true, STRONG: true, B: true, EM: true, I: true, DEL: true,
    CODE: true, PRE: true, UL: true, OL: true, LI: true,
    H1: true, H2: true, H3: true, H4: true, H5: true, H6: true,
    BLOCKQUOTE: true, HR: true, TABLE: true, THEAD: true, TBODY: true, TR: true, TH: true, TD: true,
    DIV: true, SPAN: true, BUTTON: true, A: true, IMG: true
  };

  var SANITIZE_DROP_TAGS = {
    SCRIPT: true, STYLE: true, IFRAME: true, OBJECT: true, EMBED: true,
    SVG: true, MATH: true, FORM: true, TEXTAREA: true, INPUT: true, SELECT: true, OPTION: true,
    TEMPLATE: true, NOSCRIPT: true, BASE: true, LINK: true, META: true, AUDIO: true, VIDEO: true, SOURCE: true
  };

  function escapeHTML(str) {
    return String(str || '').replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function isSafeLinkUrl(url) {
    if (typeof url !== 'string') return false;
    var cleaned = url.replace(/[\u0000-\u0020]+/g, '');
    return /^https?:\/\/[^\s"'<>]+$/i.test(cleaned) || /^mailto:[^\s"'<>]+$/i.test(cleaned);
  }

  function isSafeImageDataUrl(url) {
    if (typeof url !== 'string') return false;
    if (url === CLEARED_IMAGE_SVG) return true;
    return /^data:image\/(jpeg|jpg|png|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(url);
  }

  function getSafeReferer() {
    try {
      if (root.location && (root.location.protocol === 'http:' || root.location.protocol === 'https:') && root.location.host) {
        return root.location.protocol + '//' + root.location.host + '/';
      }
    } catch (e) {}
    return 'https://legacychat.app/';
  }

  function sanitizeNodeTree(parent, doc) {
    var children = Array.prototype.slice.call(parent.childNodes);
    for (var i = 0; i < children.length; i++) {
      var node = children[i];
      if (node.nodeType === 3) {
        continue;
      }
      if (node.nodeType !== 1) {
        parent.removeChild(node);
        continue;
      }
      var tag = node.tagName ? node.tagName.toUpperCase() : '';
      if (SANITIZE_DROP_TAGS[tag]) {
        parent.removeChild(node);
        continue;
      }
      if (!SANITIZE_ALLOWED_TAGS[tag]) {
        var textFallback = doc.createTextNode(node.textContent || '');
        parent.replaceChild(textFallback, node);
        continue;
      }

      var attrs = Array.prototype.slice.call(node.attributes);
      var validHref = null;
      var validSrc = null;
      var validAlt = null;
      var validClass = null;
      var validType = null;
      var validThinkToggle = null;

      for (var a = 0; a < attrs.length; a++) {
        var attrName = attrs[a].name.toLowerCase();
        var attrVal = attrs[a].value;
        node.removeAttribute(attrs[a].name);

        if (attrName === 'class' && /^[a-zA-Z0-9 _-]+$/.test(attrVal)) {
          validClass = attrVal;
        } else if (tag === 'BUTTON' && attrName === 'type' && attrVal === 'button') {
          validType = 'button';
        } else if (tag === 'BUTTON' && attrName === 'data-think-toggle' && attrVal === '1') {
          validThinkToggle = '1';
        } else if (tag === 'A' && attrName === 'href' && isSafeLinkUrl(attrVal)) {
          validHref = attrVal.replace(/[\u0000-\u0020]+/g, '');
        } else if (tag === 'IMG' && attrName === 'src' && isSafeImageDataUrl(attrVal)) {
          validSrc = attrVal;
        } else if (tag === 'IMG' && attrName === 'alt') {
          validAlt = attrVal.substring(0, 120);
        }
      }

      if (validClass !== null) node.setAttribute('class', validClass);
      if (validType !== null) node.setAttribute('type', validType);
      if (validThinkToggle !== null) node.setAttribute('data-think-toggle', validThinkToggle);

      if (tag === 'A') {
        if (validHref !== null) {
          node.setAttribute('href', validHref);
          node.setAttribute('target', '_blank');
          node.setAttribute('rel', 'noopener noreferrer');
        }
      } else if (tag === 'IMG') {
        if (validSrc === null) {
          parent.removeChild(node);
          continue;
        }
        node.setAttribute('src', validSrc);
        if (validAlt !== null) node.setAttribute('alt', validAlt);
      }

      sanitizeNodeTree(node, doc);
    }
  }

  function sanitizeHTML(htmlString) {
    if (!htmlString) return '';
    var doc = root.document;
    if (doc && doc.implementation && typeof doc.implementation.createHTMLDocument === 'function') {
      var inertDoc = doc.implementation.createHTMLDocument('');
      inertDoc.body.innerHTML = String(htmlString);
      sanitizeNodeTree(inertDoc.body, inertDoc);
      return inertDoc.body.innerHTML;
    }
    return escapeHTML(htmlString);
  }

  function sanitizeImportedChat(rawChat) {
    if (!rawChat || typeof rawChat !== 'object' || Array.isArray(rawChat)) return null;
    var id = typeof rawChat.id === 'string' && rawChat.id.trim()
      ? rawChat.id.trim().substring(0, 64)
      : (new Date().getTime().toString() + '_' + Math.floor(Math.random() * 10000));
    var title = typeof rawChat.title === 'string' && rawChat.title.trim()
      ? rawChat.title.trim().substring(0, 120)
      : 'Imported Chat';
    var updatedAt = typeof rawChat.updatedAt === 'number' && !isNaN(rawChat.updatedAt) && rawChat.updatedAt > 0
      ? rawChat.updatedAt
      : new Date().getTime();
    var pinned = rawChat.pinned === true;
    var manualTitle = rawChat.manualTitle === true;
    var cleanMsgs = [];

    if (Array.isArray(rawChat.messages)) {
      var maxMsgs = Math.min(rawChat.messages.length, 400);
      for (var i = 0; i < maxMsgs; i++) {
        var m = rawChat.messages[i];
        if (!m || typeof m !== 'object') continue;
        if (m.role !== 'user' && m.role !== 'assistant') continue;
        if (typeof m.content === 'string') {
          cleanMsgs.push({ role: m.role, content: m.content.substring(0, 100000) });
        } else if (Array.isArray(m.content)) {
          var parts = [];
          for (var k = 0; k < m.content.length && k < 10; k++) {
            var part = m.content[k];
            if (!part || typeof part !== 'object') continue;
            if (part.type === 'text' && typeof part.text === 'string') {
              parts.push({ type: 'text', text: part.text.substring(0, 100000) });
            } else if (part.type === 'image_url' && part.image_url && isSafeImageDataUrl(part.image_url.url)) {
              parts.push({ type: 'image_url', image_url: { url: part.image_url.url } });
            }
          }
          if (parts.length > 0) {
            cleanMsgs.push({ role: m.role, content: parts });
          }
        }
      }
    }

    return {
      id: id,
      title: title,
      updatedAt: updatedAt,
      pinned: pinned,
      manualTitle: manualTitle,
      messages: cleanMsgs
    };
  }

  function sanitizeImportedHistory(parsed) {
    if (!Array.isArray(parsed)) return null;
    var results = [];
    var maxChats = Math.min(parsed.length, 300);
    for (var i = 0; i < maxChats; i++) {
      var clean = sanitizeImportedChat(parsed[i]);
      if (clean) results.push(clean);
    }
    return results;
  }

  LegacyChat.sanitizer = {
    CLEARED_IMAGE_SVG: CLEARED_IMAGE_SVG,
    escapeHTML: escapeHTML,
    isSafeLinkUrl: isSafeLinkUrl,
    isSafeImageDataUrl: isSafeImageDataUrl,
    getSafeReferer: getSafeReferer,
    sanitizeHTML: sanitizeHTML,
    sanitizeImportedChat: sanitizeImportedChat,
    sanitizeImportedHistory: sanitizeImportedHistory
  };
})(window);

