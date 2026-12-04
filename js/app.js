(function (root) {
  'use strict';

  var LegacyChat = root.LegacyChat = root.LegacyChat || {};
  var sanitizer = LegacyChat.sanitizer;
  var markdown = LegacyChat.markdown;
  var storage = LegacyChat.storage;
  var api = LegacyChat.api;
  var KEYS = storage.KEYS;

  // ─── APPLICATION UI STATE (ENCAPSULATED) ───
  var MODEL = storage.DEFAULT_MODEL;
  var SYSTEM_PROMPT = 'You are a helpful assistant.';
  var conversationHistory = [];
  var isLoading = false;
  var chats = [];
  var currentImageBase64 = null;
  var ADVANCED = { temp: 0.7, tokens: 2048, contextLimit: 0 };
  var currentChatId = null;
  var sessionTokens = 0;
  var customPersonas = [];
  var selectedModelId = storage.DEFAULT_MODEL;
  var allModels = storage.DEFAULT_MODELS.slice();
  var CURRENT_THEME = 'light';
  var CURRENT_TEXT_SIZE = 'md';
  var IS_STANDALONE = false;
  var REMEMBER_KEY = true;
  var HAS_PIN_VAULT = false;
  var userScrolledUp = false;
  var currentExportFormat = 'json';
  var filterHistoryDebounceTimer = null;
  var uiEventsBound = false;

  // ─── APPEARANCE & STANDALONE HELPERS ───
  function applyBodyClasses() {
    var cls = [];
    if (CURRENT_THEME === 'dark') cls.push('dark-mode');
    if (IS_STANDALONE) cls.push('standalone-mode');
    if (CURRENT_TEXT_SIZE === 'sm') cls.push('text-sm');
    else if (CURRENT_TEXT_SIZE === 'lg') cls.push('text-lg');
    root.document.body.className = cls.join(' ');
  }

  function toggleTheme(theme) {
    CURRENT_THEME = theme === 'dark' ? 'dark' : 'light';
    applyBodyClasses();
    storage.set(KEYS.theme, CURRENT_THEME);
  }

  function setTextSize(size) {
    CURRENT_TEXT_SIZE = (size === 'sm' || size === 'lg') ? size : 'md';
    applyBodyClasses();
    storage.set(KEYS.textSize, CURRENT_TEXT_SIZE);
  }

  function detectStandaloneMode() {
    try {
      IS_STANDALONE = root.navigator && root.navigator.standalone === true;
    } catch (e) {
      IS_STANDALONE = false;
    }
    applyBodyClasses();
  }

  function triggerInputEvent(el) {
    if (!el) return;
    var ev;
    try {
      ev = new root.Event('input');
    } catch (e) {
      ev = root.document.createEvent('Event');
      ev.initEvent('input', true, true);
    }
    el.dispatchEvent(ev);
  }

  function buildEmptyStateElement() {
    var doc = root.document;
    var emptyDiv = doc.createElement('div');
    emptyDiv.className = 'empty-state';
    emptyDiv.id = 'empty-state';

    var iconWrap = doc.createElement('div');
    iconWrap.className = 'empty-icon empty-icon-brand';

    var img = doc.createElement('img');
    img.className = 'empty-icon-img';
    img.src = 'apple-touch-icon.png';
    img.alt = 'LegacyChat Logo';
    img.addEventListener('error', function () {
      iconWrap.className = 'empty-icon';
      iconWrap.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>';
    });
    iconWrap.appendChild(img);

    var h2 = doc.createElement('h2');
    h2.textContent = 'How can I help?';
    var p = doc.createElement('p');
    p.textContent = "Ask me anything. I'm here and ready.";

    emptyDiv.appendChild(iconWrap);
    emptyDiv.appendChild(h2);
    emptyDiv.appendChild(p);
    return emptyDiv;
  }

  // ─── API KEY SECURITY UI, UNLOCK & LOCK CONTROLS ───
  function updateLockButtonVisibility() {
    var lockBtn = root.document.getElementById('lock-app-btn');
    if (!lockBtn) return;
    if (HAS_PIN_VAULT || !REMEMBER_KEY) {
      lockBtn.style.display = 'inline-block';
    } else {
      lockBtn.style.display = 'none';
    }
  }

  function updateApiKeyPlaceholder() {
    var keyInput = root.document.getElementById('api-key-input');
    if (!keyInput) return;
    if (storage.hasActiveKey()) {
      keyInput.placeholder = 'Active key loaded (leave blank to keep current)';
    } else {
      keyInput.placeholder = 'sk-or-v1-...';
    }
  }

  function updateKeySecurityUI() {
    var doc = root.document;
    var rememberEl = doc.getElementById('remember-key-checkbox');
    var usePinEl = doc.getElementById('use-pin-checkbox');
    var usePinRow = doc.getElementById('use-pin-row');
    var pinWrap = doc.getElementById('pin-fields-wrap');
    var hintEl = doc.getElementById('security-mode-hint');
    var forgetBtn = doc.getElementById('forget-key-btn');

    var remember = rememberEl ? rememberEl.checked : true;
    var usePin = usePinEl ? usePinEl.checked : false;

    if (usePinRow) usePinRow.style.display = remember ? '' : 'none';
    if (!remember && usePinEl) {
      usePinEl.checked = false;
      usePin = false;
    }
    if (pinWrap) pinWrap.style.display = (remember && usePin) ? 'block' : 'none';

    if (hintEl) {
      if (!remember) {
        hintEl.textContent = 'Session-only mode: your API key stays in memory for this tab only and is never written to device storage.';
      } else if (usePin) {
        hintEl.textContent = 'Passcode mode: your API key is encrypted with PBKDF2-HMAC-SHA256 before saving to device storage.';
      } else {
        hintEl.textContent = 'Uncheck "Remember" for session-only mode, or enable passcode encryption on shared devices.';
      }
    }
    if (forgetBtn) {
      forgetBtn.style.display = storage.hasAnyStoredKey() ? 'inline-block' : 'none';
    }
    updateApiKeyPlaceholder();
  }

  function showUnlockScreen() {
    var doc = root.document;
    doc.getElementById('setup-screen').style.display = 'none';
    doc.getElementById('chat-screen').style.display = 'none';
    var unlockEl = doc.getElementById('unlock-screen');
    unlockEl.style.display = '-webkit-box';
    unlockEl.style.display = '-webkit-flex';
    unlockEl.style.display = 'flex';
    var errEl = doc.getElementById('unlock-error');
    if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }
    var pinEl = doc.getElementById('unlock-pin-input');
    if (pinEl) pinEl.value = '';
  }

  function showSetupScreen() {
    var doc = root.document;
    doc.getElementById('unlock-screen').style.display = 'none';
    doc.getElementById('chat-screen').style.display = 'none';
    var setupEl = doc.getElementById('setup-screen');
    setupEl.style.display = '-webkit-box';
    setupEl.style.display = '-webkit-flex';
    setupEl.style.display = 'flex';
    updateKeySecurityUI();
  }

  function showChatScreen() {
    var doc = root.document;
    doc.getElementById('unlock-screen').style.display = 'none';
    doc.getElementById('setup-screen').style.display = 'none';
    var chatEl = doc.getElementById('chat-screen');
    chatEl.style.display = '-webkit-box';
    chatEl.style.display = '-webkit-flex';
    chatEl.style.display = 'flex';
    updateLockButtonVisibility();
  }

  function forgetSavedKey(skipConfirm) {
    if (!skipConfirm && !root.confirm('Remove your saved OpenRouter API key from this device?')) return;
    storage.forgetAllKeys();
    HAS_PIN_VAULT = false;
    var doc = root.document;
    var keyInput = doc.getElementById('api-key-input');
    if (keyInput) keyInput.value = '';
    var pin1 = doc.getElementById('setup-pin-input');
    var pin2 = doc.getElementById('setup-pin-confirm');
    var usePinEl = doc.getElementById('use-pin-checkbox');
    if (pin1) pin1.value = '';
    if (pin2) pin2.value = '';
    if (usePinEl) usePinEl.checked = false;
    updateKeySecurityUI();
    updateLockButtonVisibility();
  }

  function lockApp() {
    if (isLoading) stopGeneration();
    storage.clearActiveKey();
    var keyInput = root.document.getElementById('api-key-input');
    if (keyInput) keyInput.value = '';
    closeHistoryDrawer();
    if (storage.hasEncryptedVault()) {
      showUnlockScreen();
    } else {
      showSetupScreen();
    }
  }

  function attemptUnlock() {
    var doc = root.document;
    var pinEl = doc.getElementById('unlock-pin-input');
    var errEl = doc.getElementById('unlock-error');
    var btn = doc.getElementById('unlock-submit-btn');
    var passcode = pinEl ? pinEl.value : '';
    if (!passcode) {
      if (errEl) { errEl.textContent = 'Please enter your passcode.'; errEl.style.display = 'block'; }
      return;
    }
    if (!storage.hasEncryptedVault()) {
      showSetupScreen();
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = 'Decrypting...'; }
    setTimeout(function () {
      var unlocked = storage.unlockVault(passcode);
      if (btn) { btn.disabled = false; btn.textContent = 'Unlock'; }
      if (!unlocked) {
        if (errEl) { errEl.textContent = 'Incorrect passcode. Please try again.'; errEl.style.display = 'block'; }
        if (pinEl) { pinEl.value = ''; pinEl.focus(); }
        return;
      }
      HAS_PIN_VAULT = true;
      REMEMBER_KEY = true;
      if (pinEl) pinEl.value = '';
      enterChatSession();
    }, 20);
  }

  function resetEncryptedVault() {
    if (!root.confirm('This will clear the encrypted API key so you can enter a new key. Your chat history will stay intact. Continue?')) return;
    forgetSavedKey(true);
    showSetupScreen();
  }

  // ─── MODEL SELECTION & CACHE ───
  function isModelInList(modelId) {
    for (var i = 0; i < allModels.length; i++) {
      if (allModels[i].id === modelId) return true;
    }
    return false;
  }

  function handleModelChange() {
    var doc = root.document;
    var select = doc.getElementById('model-select');
    var customGroup = doc.getElementById('group-custom-model');
    if (!select) return;
    if (select.value === '__custom__') {
      if (customGroup) customGroup.style.display = 'block';
      var customInput = doc.getElementById('custom-model-input');
      if (customInput && customInput.value.trim()) {
        selectedModelId = customInput.value.trim();
      }
    } else {
      if (customGroup) customGroup.style.display = 'none';
      if (select.value) selectedModelId = select.value;
    }
  }

  function renderModels(filterText) {
    var doc = root.document;
    var select = doc.getElementById('model-select');
    var currentVal = selectedModelId || select.value || MODEL || storage.get(KEYS.model) || storage.DEFAULT_MODEL;
    select.innerHTML = '';
    var query = filterText ? filterText.toLowerCase() : '';
    var foundCurrent = false;
    for (var i = 0; i < allModels.length; i++) {
      var m = allModels[i];
      if (query && m.name.toLowerCase().indexOf(query) === -1 && m.id.toLowerCase().indexOf(query) === -1) continue;
      var opt = doc.createElement('option');
      opt.value = m.id;
      opt.textContent = m.name;
      if (m.id === currentVal) { opt.selected = true; foundCurrent = true; }
      select.appendChild(opt);
    }

    var customOpt = doc.createElement('option');
    customOpt.value = '__custom__';
    customOpt.textContent = 'Custom Model Slug...';
    if (!foundCurrent && currentVal && currentVal !== '__custom__' && !query) {
      customOpt.selected = true;
    }
    select.appendChild(customOpt);

    if (foundCurrent) {
      select.value = currentVal;
    } else if (!query && currentVal && !isModelInList(currentVal)) {
      select.value = '__custom__';
    } else if (select.options.length > 0) {
      select.options[0].selected = true;
    }
  }

  function filterModels() {
    renderModels(root.document.getElementById('model-filter').value);
    handleModelChange();
  }

  function refreshModels() {
    var doc = root.document;
    var btn = doc.getElementById('refresh-models-btn');
    if (btn) btn.textContent = 'Loading...';
    api.fetchModelCatalog(function (err, mergedModels) {
      if (btn) btn.textContent = 'Refresh Models';
      if (err || !mergedModels) {
        root.alert(err || 'Failed to load models.');
        return;
      }
      allModels = mergedModels;
      renderModels(doc.getElementById('model-filter').value);
      handleModelChange();
    });
  }

  // ─── CHAT HISTORY MANAGEMENT ───
  function saveCurrentChat() {
    if (!currentChatId || conversationHistory.length === 0) return;
    var chatObj = null;
    for (var i = 0; i < chats.length; i++) {
      if (chats[i].id === currentChatId) {
        chatObj = chats[i];
        break;
      }
    }

    if (!chatObj) {
      var title = 'New Chat';
      for (var j = 0; j < conversationHistory.length; j++) {
        if (conversationHistory[j].role === 'user') {
          var rawContent = conversationHistory[j].content;
          var userText = typeof rawContent === 'string'
            ? rawContent
            : (rawContent && rawContent[0] && rawContent[0].text ? rawContent[0].text : 'Image Chat');
          title = userText.substring(0, 30);
          if (userText.length > 30) title += '...';
          break;
        }
      }
      chatObj = {
        id: currentChatId,
        title: title,
        updatedAt: new Date().getTime(),
        pinned: false,
        manualTitle: false,
        messages: []
      };
      chats.unshift(chatObj);
    }

    chatObj.messages = JSON.parse(JSON.stringify(conversationHistory));
    chatObj.updatedAt = new Date().getTime();
    storage.sortChats(chats);
    storage.debouncedSaveChats(chats, currentChatId);
  }

  function togglePinChat(id) {
    for (var i = 0; i < chats.length; i++) {
      if (chats[i].id === id) {
        chats[i].pinned = !chats[i].pinned;
        break;
      }
    }
    storage.sortChats(chats);
    storage.saveChats(chats, currentChatId);
    renderHistoryList();
  }

  function renameChat(id) {
    var target = null;
    for (var i = 0; i < chats.length; i++) {
      if (chats[i].id === id) {
        target = chats[i];
        break;
      }
    }
    if (!target) return;
    var nextTitle = root.prompt('Rename conversation:', target.title || 'New Chat');
    if (nextTitle === null) return;
    nextTitle = nextTitle.trim();
    if (!nextTitle) return;
    target.title = nextTitle.substring(0, 120);
    target.manualTitle = true;
    storage.saveChats(chats, currentChatId);
    renderHistoryList();
  }

  function renderHistoryList() {
    var doc = root.document;
    var listEl = doc.getElementById('history-list');
    listEl.innerHTML = '';

    if (chats.length === 0) {
      var emptyMsg = doc.createElement('div');
      emptyMsg.style.padding = '24px 16px';
      emptyMsg.style.textAlign = 'center';
      emptyMsg.style.color = '#8e8e93';
      emptyMsg.style.fontSize = '14px';
      emptyMsg.textContent = 'No past chats';
      listEl.appendChild(emptyMsg);
      return;
    }

    storage.sortChats(chats);

    for (var i = 0; i < chats.length; i++) {
      (function (chat) {
        var item = doc.createElement('div');
        item.className = 'chat-item' + (chat.id === currentChatId ? ' active-chat' : '');
        item.addEventListener('click', function () { loadChat(chat.id); });

        var textWrap = doc.createElement('div');
        textWrap.className = 'chat-item-text';

        var title = doc.createElement('div');
        title.className = 'chat-item-title';
        if (chat.pinned) {
          var pinTag = doc.createElement('span');
          pinTag.className = 'chat-pin-tag';
          pinTag.textContent = 'PIN';
          title.appendChild(pinTag);
        }
        title.appendChild(doc.createTextNode((chat.title || 'New Chat') + ' '));

        var badge = doc.createElement('span');
        badge.className = 'chat-item-badge';
        var msgCount = chat.messages ? chat.messages.length : 0;
        badge.textContent = msgCount + ' msgs';
        title.appendChild(badge);

        var date = doc.createElement('div');
        date.className = 'chat-item-date';
        var d = new Date(chat.updatedAt || new Date().getTime());
        var hh = d.getHours();
        var mm = d.getMinutes();
        date.textContent = d.toLocaleDateString() + ' ' + (hh < 10 ? '0' + hh : hh) + ':' + (mm < 10 ? '0' + mm : mm);

        textWrap.appendChild(title);
        textWrap.appendChild(date);

        var actionsWrap = doc.createElement('div');
        actionsWrap.className = 'chat-item-actions';

        var pinBtn = doc.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = 'chat-item-icon-btn' + (chat.pinned ? ' pinned' : '');
        pinBtn.setAttribute('aria-label', chat.pinned ? 'Unpin chat' : 'Pin chat');
        pinBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>';
        pinBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          togglePinChat(chat.id);
        });

        var renameBtn = doc.createElement('button');
        renameBtn.type = 'button';
        renameBtn.className = 'chat-item-icon-btn';
        renameBtn.setAttribute('aria-label', 'Rename chat');
        renameBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.9959.9959 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';
        renameBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          renameChat(chat.id);
        });

        var delBtn = doc.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'chat-item-icon-btn delete-btn';
        delBtn.setAttribute('aria-label', 'Delete chat');
        delBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zm2.46-7.12l1.41-1.41L12 12.59l2.12-2.12 1.41 1.41L13.41 14l2.12 2.12-1.41 1.41L12 15.41l-2.12 2.12-1.41-1.41L10.59 14l-2.13-2.12zM15.5 4l-1-1h-5l-1 1H5v2h14V4z"/></svg>';
        delBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          deleteChat(chat.id);
        });

        actionsWrap.appendChild(pinBtn);
        actionsWrap.appendChild(renameBtn);
        actionsWrap.appendChild(delBtn);

        item.appendChild(textWrap);
        item.appendChild(actionsWrap);
        listEl.appendChild(item);
      })(chats[i]);
    }

    var searchEl = doc.getElementById('history-search');
    if (searchEl && searchEl.value) {
      applyHistoryFilter(searchEl.value);
    }
  }

  function openHistoryDrawer() {
    var doc = root.document;
    renderHistoryList();
    doc.getElementById('history-overlay').className = 'drawer-overlay show';
    setTimeout(function () {
      doc.getElementById('history-drawer').className = 'history-drawer open';
    }, 10);
  }

  function closeHistoryDrawer() {
    var doc = root.document;
    doc.getElementById('history-drawer').className = 'history-drawer';
    setTimeout(function () {
      doc.getElementById('history-overlay').className = 'drawer-overlay';
    }, 300);
  }

  function startNewChat() {
    if (isLoading) stopGeneration();
    var doc = root.document;
    conversationHistory = [];
    currentChatId = new Date().getTime().toString();
    userScrolledUp = false;
    var messagesEl = doc.getElementById('messages');
    while (messagesEl.firstChild) {
      messagesEl.removeChild(messagesEl.firstChild);
    }
    messagesEl.appendChild(buildEmptyStateElement());

    var ta = doc.getElementById('user-input');
    if (ta) {
      var draft = storage.get(KEYS.draftPrefix + currentChatId);
      ta.value = draft || '';
      ta.style.height = 'auto';
      if (draft) triggerInputEvent(ta);
    }

    closeHistoryDrawer();
    updateSendButtonState();
  }

  function loadChat(id) {
    if (isLoading) stopGeneration();
    var doc = root.document;
    var chatObj = null;
    for (var i = 0; i < chats.length; i++) {
      if (chats[i].id === id) {
        chatObj = chats[i];
        break;
      }
    }
    if (!chatObj) return;

    currentChatId = chatObj.id;
    conversationHistory = JSON.parse(JSON.stringify(chatObj.messages || []));
    userScrolledUp = false;

    var messagesEl = doc.getElementById('messages');
    while (messagesEl.firstChild) {
      messagesEl.removeChild(messagesEl.firstChild);
    }

    if (conversationHistory.length === 0) {
      messagesEl.appendChild(buildEmptyStateElement());
    } else {
      for (var j = 0; j < conversationHistory.length; j++) {
        var msg = conversationHistory[j];
        var role = msg.role === 'user' ? 'user' : 'ai';
        if (Array.isArray(msg.content)) {
          var uiHtml = '';
          var rawText = '';
          for (var k = 0; k < msg.content.length; k++) {
            var part = msg.content[k];
            if (part.type === 'image_url' && part.image_url && sanitizer.isSafeImageDataUrl(part.image_url.url)) {
              uiHtml += '<img src="' + sanitizer.escapeHTML(part.image_url.url) + '" alt="Attached image" class="img-bubble"><br>';
            }
            if (part.type === 'text' && typeof part.text === 'string') {
              if (role === 'user') {
                uiHtml += sanitizer.escapeHTML(part.text).replace(/\n/g, '<br>');
              } else {
                uiHtml += markdown.formatMarkdown(part.text, false);
              }
              rawText += (rawText ? '\n' : '') + part.text;
            }
          }
          appendBubble(role, uiHtml, false, true, true, rawText);
        } else {
          var contentStr = typeof msg.content === 'string' ? msg.content : '';
          if (role === 'user') {
            appendBubble(role, sanitizer.escapeHTML(contentStr).replace(/\n/g, '<br>'), false, true, true, contentStr);
          } else {
            appendBubble(role, contentStr, false, true, false, contentStr);
          }
        }
      }
    }

    var ta = doc.getElementById('user-input');
    if (ta) {
      var draft = storage.get(KEYS.draftPrefix + currentChatId);
      ta.value = draft || '';
      ta.style.height = 'auto';
      if (draft) triggerInputEvent(ta);
    }

    closeHistoryDrawer();
    updateSendButtonState();
    scrollToBottom(true);
  }

  function deleteChat(id) {
    if (root.confirm('Are you sure you want to delete this chat?')) {
      var newChats = [];
      for (var i = 0; i < chats.length; i++) {
        if (chats[i].id !== id) newChats.push(chats[i]);
      }
      chats = newChats;
      storage.remove(KEYS.draftPrefix + id);
      storage.saveChats(chats, currentChatId);
      renderHistoryList();
      if (id === currentChatId) {
        startNewChat();
      }
    }
  }

  function showClearAllConfirm() {
    root.document.getElementById('confirm-all-overlay').className = 'confirm-overlay show';
  }

  function hideClearAllConfirm() {
    root.document.getElementById('confirm-all-overlay').className = 'confirm-overlay';
  }

  function clearAllChats() {
    chats = [];
    storage.saveChats(chats, currentChatId);
    storage.pruneStaleDrafts(chats, currentChatId);
    renderHistoryList();
    hideClearAllConfirm();
    startNewChat();
  }

  function applyHistoryFilter(rawQuery) {
    var q = (rawQuery || '').toLowerCase();
    var listEl = root.document.getElementById('history-list');
    var items = listEl.getElementsByClassName('chat-item');
    for (var i = 0; i < items.length; i++) {
      var titleEl = items[i].querySelector('.chat-item-title');
      var title = titleEl ? titleEl.textContent.toLowerCase() : '';
      if (title.indexOf(q) > -1) {
        items[i].style.display = '-webkit-box';
        items[i].style.display = '-webkit-flex';
        items[i].style.display = 'flex';
      } else {
        items[i].style.display = 'none';
      }
    }
  }

  function filterHistory() {
    if (filterHistoryDebounceTimer) clearTimeout(filterHistoryDebounceTimer);
    filterHistoryDebounceTimer = setTimeout(function () {
      applyHistoryFilter(root.document.getElementById('history-search').value);
    }, 150);
  }

  function renderCustomPersonas() {
    var doc = root.document;
    var pSel = doc.getElementById('persona-select');
    var options = pSel.options;
    for (var i = options.length - 1; i >= 0; i--) {
      if (options[i].className === 'custom-opt') pSel.removeChild(options[i]);
    }
    var customIdx = pSel.options.length - 1;
    for (var j = 0; j < customPersonas.length; j++) {
      var opt = doc.createElement('option');
      opt.value = customPersonas[j].prompt;
      opt.textContent = customPersonas[j].name;
      opt.className = 'custom-opt';
      pSel.insertBefore(opt, pSel.options[customIdx]);
    }
  }

  function saveCustomPersona() {
    var doc = root.document;
    var promptText = doc.getElementById('system-prompt-input').value.trim();
    if (!promptText) return;
    var name = promptText.substring(0, 24) + (promptText.length > 24 ? '...' : '');
    customPersonas.push({ name: name, prompt: promptText });
    storage.set(KEYS.customPersonas, JSON.stringify(customPersonas));
    renderCustomPersonas();
    doc.getElementById('persona-select').value = promptText;
    handlePersonaChange();
    root.alert('Persona saved!');
  }

  function updateTokenDisplay() {
    var tc = root.document.getElementById('nav-token-counter');
    if (!tc) return;
    if (sessionTokens > 0) {
      tc.style.display = 'inline-block';
      tc.textContent = sessionTokens + ' tokens';
    } else {
      tc.style.display = 'none';
    }
  }

  function handlePersonaChange() {
    var doc = root.document;
    var val = doc.getElementById('persona-select').value;
    doc.getElementById('group-system-prompt').style.display = (val === 'custom') ? 'block' : 'none';
  }

  // ─── IOS 9 CLIPBOARD & UNIFIED BACKUP / EXPORT / IMPORT SHEET ───
  function supportsNativeDownload() {
    var a = root.document.createElement('a');
    var ua = (root.navigator && root.navigator.userAgent) ? root.navigator.userAgent : '';
    var isLegacyIOS = /iPad|iPhone|iPod/.test(ua) && /OS [1-9]_|OS 1[0-2]_/.test(ua);
    return ('download' in a) && !isLegacyIOS;
  }

  function tryExecCopy(text) {
    var ua = (root.navigator && root.navigator.userAgent) ? root.navigator.userAgent : '';
    if (/iPad|iPhone|iPod/.test(ua) && /OS [1-9]_/.test(ua)) {
      return false;
    }
    var doc = root.document;
    var ta = doc.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    doc.body.appendChild(ta);
    ta.focus();
    ta.select();
    var ok = false;
    try {
      ok = doc.execCommand('copy') === true;
    } catch (e) {
      ok = false;
    }
    if (ta.parentNode) ta.parentNode.removeChild(ta);
    return ok;
  }

  function safeCopyText(text, triggerBtn) {
    if (!text) return;
    if (tryExecCopy(text)) {
      if (triggerBtn) {
        var prevText = triggerBtn.textContent;
        triggerBtn.textContent = 'Copied!';
        setTimeout(function () { triggerBtn.textContent = prevText; }, 1800);
      }
      return;
    }
    openCopySheet(text);
  }

  function exportCurrentChatMarkdown() {
    var title = 'LegacyChat Conversation';
    for (var i = 0; i < chats.length; i++) {
      if (chats[i].id === currentChatId && chats[i].title) {
        title = chats[i].title;
        break;
      }
    }
    var lines = ['# ' + title, ''];
    for (var j = 0; j < conversationHistory.length; j++) {
      var m = conversationHistory[j];
      var label = m.role === 'user' ? 'You' : 'Assistant';
      lines.push('### ' + label);
      if (typeof m.content === 'string') {
        lines.push(m.content);
      } else if (Array.isArray(m.content)) {
        for (var k = 0; k < m.content.length; k++) {
          if (m.content[k].type === 'text' && m.content[k].text) lines.push(m.content[k].text);
          if (m.content[k].type === 'image_url') lines.push('[Image attached]');
        }
      }
      lines.push('');
    }
    return lines.join('\n');
  }

  function selectSheetText() {
    var doc = root.document;
    var ta = doc.getElementById('sheet-textarea');
    var status = doc.getElementById('sheet-status');
    if (!ta) return;
    ta.focus();
    try {
      ta.setSelectionRange(0, ta.value.length);
    } catch (e) {
      ta.select();
    }
    if (status) status.textContent = 'Text selected. Tap Copy in the browser or iOS popup menu.';
  }

  function openCopySheet(text) {
    var doc = root.document;
    doc.getElementById('sheet-title').textContent = 'Select & Copy';
    doc.getElementById('sheet-subtitle').textContent = 'Tap Select All and choose Copy from the iOS popup menu (iOS 9 Safari fallback).';
    doc.getElementById('sheet-tabs').className = 'sheet-tabs';
    var ta = doc.getElementById('sheet-textarea');
    ta.value = text || '';
    ta.placeholder = '';
    doc.getElementById('sheet-status').textContent = '';

    doc.getElementById('sheet-select-btn').style.display = 'inline-block';
    doc.getElementById('sheet-copy-btn').style.display = 'inline-block';
    doc.getElementById('sheet-download-btn').style.display = 'none';
    doc.getElementById('sheet-file-btn').style.display = 'none';
    doc.getElementById('sheet-import-btn').style.display = 'none';

    doc.getElementById('sheet-overlay').className = 'sheet-overlay show';
    setTimeout(selectSheetText, 60);
  }

  function updateExportSheetContent(format) {
    var doc = root.document;
    currentExportFormat = format === 'md' ? 'md' : 'json';
    var tabA = doc.getElementById('sheet-tab-a');
    var tabB = doc.getElementById('sheet-tab-b');
    if (tabA) tabA.className = 'sheet-tab-btn' + (currentExportFormat === 'json' ? ' active' : '');
    if (tabB) tabB.className = 'sheet-tab-btn' + (currentExportFormat === 'md' ? ' active' : '');
    var ta = doc.getElementById('sheet-textarea');
    ta.value = currentExportFormat === 'md' ? exportCurrentChatMarkdown() : JSON.stringify(chats, null, 2);
    doc.getElementById('sheet-status').textContent = '';
  }

  function openExportSheet() {
    var doc = root.document;
    closeHistoryDrawer();
    doc.getElementById('sheet-title').textContent = 'Backup & Export';
    doc.getElementById('sheet-subtitle').textContent = supportsNativeDownload()
      ? 'Download a backup file or copy your chats as JSON or Markdown.'
      : 'iOS 9 Safari does not support direct file downloads. Tap Select All and copy this backup to Notes or Mail.';
    doc.getElementById('sheet-tabs').className = 'sheet-tabs show';

    doc.getElementById('sheet-select-btn').style.display = 'inline-block';
    doc.getElementById('sheet-copy-btn').style.display = 'inline-block';
    doc.getElementById('sheet-download-btn').style.display = supportsNativeDownload() ? 'inline-block' : 'none';
    doc.getElementById('sheet-file-btn').style.display = 'none';
    doc.getElementById('sheet-import-btn').style.display = 'none';

    updateExportSheetContent('json');
    doc.getElementById('sheet-overlay').className = 'sheet-overlay show';
  }

  function openImportSheet() {
    var doc = root.document;
    closeHistoryDrawer();
    doc.getElementById('sheet-title').textContent = 'Import Backup';
    doc.getElementById('sheet-subtitle').textContent = 'Paste a LegacyChat JSON backup below (works on iOS 9 without Files app) or choose a .json file.';
    doc.getElementById('sheet-tabs').className = 'sheet-tabs';
    var ta = doc.getElementById('sheet-textarea');
    ta.value = '';
    ta.placeholder = 'Paste exported LegacyChat JSON backup here...';
    doc.getElementById('sheet-status').textContent = '';

    doc.getElementById('sheet-select-btn').style.display = 'none';
    doc.getElementById('sheet-copy-btn').style.display = 'none';
    doc.getElementById('sheet-download-btn').style.display = 'none';
    doc.getElementById('sheet-file-btn').style.display = 'inline-block';
    doc.getElementById('sheet-import-btn').style.display = 'inline-block';

    doc.getElementById('sheet-overlay').className = 'sheet-overlay show';
  }

  function closeSheetModal() {
    root.document.getElementById('sheet-overlay').className = 'sheet-overlay';
  }

  function downloadSheetContent() {
    var doc = root.document;
    var content = doc.getElementById('sheet-textarea').value;
    var isMd = currentExportFormat === 'md';
    var fileName = isMd ? 'legacychat-conversation.md' : 'legacychat-history.json';
    var mime = isMd ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8';
    var a = doc.createElement('a');
    var urlApi = root.URL || root.webkitURL;
    var blobUrl = null;
    if (typeof root.Blob !== 'undefined' && urlApi && urlApi.createObjectURL) {
      var blob = new root.Blob([content], { type: mime });
      blobUrl = urlApi.createObjectURL(blob);
      a.setAttribute('href', blobUrl);
    } else {
      a.setAttribute('href', 'data:' + mime + ',' + encodeURIComponent(content));
    }
    a.setAttribute('download', fileName);
    doc.body.appendChild(a);
    a.click();
    if (a.parentNode) a.parentNode.removeChild(a);
    if (blobUrl) {
      setTimeout(function () { urlApi.revokeObjectURL(blobUrl); }, 2000);
    }
    doc.getElementById('sheet-status').textContent = 'Download started (' + fileName + ').';
  }

  function importJsonString(rawJson) {
    var statusEl = root.document.getElementById('sheet-status');
    try {
      var parsed = JSON.parse(rawJson);
      var validChats = sanitizer.sanitizeImportedHistory(parsed);
      if (!validChats) {
        if (statusEl) statusEl.textContent = 'Invalid backup format: expected a JSON array of chats.';
        else root.alert('Invalid backup format.');
        return;
      }
      var existingIds = {};
      for (var i = 0; i < chats.length; i++) existingIds[chats[i].id] = true;
      var added = 0;
      for (var j = 0; j < validChats.length; j++) {
        if (!existingIds[validChats[j].id]) {
          chats.push(validChats[j]);
          existingIds[validChats[j].id] = true;
          added++;
        }
      }
      storage.sortChats(chats);
      storage.saveChats(chats, currentChatId);
      renderHistoryList();
      closeSheetModal();
      root.alert('Imported ' + added + ' conversation(s) safely!');
    } catch (err) {
      if (statusEl) statusEl.textContent = 'Could not parse JSON. Please verify the backup text.';
      else root.alert('Invalid JSON file.');
    }
  }

  function importHistory(event) {
    var file = event.target.files[0];
    if (!file) return;
    var reader = new root.FileReader();
    reader.onload = function (e) {
      importJsonString(e.target.result);
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  // ─── SCROLL & INPUT HELPERS ───
  function handleScroll() {
    var doc = root.document;
    var wrap = doc.getElementById('messages');
    var btn = doc.getElementById('scroll-bottom-btn');
    if (!wrap || !btn) return;
    var distFromBottom = wrap.scrollHeight - (wrap.scrollTop + wrap.clientHeight);
    userScrolledUp = distFromBottom > 80;
    if (distFromBottom > 150) {
      btn.style.display = '-webkit-flex';
      btn.style.display = 'flex';
    } else {
      btn.style.display = 'none';
    }
  }

  function focusField(id) {
    var el = root.document.getElementById(id);
    if (el && el.className.indexOf('focused') === -1) {
      el.className += ' focused';
    }
  }

  function blurField(id) {
    var el = root.document.getElementById(id);
    if (el) {
      el.className = el.className.replace(/\s*focused\b/g, '');
    }
  }

  function updateSendButtonState() {
    var doc = root.document;
    var ta = doc.getElementById('user-input');
    var text = ta ? ta.value.trim() : '';
    var sendBtn = doc.getElementById('send-btn');
    if (sendBtn) sendBtn.disabled = ((!text && !currentImageBase64) || isLoading);
  }

  // ─── SETUP & SESSION ENTRY ───
  function enterChatSession() {
    showChatScreen();

    var shortModel = MODEL.split('/')[1] || MODEL;
    var badgeEl = root.document.querySelector('.nav-model-badge');
    if (badgeEl) badgeEl.textContent = shortModel;

    updateTokenDisplay();

    if (!currentChatId) {
      if (chats.length > 0) {
        loadChat(chats[0].id);
      } else {
        startNewChat();
      }
    }
    updateSendButtonState();
  }

  function startChat() {
    var doc = root.document;
    var keyInputVal = doc.getElementById('api-key-input').value.trim();
    var selectVal = doc.getElementById('model-select').value;
    var model = selectVal;
    if (selectVal === '__custom__') {
      model = doc.getElementById('custom-model-input').value.trim();
      if (!model || model.indexOf('/') === -1) {
        root.alert('Please enter a valid OpenRouter model slug (e.g. provider/model-name).');
        return;
      }
    }

    var personaVal = doc.getElementById('persona-select').value;
    var sys = personaVal === 'custom' ? doc.getElementById('system-prompt-input').value.trim() : personaVal;

    var parsedTemp = parseFloat(doc.getElementById('temp-input').value);
    var parsedTokens = parseInt(doc.getElementById('tokens-input').value, 10);
    var parsedCtx = parseInt(doc.getElementById('context-limit-select').value, 10);
    ADVANCED.temp = isNaN(parsedTemp) ? 0.7 : Math.max(0, Math.min(2, parsedTemp));
    ADVANCED.tokens = isNaN(parsedTokens) ? 2048 : Math.max(16, Math.min(32768, parsedTokens));
    ADVANCED.contextLimit = isNaN(parsedCtx) ? 0 : Math.max(0, parsedCtx);

    var remember = doc.getElementById('remember-key-checkbox').checked;
    var usePin = remember && doc.getElementById('use-pin-checkbox').checked;
    var pin1 = doc.getElementById('setup-pin-input').value;
    var pin2 = doc.getElementById('setup-pin-confirm').value;

    if (usePin && (pin1 || pin2 || !storage.hasEncryptedVault() || keyInputVal)) {
      if (pin1.length < 4) {
        root.alert('Please enter a passcode with at least 4 characters.');
        return;
      }
      if (pin1 !== pin2) {
        root.alert('Passcodes do not match.');
        return;
      }
    }

    var keyRes = storage.saveKeyWithPolicy(keyInputVal, remember, usePin, pin1);
    if (!keyRes.ok) {
      root.alert(keyRes.error);
      return;
    }

    REMEMBER_KEY = remember;
    HAS_PIN_VAULT = keyRes.hasPinVault;
    doc.getElementById('api-key-input').value = '';
    doc.getElementById('setup-pin-input').value = '';
    doc.getElementById('setup-pin-confirm').value = '';

    MODEL = model;
    selectedModelId = model;
    SYSTEM_PROMPT = sys || 'You are a helpful assistant.';

    storage.set(KEYS.model, model);
    storage.set(KEYS.personaSelect, personaVal);
    if (personaVal === 'custom') storage.set(KEYS.customPersona, sys);
    storage.set(KEYS.temp, String(ADVANCED.temp));
    storage.set(KEYS.tokens, String(ADVANCED.tokens));
    storage.set(KEYS.contextLimit, String(ADVANCED.contextLimit));

    enterChatSession();
  }

  function showSettings() {
    var doc = root.document;
    closeHistoryDrawer();
    showSetupScreen();

    doc.getElementById('api-key-input').value = '';
    doc.getElementById('remember-key-checkbox').checked = REMEMBER_KEY;
    doc.getElementById('use-pin-checkbox').checked = HAS_PIN_VAULT;
    doc.getElementById('setup-pin-input').value = '';
    doc.getElementById('setup-pin-confirm').value = '';
    updateKeySecurityUI();

    renderModels(doc.getElementById('model-filter').value);
    var selectEl = doc.getElementById('model-select');
    if (isModelInList(MODEL)) {
      selectEl.value = MODEL;
      doc.getElementById('group-custom-model').style.display = 'none';
    } else if (MODEL) {
      selectEl.value = '__custom__';
      doc.getElementById('custom-model-input').value = MODEL;
      doc.getElementById('group-custom-model').style.display = 'block';
    }

    var pSel = doc.getElementById('persona-select');
    var found = false;
    for (var i = 0; i < pSel.options.length; i++) {
      if (pSel.options[i].value === SYSTEM_PROMPT) { pSel.value = SYSTEM_PROMPT; found = true; break; }
    }
    if (!found) {
      pSel.value = 'custom';
      doc.getElementById('system-prompt-input').value = SYSTEM_PROMPT;
    }
    handlePersonaChange();
  }

  // ─── LOW-RAM CAMERA IMAGE RESIZER (OBJECTURL + CANVAS CLEANUP) ───
  function handleImageUpload(event) {
    var doc = root.document;
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    if (file.type && file.type.indexOf('image/') !== 0) {
      root.alert('Please choose a valid image file.');
      event.target.value = '';
      return;
    }
    if (file.size && file.size > 15 * 1024 * 1024) {
      root.alert('Image is larger than 15MB. Please select a smaller photo.');
      event.target.value = '';
      return;
    }

    var urlApi = root.URL || root.webkitURL;
    var objectUrl = null;

    function processLoadedImage(img) {
      var maxW = 800;
      var maxH = 800;
      var w = img.naturalWidth || img.width;
      var h = img.naturalHeight || img.height;
      if (!w || !h) {
        root.alert('Could not decode selected image.');
        return;
      }
      if (w > maxW || h > maxH) {
        var ratio = Math.min(maxW / w, maxH / h);
        w = Math.max(1, Math.round(w * ratio));
        h = Math.max(1, Math.round(h * ratio));
      }
      var canvas = doc.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      currentImageBase64 = canvas.toDataURL('image/jpeg', 0.6);

      canvas.width = 0;
      canvas.height = 0;
      if (objectUrl && urlApi && urlApi.revokeObjectURL) {
        urlApi.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
      img.src = '';

      doc.getElementById('image-preview').src = currentImageBase64;
      doc.getElementById('image-preview-wrap').style.display = 'block';
      updateSendButtonState();
    }

    var img = new root.Image();
    img.onload = function () { processLoadedImage(img); };
    img.onerror = function () {
      if (objectUrl && urlApi && urlApi.revokeObjectURL) {
        urlApi.revokeObjectURL(objectUrl);
      }
      root.alert('Failed to load image.');
    };

    if (urlApi && typeof urlApi.createObjectURL === 'function') {
      objectUrl = urlApi.createObjectURL(file);
      img.src = objectUrl;
    } else {
      var reader = new root.FileReader();
      reader.onload = function (e) { img.src = e.target.result; };
      reader.readAsDataURL(file);
    }
    event.target.value = '';
  }

  function removeImage() {
    var doc = root.document;
    currentImageBase64 = null;
    doc.getElementById('image-preview').src = '';
    doc.getElementById('image-preview-wrap').style.display = 'none';
    updateSendButtonState();
  }

  // ─── DOM TRAVERSAL & STREAMING PIPELINE ───
  function findParentByClass(element, classToken) {
    var cur = element;
    while (cur && cur !== root.document.body) {
      if (cur.className && typeof cur.className === 'string' && (' ' + cur.className + ' ').indexOf(' ' + classToken + ' ') > -1) {
        return cur;
      }
      cur = cur.parentNode;
    }
    return null;
  }

  function findParentRow(element) {
    return findParentByClass(element, 'msg-row');
  }

  function stopGeneration() {
    if (isLoading) {
      api.abortStream();
      var doc = root.document;
      var wrap = doc.getElementById('messages');
      if (wrap.lastChild && wrap.lastChild.querySelector('.typing-dots')) {
        wrap.removeChild(wrap.lastChild);
      }
      isLoading = false;
      updateSendButtonState();
      doc.getElementById('stop-btn').style.display = 'none';
      doc.getElementById('send-btn').style.display = '-webkit-box';
      doc.getElementById('send-btn').style.display = 'flex';
    }
  }

  function generateTitleIfNeeded() {
    if (conversationHistory.length !== 2) return;
    var targetChatId = currentChatId;
    for (var t = 0; t < chats.length; t++) {
      if (chats[t].id === targetChatId && chats[t].manualTitle) return;
    }
    var msgText = typeof conversationHistory[0].content === 'string' ? conversationHistory[0].content : 'Image attached';
    api.generateTitle(MODEL, msgText, function (title) {
      for (var i = 0; i < chats.length; i++) {
        if (chats[i].id === targetChatId && !chats[i].manualTitle) {
          chats[i].title = title;
          storage.saveChats(chats, currentChatId);
          renderHistoryList();
          break;
        }
      }
    });
  }

  function runGeneration(onComplete) {
    var doc = root.document;
    isLoading = true;
    userScrolledUp = false;
    updateSendButtonState();
    doc.getElementById('send-btn').style.display = 'none';
    doc.getElementById('stop-btn').style.display = '-webkit-box';
    doc.getElementById('stop-btn').style.display = 'flex';

    var typingRow = showTyping();
    var currentStreamBubble = null;
    var currentStreamText = '';
    var renderTimer = null;
    var streamDirty = false;
    var lastRenderTime = 0;

    function renderStream(force) {
      if (!currentStreamBubble) return;
      if (!force && !streamDirty) return;
      var now = new Date().getTime();
      var minGap = currentStreamText.length > 6000 ? 200 : (currentStreamText.length > 2500 ? 120 : 60);
      if (!force && (now - lastRenderTime) < minGap) return;
      lastRenderTime = now;
      streamDirty = false;
      var thinkOpen = currentStreamBubble.getAttribute('data-think-open') === 'true';
      currentStreamBubble.innerHTML = sanitizer.sanitizeHTML(markdown.formatMarkdown(currentStreamText, thinkOpen));
      if (!userScrolledUp) {
        scrollToBottom();
      }
    }

    api.streamCompletion(
      {
        model: MODEL,
        systemPrompt: SYSTEM_PROMPT,
        history: conversationHistory,
        maxTokens: ADVANCED.tokens,
        temperature: ADVANCED.temp,
        contextLimit: ADVANCED.contextLimit
      },
      function (chunk) {
        if (typingRow) { removeTyping(typingRow); typingRow = null; }
        if (!currentStreamBubble) {
          currentStreamBubble = appendBubble('ai', '', false, true, true, undefined);
          currentStreamText = '';
          renderTimer = setInterval(function () {
            renderStream(false);
          }, 60);
        }
        currentStreamText += chunk;
        streamDirty = true;
      },
      function (tokensDelta) {
        sessionTokens += tokensDelta;
        updateTokenDisplay();
      },
      function (error) {
        if (renderTimer) { clearInterval(renderTimer); renderTimer = null; }
        renderStream(true);

        if (typingRow) { removeTyping(typingRow); typingRow = null; }
        isLoading = false;
        updateSendButtonState();
        doc.getElementById('stop-btn').style.display = 'none';
        doc.getElementById('send-btn').style.display = '-webkit-box';
        doc.getElementById('send-btn').style.display = 'flex';

        if (error) {
          if (error !== 'abort') appendBubble('ai', error, true);
          else if (currentStreamBubble && currentStreamText) {
            var abortedReply = markdown.cleanAIResponse(currentStreamText);
            var abortedThinkOpen = currentStreamBubble.getAttribute('data-think-open') === 'true';
            currentStreamBubble.innerHTML = sanitizer.sanitizeHTML(markdown.formatMarkdown(abortedReply, abortedThinkOpen));
            appendBubbleActions(currentStreamBubble, 'ai', abortedReply);
            conversationHistory.push({ role: 'assistant', content: abortedReply });
            saveCurrentChat();
            generateTitleIfNeeded();
          }
        } else {
          var cleanedReply = markdown.cleanAIResponse(currentStreamText);
          if (currentStreamBubble) {
            var finalThinkOpen = currentStreamBubble.getAttribute('data-think-open') === 'true';
            currentStreamBubble.innerHTML = sanitizer.sanitizeHTML(markdown.formatMarkdown(cleanedReply, finalThinkOpen));
            appendBubbleActions(currentStreamBubble, 'ai', cleanedReply);
          } else {
            appendBubble('ai', cleanedReply, false, false, false, cleanedReply);
          }
          conversationHistory.push({ role: 'assistant', content: cleanedReply });
          saveCurrentChat();
          generateTitleIfNeeded();
        }

        if (onComplete) onComplete();
      }
    );
  }

  function sendMessage() {
    if (isLoading) return;
    var doc = root.document;
    var ta = doc.getElementById('user-input');
    var text = ta.value.trim();
    if (!text && !currentImageBase64) return;

    hideEmptyState();

    var escapedText = sanitizer.escapeHTML(text).replace(/\n/g, '<br>');
    var uiContent = escapedText;
    if (currentImageBase64 && sanitizer.isSafeImageDataUrl(currentImageBase64)) {
      uiContent = '<img src="' + sanitizer.escapeHTML(currentImageBase64) + '" alt="Attached image" class="img-bubble"><br>' + escapedText;
    }
    appendBubble('user', uiContent, false, false, true, text);

    if (currentImageBase64) {
      var contentArr = [];
      if (text) contentArr.push({ type: 'text', text: text });
      contentArr.push({ type: 'image_url', image_url: { url: currentImageBase64 } });
      conversationHistory.push({ role: 'user', content: contentArr });
    } else {
      conversationHistory.push({ role: 'user', content: text });
    }

    removeImage();
    saveCurrentChat();

    ta.value = '';
    ta.style.height = 'auto';
    var charCounter = doc.getElementById('char-counter');
    if (charCounter) charCounter.style.display = 'none';

    if (currentChatId) storage.remove(KEYS.draftPrefix + currentChatId);

    runGeneration();
  }

  function hideEmptyState() {
    var el = root.document.getElementById('empty-state');
    if (el) el.style.display = 'none';
  }

  function copyCodeBlock(btn) {
    var container = findParentByClass(btn, 'code-block-container');
    var codeEl = container ? container.querySelector('code') : null;
    if (!codeEl) return;
    var text = codeEl.textContent || codeEl.innerText || '';
    safeCopyText(text, btn);
  }

  function editMessage(btn) {
    var doc = root.document;
    var row = findParentRow(btn);
    if (!row) return;
    var wrap = doc.getElementById('messages');
    var nodes = wrap.querySelectorAll('.msg-row:not(.is-error)');
    var idx = -1;
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i] === row) { idx = i; break; }
    }
    if (idx === -1) return;
    var msg = conversationHistory[idx];
    var text = '';
    if (typeof msg.content === 'string') {
      text = msg.content;
    } else if (Array.isArray(msg.content)) {
      for (var c = 0; c < msg.content.length; c++) {
        if (msg.content[c].type === 'text') text = msg.content[c].text;
        if (msg.content[c].type === 'image_url' && msg.content[c].image_url && sanitizer.isSafeImageDataUrl(msg.content[c].image_url.url)) {
          currentImageBase64 = msg.content[c].image_url.url;
          doc.getElementById('image-preview').src = currentImageBase64;
          doc.getElementById('image-preview-wrap').style.display = 'block';
        }
      }
    }
    var ta = doc.getElementById('user-input');
    ta.value = text;
    triggerInputEvent(ta);
    conversationHistory = conversationHistory.slice(0, idx);
    while (wrap.lastChild && wrap.lastChild !== row.previousSibling) {
      wrap.removeChild(wrap.lastChild);
    }
    saveCurrentChat();
  }

  function regenerateMessage(btn) {
    if (isLoading) return;
    var row = findParentRow(btn);
    if (!row) return;
    var wrap = root.document.getElementById('messages');
    var nodes = wrap.querySelectorAll('.msg-row:not(.is-error)');
    var idx = -1;
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i] === row) { idx = i; break; }
    }
    if (idx === -1) return;
    conversationHistory = conversationHistory.slice(0, idx);
    while (wrap.lastChild && wrap.lastChild !== row.previousSibling) {
      wrap.removeChild(wrap.lastChild);
    }
    saveCurrentChat();
    runGeneration();
  }

  function copyMessage(btn) {
    var text = btn.getAttribute('data-raw');
    if (!text) return;
    safeCopyText(text, btn);
  }

  function appendBubbleActions(bubble, role, rawTextContent) {
    if (!bubble || rawTextContent === undefined) return;
    var doc = root.document;
    var existing = bubble.querySelector('.bubble-actions');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
    var actions = doc.createElement('div');
    actions.className = 'bubble-actions';
    if (role === 'ai') {
      var copyBtn = doc.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'msg-action-btn';
      copyBtn.setAttribute('data-raw', rawTextContent);
      copyBtn.textContent = 'Copy';
      copyBtn.addEventListener('click', function () { copyMessage(copyBtn); });
      actions.appendChild(copyBtn);

      var regenBtn = doc.createElement('button');
      regenBtn.type = 'button';
      regenBtn.className = 'msg-action-btn';
      regenBtn.textContent = 'Regenerate';
      regenBtn.addEventListener('click', function () { regenerateMessage(regenBtn); });
      actions.appendChild(regenBtn);
    } else {
      var editBtn = doc.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'msg-action-btn';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', function () { editMessage(editBtn); });
      actions.appendChild(editBtn);
    }
    var delBtn = doc.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'msg-action-btn';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', function () { deleteSingleMessage(delBtn); });
    actions.appendChild(delBtn);
    bubble.appendChild(actions);
  }

  function appendBubble(role, text, isError, noScroll, isRawHtml, rawTextContent) {
    var doc = root.document;
    var messagesEl = doc.getElementById('messages');
    var row = doc.createElement('div');
    row.className = 'msg-row ' + role + (isError ? ' is-error' : '');
    var bubble = doc.createElement('div');
    bubble.className = 'bubble' + (isError ? ' error' : '');
    if (role === 'ai' && !isError) bubble.innerHTML = sanitizer.sanitizeHTML(markdown.formatMarkdown(text, false));
    else if (isRawHtml) bubble.innerHTML = sanitizer.sanitizeHTML(text);
    else bubble.textContent = text;
    if (!isError && rawTextContent !== undefined) {
      appendBubbleActions(bubble, role, rawTextContent);
    }
    row.appendChild(bubble);
    messagesEl.appendChild(row);
    if (!noScroll) scrollToBottom();
    return bubble;
  }

  function showTyping() {
    var doc = root.document;
    var messagesEl = doc.getElementById('messages');
    var row = doc.createElement('div');
    row.className = 'msg-row ai';
    var bubble = doc.createElement('div');
    bubble.className = 'bubble typing-bubble';
    bubble.innerHTML = '<div class="typing-dots"><div class="dot"></div><div class="dot"></div><div class="dot"></div></div>';
    row.appendChild(bubble);
    messagesEl.appendChild(row);
    scrollToBottom();
    return row;
  }

  function removeTyping(row) {
    if (row && row.parentNode) row.parentNode.removeChild(row);
  }

  function scrollToBottom(force) {
    if (force) userScrolledUp = false;
    setTimeout(function () {
      var doc = root.document;
      var wrap = doc.querySelector('.messages-wrap');
      if (wrap) {
        wrap.scrollTop = wrap.scrollHeight;
        if (force) doc.getElementById('scroll-bottom-btn').style.display = 'none';
      }
    }, 50);
  }

  function showClearConfirm() {
    root.document.getElementById('confirm-overlay').className = 'confirm-overlay show';
  }

  function hideClearConfirm() {
    root.document.getElementById('confirm-overlay').className = 'confirm-overlay';
  }

  function clearChat() {
    if (isLoading) stopGeneration();
    var doc = root.document;
    conversationHistory = [];
    sessionTokens = 0;
    userScrolledUp = false;
    updateTokenDisplay();
    var messagesEl = doc.getElementById('messages');
    while (messagesEl.firstChild) messagesEl.removeChild(messagesEl.firstChild);
    messagesEl.appendChild(buildEmptyStateElement());

    if (currentChatId) {
      for (var i = 0; i < chats.length; i++) {
        if (chats[i].id === currentChatId) {
          chats[i].messages = [];
          chats[i].updatedAt = new Date().getTime();
          break;
        }
      }
      storage.saveChats(chats, currentChatId);
      renderHistoryList();
      storage.remove(KEYS.draftPrefix + currentChatId);
    }
    hideClearConfirm();
  }

  function deleteSingleMessage(btn) {
    if (root.confirm('Delete this message?')) {
      var row = findParentRow(btn);
      if (!row) return;
      var wrap = root.document.getElementById('messages');
      var nodes = wrap.querySelectorAll('.msg-row:not(.is-error)');
      var idx = -1;
      for (var i = 0; i < nodes.length; i++) {
        if (nodes[i] === row) { idx = i; break; }
      }
      if (idx === -1) return;

      conversationHistory.splice(idx, 1);
      if (row.parentNode) row.parentNode.removeChild(row);
      saveCurrentChat();

      if (conversationHistory.length === 0) {
        wrap.appendChild(buildEmptyStateElement());
      }
    }
  }

  // ─── CENTRALIZED EVENT BINDING & DELEGATION ───
  function bindFocusGroup(inputId, groupId) {
    var el = root.document.getElementById(inputId);
    if (!el) return;
    el.addEventListener('focus', function () { focusField(groupId); });
    el.addEventListener('blur', function () { blurField(groupId); });
  }

  function bindLogoFallback(imgId) {
    var img = root.document.getElementById(imgId);
    if (!img) return;
    img.addEventListener('error', function () { img.style.display = 'none'; });
  }

  function bindUIEvents() {
    if (uiEventsBound) return;
    uiEventsBound = true;
    var doc = root.document;

    bindLogoFallback('unlock-logo');
    bindLogoFallback('setup-logo');
    bindLogoFallback('nav-logo');

    bindFocusGroup('unlock-pin-input', 'group-unlock-pin');
    bindFocusGroup('api-key-input', 'group-api-key');
    bindFocusGroup('setup-pin-input', 'group-setup-pin');
    bindFocusGroup('setup-pin-confirm', 'group-setup-pin');
    bindFocusGroup('model-filter', 'group-model');
    bindFocusGroup('model-select', 'group-model');
    bindFocusGroup('custom-model-input', 'group-custom-model');
    bindFocusGroup('system-prompt-input', 'group-system-prompt');
    bindFocusGroup('theme-select', 'group-theme');
    bindFocusGroup('text-size-select', 'group-text-size');

    doc.getElementById('unlock-submit-btn').addEventListener('click', attemptUnlock);
    doc.getElementById('unlock-reset-btn').addEventListener('click', resetEncryptedVault);
    doc.getElementById('unlock-pin-input').addEventListener('keydown', function (e) {
      if (e.keyCode === 13) { e.preventDefault(); attemptUnlock(); }
    });

    doc.getElementById('forget-key-btn').addEventListener('click', function () { forgetSavedKey(false); });
    doc.getElementById('remember-key-checkbox').addEventListener('change', updateKeySecurityUI);
    doc.getElementById('use-pin-checkbox').addEventListener('change', updateKeySecurityUI);
    doc.getElementById('refresh-models-btn').addEventListener('click', refreshModels);
    doc.getElementById('model-filter').addEventListener('input', filterModels);
    doc.getElementById('model-select').addEventListener('change', handleModelChange);
    doc.getElementById('persona-select').addEventListener('change', handlePersonaChange);
    doc.getElementById('save-persona-btn').addEventListener('click', saveCustomPersona);
    doc.getElementById('theme-select').addEventListener('change', function () { toggleTheme(this.value); });
    doc.getElementById('text-size-select').addEventListener('change', function () { setTextSize(this.value); });
    doc.getElementById('temp-input').addEventListener('input', function () {
      doc.getElementById('temp-val').textContent = this.value;
    });
    doc.getElementById('start-btn').addEventListener('click', startChat);

    doc.getElementById('open-history-btn').addEventListener('click', openHistoryDrawer);
    doc.getElementById('lock-app-btn').addEventListener('click', lockApp);
    doc.getElementById('clear-chat-btn').addEventListener('click', showClearConfirm);
    doc.getElementById('new-chat-btn').addEventListener('click', startNewChat);
    doc.getElementById('scroll-bottom-btn').addEventListener('click', function () { scrollToBottom(true); });

    var messagesWrap = doc.getElementById('messages');
    messagesWrap.addEventListener('scroll', handleScroll);
    messagesWrap.addEventListener('click', function (e) {
      var target = e.target;
      var copyBtn = findParentByClass(target, 'code-copy-btn');
      if (copyBtn) {
        copyCodeBlock(copyBtn);
        return;
      }
      var thinkBtn = findParentByClass(target, 'think-toggle');
      if (thinkBtn) {
        var block = findParentByClass(thinkBtn, 'think-block');
        var bubble = findParentByClass(thinkBtn, 'bubble');
        if (block) {
          var isCollapsed = (' ' + block.className + ' ').indexOf(' collapsed ') > -1;
          if (isCollapsed) {
            block.className = block.className.replace(/\s*collapsed\b/g, '');
            if (bubble) bubble.setAttribute('data-think-open', 'true');
          } else {
            block.className += ' collapsed';
            if (bubble) bubble.setAttribute('data-think-open', 'false');
          }
          var arrow = thinkBtn.querySelector('.think-arrow');
          if (arrow) arrow.textContent = isCollapsed ? 'Hide' : 'Show';
        }
      }
    });

    doc.getElementById('attach-btn').addEventListener('click', function () {
      doc.getElementById('image-upload').click();
    });
    doc.getElementById('image-upload').addEventListener('change', handleImageUpload);
    doc.getElementById('remove-image-btn').addEventListener('click', removeImage);
    doc.getElementById('stop-btn').addEventListener('click', stopGeneration);
    doc.getElementById('send-btn').addEventListener('click', sendMessage);

    var userInput = doc.getElementById('user-input');
    userInput.addEventListener('input', function () {
      this.style.height = 'auto';
      var newH = Math.min(this.scrollHeight, 120);
      this.style.height = newH + 'px';

      var charCounter = doc.getElementById('char-counter');
      if (charCounter) {
        var len = this.value.length;
        if (len > 500) {
          charCounter.style.display = 'block';
          charCounter.textContent = len + ' chars';
        } else {
          charCounter.style.display = 'none';
        }
      }

      if (currentChatId) {
        storage.set(KEYS.draftPrefix + currentChatId, this.value);
      }
      updateSendButtonState();
    });
    userInput.addEventListener('keydown', function (e) {
      if (e.keyCode === 13 && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });
    userInput.addEventListener('focus', function () {
      if (!userScrolledUp) scrollToBottom();
    });

    doc.getElementById('clear-cancel-btn').addEventListener('click', hideClearConfirm);
    doc.getElementById('clear-confirm-btn').addEventListener('click', clearChat);
    doc.getElementById('clear-all-cancel-btn').addEventListener('click', hideClearAllConfirm);
    doc.getElementById('clear-all-confirm-btn').addEventListener('click', clearAllChats);

    doc.getElementById('sheet-tab-a').addEventListener('click', function () { updateExportSheetContent('json'); });
    doc.getElementById('sheet-tab-b').addEventListener('click', function () { updateExportSheetContent('md'); });
    doc.getElementById('sheet-select-btn').addEventListener('click', selectSheetText);
    doc.getElementById('sheet-copy-btn').addEventListener('click', function () {
      var val = doc.getElementById('sheet-textarea').value;
      if (tryExecCopy(val)) {
        doc.getElementById('sheet-status').textContent = 'Copied to clipboard!';
      } else {
        selectSheetText();
      }
    });
    doc.getElementById('sheet-download-btn').addEventListener('click', downloadSheetContent);
    doc.getElementById('sheet-file-btn').addEventListener('click', function () {
      doc.getElementById('import-upload').click();
    });
    doc.getElementById('sheet-import-btn').addEventListener('click', function () {
      importJsonString(doc.getElementById('sheet-textarea').value);
    });
    doc.getElementById('sheet-close-btn').addEventListener('click', closeSheetModal);

    doc.getElementById('history-overlay').addEventListener('click', closeHistoryDrawer);
    doc.getElementById('close-history-btn').addEventListener('click', closeHistoryDrawer);
    doc.getElementById('history-search').addEventListener('input', filterHistory);
    doc.getElementById('export-history-btn').addEventListener('click', openExportSheet);
    doc.getElementById('import-history-btn').addEventListener('click', openImportSheet);
    doc.getElementById('import-upload').addEventListener('change', importHistory);
    doc.getElementById('clear-all-btn').addEventListener('click', showClearAllConfirm);
    doc.getElementById('open-settings-btn').addEventListener('click', showSettings);
  }

  // ─── APPLICATION BOOTSTRAP ───
  function init() {
    var doc = root.document;
    storage.migrateLegacyStorageKeys();
    detectStandaloneMode();
    allModels = storage.loadCachedModels();
    bindUIEvents();

    try {
      var storedRemember = storage.get(KEYS.rememberKey);
      REMEMBER_KEY = storedRemember !== '0';
      doc.getElementById('remember-key-checkbox').checked = REMEMBER_KEY;

      HAS_PIN_VAULT = storage.hasEncryptedVault();
      doc.getElementById('use-pin-checkbox').checked = HAS_PIN_VAULT;

      var storedModel = storage.get(KEYS.model);
      var storedPrompt = storage.get(KEYS.customPersona);
      var storedTheme = storage.get(KEYS.theme);
      var storedTextSize = storage.get(KEYS.textSize);
      var storedPersona = storage.get(KEYS.personaSelect);
      var storedTemp = storage.get(KEYS.temp);
      var storedTokens = storage.get(KEYS.tokens);
      var storedCtx = storage.get(KEYS.contextLimit);
      var storedPersonas = storage.get(KEYS.customPersonas);

      if (storedPersonas) {
        try {
          var parsedP = JSON.parse(storedPersonas);
          if (Array.isArray(parsedP)) customPersonas = parsedP;
        } catch (e) {}
      }
      renderCustomPersonas();

      selectedModelId = (storedModel && storedModel.indexOf('/') > 0) ? storedModel : storage.DEFAULT_MODEL;
      MODEL = selectedModelId;
      renderModels('');
      var modelSelectEl = doc.getElementById('model-select');
      if (isModelInList(selectedModelId)) {
        modelSelectEl.value = selectedModelId;
        doc.getElementById('group-custom-model').style.display = 'none';
      } else {
        modelSelectEl.value = '__custom__';
        doc.getElementById('custom-model-input').value = selectedModelId;
        doc.getElementById('group-custom-model').style.display = 'block';
      }

      if (storedPersona) {
        doc.getElementById('persona-select').value = storedPersona;
        handlePersonaChange();
      }
      if (storedPrompt) {
        doc.getElementById('system-prompt-input').value = storedPrompt;
      }
      SYSTEM_PROMPT = (storedPersona === 'custom' ? storedPrompt : storedPersona) || 'You are a helpful assistant.';

      if (storedTemp !== null) {
        doc.getElementById('temp-input').value = storedTemp;
        doc.getElementById('temp-val').textContent = storedTemp;
        ADVANCED.temp = parseFloat(storedTemp);
      }
      if (storedTokens !== null) {
        doc.getElementById('tokens-input').value = storedTokens;
        ADVANCED.tokens = parseInt(storedTokens, 10) || 2048;
      }
      if (storedCtx !== null) {
        doc.getElementById('context-limit-select').value = storedCtx;
        ADVANCED.contextLimit = parseInt(storedCtx, 10) || 0;
      }
      if (storedTheme) {
        doc.getElementById('theme-select').value = storedTheme;
        toggleTheme(storedTheme);
      }
      if (storedTextSize) {
        doc.getElementById('text-size-select').value = storedTextSize;
        setTextSize(storedTextSize);
      }
      storage.loadUnencryptedKey();

      chats = storage.loadChats();
      storage.pruneStaleDrafts(chats, currentChatId);
      updateKeySecurityUI();

      if (HAS_PIN_VAULT) {
        showUnlockScreen();
      } else {
        showSetupScreen();
      }
    } catch (e) {
      showSetupScreen();
    }

    var initialEmptyImg = doc.querySelector('#empty-state .empty-icon-img');
    if (initialEmptyImg) {
      initialEmptyImg.addEventListener('error', function () {
        var parent = initialEmptyImg.parentNode;
        if (parent) {
          parent.className = 'empty-icon';
          parent.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>';
        }
      });
    }

    updateSendButtonState();
  }

  root.addEventListener('load', init);

  LegacyChat.app = {
    init: init,
    toggleTheme: toggleTheme,
    setTextSize: setTextSize,
    updateKeySecurityUI: updateKeySecurityUI,
    hideEmptyState: hideEmptyState,
    appendBubble: appendBubble,
    loadChat: loadChat,
    saveCurrentChat: saveCurrentChat,
    togglePinChat: togglePinChat,
    renameChat: renameChat,
    supportsNativeDownload: supportsNativeDownload,
    getChats: function () { return chats; },
    getHistory: function () { return conversationHistory; },
    setHistory: function (arr) { conversationHistory = arr; }
  };
})(window);

