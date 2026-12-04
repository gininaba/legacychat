(function (root) {
  'use strict';

  var LegacyChat = root.LegacyChat = root.LegacyChat || {};
  var sanitizer = LegacyChat.sanitizer;
  var storage = LegacyChat.storage;

  var activeXHR = null;

  function abortStream() {
    if (activeXHR) {
      try { activeXHR.abort(); } catch (e) {}
      activeXHR = null;
    }
  }

  function streamCompletion(options, onChunk, onTokens, onDone) {
    var xhr = new root.XMLHttpRequest();
    var finished = false;
    var streamError = null;
    var inReasoning = false;

    function finishOnce(err) {
      if (finished) return;
      finished = true;
      if (activeXHR === xhr) activeXHR = null;
      if (onDone) onDone(err);
    }

    xhr.open('POST', 'https://openrouter.ai/api/v1/chat/completions', true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    storage.applyAuthHeader(xhr);
    xhr.setRequestHeader('HTTP-Referer', sanitizer.getSafeReferer());
    xhr.setRequestHeader('X-Title', 'LegacyChat iPad');

    xhr.timeout = 60000;
    xhr.ontimeout = function () {
      finishOnce('Request timed out. Please check your connection and try again.');
    };

    var messages = [{ role: 'system', content: options.systemPrompt }];
    var historySlice = options.history || [];
    if (options.contextLimit > 0 && historySlice.length > options.contextLimit) {
      historySlice = historySlice.slice(historySlice.length - options.contextLimit);
    }
    for (var i = 0; i < historySlice.length; i++) {
      messages.push(historySlice[i]);
    }

    var body = JSON.stringify({
      model: options.model,
      messages: messages,
      max_tokens: options.maxTokens || 2048,
      temperature: typeof options.temperature === 'number' ? options.temperature : 0.7,
      stream: true
    });

    var seenLength = 0;
    var buffer = '';

    function processSseBlock(blockStr) {
      if (!blockStr) return;
      var chunkLines = blockStr.split('\n');
      for (var j = 0; j < chunkLines.length; j++) {
        var line = chunkLines[j].trim();
        if (line.indexOf('data:') === 0) {
          var jsonStr = line.substring(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          try {
            var data = JSON.parse(jsonStr);
            if (data.error && data.error.message) {
              streamError = data.error.message;
              continue;
            }
            if (data.usage && data.usage.total_tokens && onTokens) {
              onTokens(data.usage.total_tokens);
            }
            var delta = data.choices && data.choices[0] ? data.choices[0].delta : null;
            if (delta) {
              var rText = delta.reasoning || delta.reasoning_content;
              if (typeof rText === 'string' && rText.length > 0) {
                if (!inReasoning) {
                  inReasoning = true;
                  if (onChunk) onChunk('<think>');
                }
                if (onChunk) onChunk(rText);
              }
              if (typeof delta.content === 'string' && delta.content.length > 0) {
                if (inReasoning) {
                  inReasoning = false;
                  if (onChunk) onChunk('</think>\n\n');
                }
                if (onChunk) onChunk(delta.content);
              }
            }
          } catch (e) {}
        }
      }
    }

    xhr.onreadystatechange = function () {
      if (xhr.readyState === 3 || xhr.readyState === 4) {
        if (xhr.status === 200) {
          var newData = xhr.responseText.substring(seenLength);
          seenLength = xhr.responseText.length;
          buffer += newData;

          var parts = buffer.split(/\r?\n\r?\n/);
          buffer = parts.pop() || '';
          for (var k = 0; k < parts.length; k++) {
            processSseBlock(parts[k]);
          }
        }
      }

      if (xhr.readyState === 4) {
        if (xhr.status === 200) {
          if (buffer.trim()) {
            processSseBlock(buffer);
            buffer = '';
          }
          if (inReasoning) {
            inReasoning = false;
            if (onChunk) onChunk('</think>');
          }
          finishOnce(streamError || null);
        } else if (xhr.status === 0) {
          finishOnce('abort');
        } else {
          var errMsg = 'Error ' + xhr.status;
          if (xhr.status === 429) {
            errMsg = 'Rate limit exceeded. Please wait a moment and try again.';
          } else if (xhr.status === 401) {
            errMsg = 'Unauthorized. Please check your API key.';
          } else {
            try {
              var errData = JSON.parse(xhr.responseText);
              if (errData.error && errData.error.message) {
                errMsg = errData.error.message;
              }
            } catch (e) {}
          }
          finishOnce(errMsg);
        }
      }
    };

    xhr.onerror = function () {
      finishOnce('Network error. Check your connection.');
    };

    activeXHR = xhr;
    xhr.send(body);
  }

  function generateTitle(model, userText, callback) {
    var titleXHR = new root.XMLHttpRequest();
    titleXHR.open('POST', 'https://openrouter.ai/api/v1/chat/completions', true);
    titleXHR.setRequestHeader('Content-Type', 'application/json');
    storage.applyAuthHeader(titleXHR);
    titleXHR.setRequestHeader('HTTP-Referer', sanitizer.getSafeReferer());
    titleXHR.setRequestHeader('X-Title', 'LegacyChat iPad');

    var msgs = [
      { role: 'system', content: 'Generate a short 3-word title for this chat based on the user prompt. Reply ONLY with the title, no quotes, no punctuation.' },
      { role: 'user', content: String(userText || 'Image attached').substring(0, 400) }
    ];

    titleXHR.onreadystatechange = function () {
      if (titleXHR.readyState === 4 && titleXHR.status === 200) {
        try {
          var d = JSON.parse(titleXHR.responseText);
          var title = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content
            ? d.choices[0].message.content.trim().substring(0, 80) : '';
          if (title && callback) callback(title);
        } catch (e) {}
      }
    };
    titleXHR.send(JSON.stringify({ model: model, messages: msgs, max_tokens: 12 }));
  }

  function fetchModelCatalog(callback) {
    var xhr = new root.XMLHttpRequest();
    xhr.open('GET', 'https://openrouter.ai/api/v1/models', true);
    xhr.timeout = 20000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState === 4) {
        if (xhr.status === 200) {
          try {
            var data = JSON.parse(xhr.responseText);
            var list = data && Array.isArray(data.data) ? data.data : [];
            var seen = {};
            var defaults = storage.DEFAULT_MODELS;
            for (var d = 0; d < defaults.length; d++) {
              seen[defaults[d].id] = true;
            }
            var fetched = [];
            for (var i = 0; i < list.length; i++) {
              var mItem = list[i];
              if (mItem && typeof mItem.id === 'string' && !seen[mItem.id]) {
                seen[mItem.id] = true;
                fetched.push({ id: mItem.id, name: mItem.name || mItem.id });
              }
            }
            fetched.sort(function (a, b) {
              return (a.name || a.id || '').localeCompare(b.name || b.id || '');
            });
            storage.saveCachedModels(fetched);
            if (callback) callback(null, defaults.concat(fetched));
          } catch (e) {
            if (callback) callback('Failed to parse models.', null);
          }
        } else {
          if (callback) callback('Failed to load models.', null);
        }
      }
    };
    xhr.onerror = function () {
      if (callback) callback('Failed to load models.', null);
    };
    xhr.send();
  }

  LegacyChat.api = {
    streamCompletion: streamCompletion,
    abortStream: abortStream,
    generateTitle: generateTitle,
    fetchModelCatalog: fetchModelCatalog
  };
})(window);

