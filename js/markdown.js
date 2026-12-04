(function (root) {
  'use strict';

  var LegacyChat = root.LegacyChat = root.LegacyChat || {};
  var sanitizer = LegacyChat.sanitizer;

  function cleanAIResponse(text) {
    if (!text) return text;
    var trimmed = text.trim();
    if ((trimmed.indexOf('[') === 0 && trimmed.lastIndexOf(']') >= 0) ||
      (trimmed.indexOf('{') === 0 && trimmed.lastIndexOf('}') >= 0)) {
      try {
        var parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          var extractedText = '';
          for (var i = 0; i < parsed.length; i++) {
            if (parsed[i].text) extractedText += (extractedText ? '\n' : '') + parsed[i].text;
            else if (parsed[i].content) extractedText += (extractedText ? '\n' : '') + parsed[i].content;
          }
          return extractedText || text;
        } else if (typeof parsed === 'object') {
          return parsed.text || parsed.content || text;
        }
      } catch (err) {
        var textMatch = trimmed.match(/"text"\s*:\s*"([^"]+)"/);
        if (textMatch && textMatch[1]) return textMatch[1].replace(/\\n/g, '\n');
      }
    }
    return text;
  }

  function highlightCode(rawCode) {
    var escapeHTML = sanitizer.escapeHTML;
    var tokenRe = /(\/\/[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(var|function|return|if|else|for|while|do|switch|case|break|continue|new|this|class|import|export|from|const|let|async|await|try|catch|throw|def|elif|None|True|False)\b|\b(true|false|null|undefined)\b|\b(\d+(?:\.\d+)?)\b/g;
    var lastIdx = 0;
    var out = '';
    var m;
    while ((m = tokenRe.exec(rawCode)) !== null) {
      if (m.index > lastIdx) out += escapeHTML(rawCode.substring(lastIdx, m.index));
      if (m[1]) out += '<span class="hl-cmt">' + escapeHTML(m[1]) + '</span>';
      else if (m[2]) out += '<span class="hl-str">' + escapeHTML(m[2]) + '</span>';
      else if (m[3]) out += '<span class="hl-kw">' + escapeHTML(m[3]) + '</span>';
      else if (m[4]) out += '<span class="hl-bool">' + escapeHTML(m[4]) + '</span>';
      else if (m[5]) out += '<span class="hl-num">' + escapeHTML(m[5]) + '</span>';
      lastIdx = tokenRe.lastIndex;
    }
    if (lastIdx < rawCode.length) out += escapeHTML(rawCode.substring(lastIdx));
    return out;
  }

  function applyInlineFormatting(str) {
    var escapeHTML = sanitizer.escapeHTML;
    var isSafeLinkUrl = sanitizer.isSafeLinkUrl;
    var s = str;
    var inlineCodes = [];
    var codeToken = '___LC_ICODE_' + Math.floor(Math.random() * 1000000) + '_';

    s = s.replace(/`([^`]+)`/g, function (match, inner) {
      inlineCodes.push('<code>' + inner + '</code>');
      return codeToken + (inlineCodes.length - 1) + '___';
    });

    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (match, label, rawHref) {
      var unescapedHref = rawHref.replace(/&amp;/g, '&');
      if (isSafeLinkUrl(unescapedHref)) {
        return '<a href="' + escapeHTML(unescapedHref) + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
      }
      return label;
    });

    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    s = s.replace(/(^|[^\w])_([^_]+)_(?=[^\w]|$)/g, '$1<em>$2</em>');

    for (var i = 0; i < inlineCodes.length; i++) {
      s = s.replace(codeToken + i + '___', inlineCodes[i]);
    }
    return s;
  }

  function parseMarkdownTable(lines) {
    if (lines.length < 2) return '';
    function splitCells(line) {
      var raw = line.trim();
      if (raw.indexOf('|') === 0) raw = raw.substring(1);
      if (raw.lastIndexOf('|') === raw.length - 1) raw = raw.substring(0, raw.length - 1);
      var parts = raw.split('|');
      var cells = [];
      for (var i = 0; i < parts.length; i++) {
        cells.push(parts[i].trim());
      }
      return cells;
    }

    var headerCells = splitCells(lines[0]);
    var html = '<table><thead><tr>';
    for (var h = 0; h < headerCells.length; h++) {
      html += '<th>' + applyInlineFormatting(headerCells[h]) + '</th>';
    }
    html += '</tr></thead><tbody>';

    for (var r = 2; r < lines.length; r++) {
      var rowText = lines[r].trim();
      if (!rowText) continue;
      var rowCells = splitCells(rowText);
      html += '<tr>';
      for (var c = 0; c < headerCells.length; c++) {
        var cellVal = c < rowCells.length ? rowCells[c] : '';
        html += '<td>' + applyInlineFormatting(cellVal) + '</td>';
      }
      html += '</tr>';
    }
    html += '</tbody></table>';
    return html;
  }

  function formatMarkdown(text, thinkOpen) {
    var escapeHTML = sanitizer.escapeHTML;
    var raw = String(text || '').replace(/\r\n/g, '\n');
    var stamp = new Date().getTime() + '_' + Math.floor(Math.random() * 10000);
    var thinkBlocks = [];
    var codeBlocks = [];
    var thinkToken = '___LC_THINK_' + stamp + '_';
    var codeToken = '___LC_CODE_' + stamp + '_';

    raw = raw.replace(/<think>([\s\S]*?)(<\/think>|$)/gi, function (match, inner, closingTag) {
      var trimmedThought = inner.trim();
      var isStreamingThink = !closingTag;
      var isExpanded = thinkOpen === true || isStreamingThink;
      var label = isStreamingThink ? 'Thinking...' : 'Thought Process';
      var arrow = isExpanded ? 'Hide' : 'Show';
      var cls = 'think-block' + (isExpanded ? '' : ' collapsed');
      thinkBlocks.push(
        '<div class="' + cls + '">' +
        '<button type="button" class="think-toggle" data-think-toggle="1"><span>' + label + '</span><span class="think-arrow">' + arrow + '</span></button>' +
        '<div class="think-content">' + escapeHTML(trimmedThought).replace(/\n/g, '<br>') + '</div>' +
        '</div>'
      );
      return '\n\n' + thinkToken + (thinkBlocks.length - 1) + '___\n\n';
    });

    raw = raw.replace(/```([^\n`]*)(?:\n([\s\S]*?))?(?:```|$)/g, function (match, langPart, bodyPart) {
      var langCandidate = (langPart || '').trim();
      var codeBody = typeof bodyPart === 'string' ? bodyPart : '';
      var displayLang = 'CODE';
      if (langCandidate && /^[a-zA-Z0-9+#._-]{1,20}$/.test(langCandidate) && typeof bodyPart === 'string') {
        displayLang = escapeHTML(langCandidate.toUpperCase());
      } else if (langCandidate && !codeBody) {
        codeBody = langCandidate;
      }
      codeBody = codeBody.replace(/^\n+|\n+$/g, '');
      var highlighted = highlightCode(codeBody);
      codeBlocks.push(
        '<div class="code-block-container">' +
        '<div class="code-header"><span>' + displayLang + '</span><button type="button" class="code-copy-btn">Copy</button></div>' +
        '<pre class="code-block"><code>' + highlighted + '</code></pre>' +
        '</div>'
      );
      return '\n\n' + codeToken + (codeBlocks.length - 1) + '___\n\n';
    });

    var escaped = escapeHTML(raw);
    var paragraphs = escaped.split(/\n\n+/);
    var htmlBlocks = [];
    var thinkRegex = new RegExp('^' + thinkToken + '(\\d+)___$');
    var codeRegex = new RegExp('^' + codeToken + '(\\d+)___$');

    for (var p = 0; p < paragraphs.length; p++) {
      var block = paragraphs[p].trim();
      if (!block) continue;

      var thinkMatch = block.match(thinkRegex);
      if (thinkMatch) {
        var tIdx = parseInt(thinkMatch[1], 10);
        if (tIdx >= 0 && tIdx < thinkBlocks.length) {
          htmlBlocks.push(thinkBlocks[tIdx]);
          continue;
        }
      }

      var codeMatch = block.match(codeRegex);
      if (codeMatch) {
        var cIdx = parseInt(codeMatch[1], 10);
        if (cIdx >= 0 && cIdx < codeBlocks.length) {
          htmlBlocks.push(codeBlocks[cIdx]);
          continue;
        }
      }

      if (/^(\-{3,}|\*{3,}|_{3,})$/.test(block)) {
        htmlBlocks.push('<hr>');
        continue;
      }

      var blockLines = block.split('\n');

      if (blockLines.length >= 2 && blockLines[0].indexOf('|') !== -1 && /^\|?\s*:?-+:?\s*(\|:?-+:?\s*)+\|?$/.test(blockLines[1].trim())) {
        htmlBlocks.push(parseMarkdownTable(blockLines));
        continue;
      }

      var isQuoteBlock = true;
      for (var q = 0; q < blockLines.length; q++) {
        if (blockLines[q].trim().indexOf('&gt;') !== 0) {
          isQuoteBlock = false;
          break;
        }
      }
      if (isQuoteBlock) {
        var quoteLines = [];
        for (var ql = 0; ql < blockLines.length; ql++) {
          quoteLines.push(applyInlineFormatting(blockLines[ql].trim().replace(/^&gt;\s?/, '')));
        }
        htmlBlocks.push('<blockquote>' + quoteLines.join('<br>') + '</blockquote>');
        continue;
      }

      var headingMatch = blockLines.length === 1 ? block.match(/^(#{1,6})\s+([\s\S]+)$/) : null;
      if (headingMatch) {
        var level = headingMatch[1].length;
        htmlBlocks.push('<h' + level + '>' + applyInlineFormatting(headingMatch[2]) + '</h' + level + '>');
        continue;
      }

      var isList = false;
      var listType = '';
      var resultHTML = '';
      var currentPara = '';

      for (var l = 0; l < blockLines.length; l++) {
        var line = blockLines[l].trim();
        if (!line) continue;

        var isBullet = (line.indexOf('* ') === 0 || line.indexOf('- ') === 0 || line.indexOf('+ ') === 0);
        var numMatch = line.match(/^(\d+)\.\s+(.*)/);
        var lineHeading = line.match(/^(#{1,6})\s+([\s\S]+)$/);

        if (lineHeading) {
          if (currentPara) { resultHTML += '<p>' + applyInlineFormatting(currentPara) + '</p>'; currentPara = ''; }
          if (isList) { resultHTML += '</' + listType + '>'; isList = false; }
          var hl = lineHeading[1].length;
          resultHTML += '<h' + hl + '>' + applyInlineFormatting(lineHeading[2]) + '</h' + hl + '>';
        } else if (isBullet || numMatch) {
          if (currentPara) {
            resultHTML += '<p>' + applyInlineFormatting(currentPara) + '</p>';
            currentPara = '';
          }
          var itemText = isBullet ? line.substring(2) : numMatch[2];
          itemText = applyInlineFormatting(itemText);

          if (!isList) {
            isList = true;
            listType = isBullet ? 'ul' : 'ol';
            resultHTML += '<' + listType + '>';
          } else if (isBullet && listType !== 'ul') {
            resultHTML += '</ol><ul>';
            listType = 'ul';
          } else if (numMatch && listType !== 'ol') {
            resultHTML += '</ul><ol>';
            listType = 'ol';
          }
          resultHTML += '<li>' + itemText + '</li>';
        } else {
          if (isList) {
            resultHTML += '</' + listType + '>';
            isList = false;
          }
          currentPara += (currentPara ? '<br>' : '') + line;
        }
      }
      if (isList) {
        resultHTML += '</' + listType + '>';
      }
      if (currentPara) {
        resultHTML += '<p>' + applyInlineFormatting(currentPara) + '</p>';
      }

      htmlBlocks.push(resultHTML);
    }
    return htmlBlocks.join('');
  }

  LegacyChat.markdown = {
    cleanAIResponse: cleanAIResponse,
    highlightCode: highlightCode,
    applyInlineFormatting: applyInlineFormatting,
    parseMarkdownTable: parseMarkdownTable,
    formatMarkdown: formatMarkdown
  };
})(window);

