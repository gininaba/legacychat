(function (root) {
  'use strict';

  var LegacyChat = root.LegacyChat = root.LegacyChat || {};
  var cryptoMod = LegacyChat.crypto;
  var sanitizer = LegacyChat.sanitizer;

  var DEFAULT_MODEL = 'google/gemma-4-31b-it:free';
  var STORAGE_KEYS = {
    apiKey: 'legacychat_api_key',
    encryptedKey: 'legacychat_encrypted_key',
    rememberKey: 'legacychat_remember_key',
    sessionKey: 'legacychat_session_key',
    model: 'legacychat_model',
    modelsCache: 'legacychat_models_cache',
    personaSelect: 'legacychat_persona_select',
    customPersona: 'legacychat_custom_persona',
    customPersonas: 'legacychat_custom_personas',
    temp: 'legacychat_temp',
    tokens: 'legacychat_tokens',
    contextLimit: 'legacychat_context_limit',
    theme: 'legacychat_theme',
    textSize: 'legacychat_text_size',
    chats: 'legacychat_chats',
    draftPrefix: 'legacychat_draft_'
  };

  var DEFAULT_MODELS = [
    { id: 'google/gemma-4-31b-it:free', name: 'Google Gemma 4 31B (Free)' },
    { id: 'google/gemma-4-26b-a4b-it:free', name: 'Google Gemma 4 26B A4B (Free)' },
    { id: 'qwen/qwen3.8-27b:free', name: 'Qwen 3.8 27B Vision (Free)' },
    { id: 'cohere/north-mini-code:free', name: 'Cohere North Mini Code (Free)' },
    { id: 'liquid/lfm-2.5-2.6b:free', name: 'LiquidAI LFM 2.5 (Free)' },
    { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', name: 'NVIDIA Nemotron 3 Ultra (Free)' },
    { id: 'anthropic/claude-sonnet-4.5', name: 'Claude Sonnet 4.5' },
    { id: 'anthropic/claude-haiku-4.5', name: 'Claude Haiku 4.5 (Fast)' },
    { id: 'openai/gpt-4o-mini', name: 'GPT-4o Mini' },
    { id: 'openai/gpt-4o', name: 'GPT-4o' },
    { id: 'google/gemini-3.5-flash', name: 'Gemini 3.5 Flash' },
    { id: 'google/gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite' },
    { id: 'deepseek/deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash' },
    { id: 'meta-llama/llama-3.3-70b-instruct', name: 'Llama 3.3 70B' }
  ];

  // Private closure for active API key — never exposed on window.API_KEY
  var activeApiKey = '';
  var saveChatsDebounceTimer = null;

  function safeLocalGet(key) {
    try { return root.localStorage.getItem(key); } catch (e) { return null; }
  }

  function safeLocalSet(key, value) {
    try {
      root.localStorage.setItem(key, value);
      return true;
    } catch (e) {
      if (e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.number === 0x80530014)) {
        if (typeof root.alert === 'function') {
          root.alert("Storage Limit Exceeded: LegacyChat cannot save history or settings because the browser's storage is full.\n\nPlease export your history, clear old conversations, or delete large images/chats to free up space.");
        }
      }
      return false;
    }
  }

  function safeLocalRemove(key) {
    try { root.localStorage.removeItem(key); } catch (e) {}
  }

  function safeSessionGet(key) {
    try { return root.sessionStorage.getItem(key); } catch (e) { return null; }
  }

  function safeSessionSet(key, value) {
    try { root.sessionStorage.setItem(key, value); return true; } catch (e) { return false; }
  }

  function safeSessionRemove(key) {
    try { root.sessionStorage.removeItem(key); } catch (e) {}
  }

  function migrateLegacyStorageKeys() {
    var pairs = [
      ['api_key', STORAGE_KEYS.apiKey],
      ['model', STORAGE_KEYS.model],
      ['system_prompt', STORAGE_KEYS.customPersona],
      ['persona_select', STORAGE_KEYS.personaSelect],
      ['temp', STORAGE_KEYS.temp],
      ['tokens', STORAGE_KEYS.tokens],
      ['theme', STORAGE_KEYS.theme],
      ['custom_personas', STORAGE_KEYS.customPersonas],
      ['chats', STORAGE_KEYS.chats]
    ];
    try {
      for (var i = 0; i < pairs.length; i++) {
        var oldKey = pairs[i][0];
        var newKey = pairs[i][1];
        var oldVal = root.localStorage.getItem(oldKey);
        if (oldVal !== null) {
          if (root.localStorage.getItem(newKey) === null) {
            root.localStorage.setItem(newKey, oldVal);
          }
          root.localStorage.removeItem(oldKey);
        }
      }
      var oldDrafts = [];
      for (var k = 0; k < root.localStorage.length; k++) {
        var key = root.localStorage.key(k);
        if (key && key.indexOf('draft_') === 0) {
          oldDrafts.push(key);
        }
      }
      for (var d = 0; d < oldDrafts.length; d++) {
        var dk = oldDrafts[d];
        var dVal = root.localStorage.getItem(dk);
        var migratedKey = STORAGE_KEYS.draftPrefix + dk.substring(6);
        if (dVal !== null && root.localStorage.getItem(migratedKey) === null) {
          root.localStorage.setItem(migratedKey, dVal);
        }
        root.localStorage.removeItem(dk);
      }
    } catch (e) {}
  }

  // ─── PRIVATE CREDENTIAL VAULT CONTROLS ───
  function hasActiveKey() {
    return activeApiKey.length > 0;
  }

  function setActiveKey(key) {
    activeApiKey = typeof key === 'string' ? key.trim() : '';
  }

  function clearActiveKey() {
    activeApiKey = '';
    safeSessionRemove(STORAGE_KEYS.sessionKey);
  }

  function applyAuthHeader(xhr) {
    if (!xhr || !activeApiKey) return false;
    xhr.setRequestHeader('Authorization', 'Bearer ' + activeApiKey);
    return true;
  }

  function hasEncryptedVault() {
    return !!safeLocalGet(STORAGE_KEYS.encryptedKey);
  }

  function hasAnyStoredKey() {
    return !!(activeApiKey || safeLocalGet(STORAGE_KEYS.apiKey) || hasEncryptedVault() || safeSessionGet(STORAGE_KEYS.sessionKey));
  }

  function loadUnencryptedKey() {
    if (hasEncryptedVault()) return false;
    var k = safeLocalGet(STORAGE_KEYS.apiKey) || safeSessionGet(STORAGE_KEYS.sessionKey) || '';
    if (k) {
      activeApiKey = k;
      return true;
    }
    return false;
  }

  function saveKeyWithPolicy(plainKey, remember, usePin, passcode) {
    var keyToUse = (typeof plainKey === 'string' && plainKey.trim()) ? plainKey.trim() : activeApiKey;
    if (!keyToUse) return { ok: false, error: 'Please enter your OpenRouter API key.' };

    safeLocalSet(STORAGE_KEYS.rememberKey, remember ? '1' : '0');

    if (!remember) {
      safeLocalRemove(STORAGE_KEYS.apiKey);
      safeLocalRemove(STORAGE_KEYS.encryptedKey);
      safeSessionSet(STORAGE_KEYS.sessionKey, keyToUse);
      activeApiKey = keyToUse;
      return { ok: true, hasPinVault: false };
    }

    if (usePin) {
      if (passcode || !hasEncryptedVault() || (plainKey && plainKey.trim())) {
        if (!passcode || passcode.length < 4) {
          return { ok: false, error: 'Please enter a passcode with at least 4 characters.' };
        }
        try {
          var vaultPayload = cryptoMod.encryptApiKey(keyToUse, passcode);
          safeLocalSet(STORAGE_KEYS.encryptedKey, JSON.stringify(vaultPayload));
          safeLocalRemove(STORAGE_KEYS.apiKey);
          safeSessionRemove(STORAGE_KEYS.sessionKey);
        } catch (err) {
          return { ok: false, error: 'Unable to encrypt API key on this browser.' };
        }
      }
      activeApiKey = keyToUse;
      return { ok: true, hasPinVault: true };
    }

    safeLocalRemove(STORAGE_KEYS.encryptedKey);
    safeSessionRemove(STORAGE_KEYS.sessionKey);
    safeLocalSet(STORAGE_KEYS.apiKey, keyToUse);
    activeApiKey = keyToUse;
    return { ok: true, hasPinVault: false };
  }

  function unlockVault(passcode) {
    var rawVault = safeLocalGet(STORAGE_KEYS.encryptedKey);
    if (!rawVault) return false;
    try {
      var decrypted = cryptoMod.decryptApiKey(JSON.parse(rawVault), passcode);
      if (!decrypted) return false;
      activeApiKey = decrypted;
      return true;
    } catch (e) {
      return false;
    }
  }

  function forgetAllKeys() {
    activeApiKey = '';
    safeLocalRemove(STORAGE_KEYS.apiKey);
    safeLocalRemove(STORAGE_KEYS.encryptedKey);
    safeLocalRemove('api_key');
    safeSessionRemove(STORAGE_KEYS.sessionKey);
  }

  // ─── MODEL CATALOG & CHAT PERSISTENCE ───
  function loadCachedModels() {
    var raw = safeLocalGet(STORAGE_KEYS.modelsCache);
    var merged = DEFAULT_MODELS.slice();
    if (!raw) return merged;
    try {
      var parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        var seen = {};
        for (var i = 0; i < merged.length; i++) seen[merged[i].id] = true;
        for (var j = 0; j < parsed.length; j++) {
          var item = parsed[j];
          if (item && typeof item.id === 'string' && !seen[item.id]) {
            seen[item.id] = true;
            merged.push({ id: item.id, name: typeof item.name === 'string' ? item.name : item.id });
          }
        }
      }
    } catch (e) {}
    return merged;
  }

  function saveCachedModels(fetchedModels) {
    if (!Array.isArray(fetchedModels)) return;
    safeLocalSet(STORAGE_KEYS.modelsCache, JSON.stringify(fetchedModels.slice(0, 400)));
  }

  function sortChats(chats) {
    chats.sort(function (a, b) {
      var aPin = a.pinned ? 1 : 0;
      var bPin = b.pinned ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    return chats;
  }

  function loadChats() {
    try {
      var stored = safeLocalGet(STORAGE_KEYS.chats);
      if (stored) {
        var clean = sanitizer.sanitizeImportedHistory(JSON.parse(stored));
        return clean ? sortChats(clean) : [];
      }
    } catch (e) {}
    return [];
  }

  function saveChats(chats, currentChatId) {
    try {
      var cleanChats = JSON.parse(JSON.stringify(chats));
      for (var i = 0; i < cleanChats.length; i++) {
        if (cleanChats[i].id !== currentChatId) {
          var msgs = cleanChats[i].messages;
          for (var j = 0; j < msgs.length; j++) {
            var msg = msgs[j];
            if (Array.isArray(msg.content)) {
              for (var k = 0; k < msg.content.length; k++) {
                if (msg.content[k].type === 'image_url' && msg.content[k].image_url) {
                  msg.content[k].image_url.url = sanitizer.CLEARED_IMAGE_SVG;
                }
              }
            }
          }
        }
      }
      safeLocalSet(STORAGE_KEYS.chats, JSON.stringify(cleanChats));
    } catch (e) {}
  }

  function debouncedSaveChats(chats, currentChatId) {
    if (saveChatsDebounceTimer) clearTimeout(saveChatsDebounceTimer);
    saveChatsDebounceTimer = setTimeout(function () {
      saveChats(chats, currentChatId);
    }, 500);
  }

  function pruneStaleDrafts(chats, currentChatId) {
    try {
      var activeIds = {};
      for (var i = 0; i < chats.length; i++) {
        activeIds[chats[i].id] = true;
      }
      var keysToRemove = [];
      var prefix = STORAGE_KEYS.draftPrefix;
      for (var k = 0; k < root.localStorage.length; k++) {
        var key = root.localStorage.key(k);
        if (key && key.indexOf(prefix) === 0) {
          var chatId = key.substring(prefix.length);
          if (!activeIds[chatId] && chatId !== currentChatId) {
            keysToRemove.push(key);
          }
        }
      }
      for (var r = 0; r < keysToRemove.length; r++) {
        root.localStorage.removeItem(keysToRemove[r]);
      }
    } catch (e) {}
  }

  LegacyChat.storage = {
    DEFAULT_MODEL: DEFAULT_MODEL,
    DEFAULT_MODELS: DEFAULT_MODELS,
    KEYS: STORAGE_KEYS,
    get: safeLocalGet,
    set: safeLocalSet,
    remove: safeLocalRemove,
    sessionGet: safeSessionGet,
    sessionSet: safeSessionSet,
    sessionRemove: safeSessionRemove,
    migrateLegacyStorageKeys: migrateLegacyStorageKeys,
    hasActiveKey: hasActiveKey,
    setActiveKey: setActiveKey,
    clearActiveKey: clearActiveKey,
    applyAuthHeader: applyAuthHeader,
    hasEncryptedVault: hasEncryptedVault,
    hasAnyStoredKey: hasAnyStoredKey,
    loadUnencryptedKey: loadUnencryptedKey,
    saveKeyWithPolicy: saveKeyWithPolicy,
    unlockVault: unlockVault,
    forgetAllKeys: forgetAllKeys,
    loadCachedModels: loadCachedModels,
    saveCachedModels: saveCachedModels,
    sortChats: sortChats,
    loadChats: loadChats,
    saveChats: saveChats,
    debouncedSaveChats: debouncedSaveChats,
    pruneStaleDrafts: pruneStaleDrafts
  };
})(window);

