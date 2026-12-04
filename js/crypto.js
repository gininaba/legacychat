(function (root) {
  'use strict';

  var LegacyChat = root.LegacyChat = root.LegacyChat || {};

  // ─── PURE ES5 CRYPTO VAULT (SHA-256 + HMAC-SHA256 + PBKDF2 + CTR-HMAC) ───
  function utf8ToBytes(str) {
    var bytes = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) {
        bytes.push(c);
      } else if (c < 0x800) {
        bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        var c2 = str.charCodeAt(++i);
        var cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
        bytes.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f)
        );
      } else {
        bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return bytes;
  }

  function bytesToUtf8(bytes) {
    var out = '';
    var i = 0;
    while (i < bytes.length) {
      var b1 = bytes[i++];
      if (b1 < 0x80) {
        out += String.fromCharCode(b1);
      } else if ((b1 & 0xe0) === 0xc0 && i < bytes.length) {
        var b2 = bytes[i++];
        out += String.fromCharCode(((b1 & 0x1f) << 6) | (b2 & 0x3f));
      } else if ((b1 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
        var b2e = bytes[i++];
        var b3e = bytes[i++];
        out += String.fromCharCode(((b1 & 0x0f) << 12) | ((b2e & 0x3f) << 6) | (b3e & 0x3f));
      } else if ((b1 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
        var b2f = bytes[i++];
        var b3f = bytes[i++];
        var b4f = bytes[i++];
        var cp = (((b1 & 0x07) << 18) | ((b2f & 0x3f) << 12) | ((b3f & 0x3f) << 6) | (b4f & 0x3f)) - 0x10000;
        out += String.fromCharCode(0xd800 | (cp >> 10), 0xdc00 | (cp & 0x3ff));
      }
    }
    return out;
  }

  function bytesToHex(bytes) {
    var hex = '';
    for (var i = 0; i < bytes.length; i++) {
      var h = (bytes[i] & 0xff).toString(16);
      hex += h.length === 1 ? '0' + h : h;
    }
    return hex;
  }

  function hexToBytes(hex) {
    if (typeof hex !== 'string' || hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) return null;
    var out = [];
    for (var i = 0; i < hex.length; i += 2) {
      out.push(parseInt(hex.substring(i, i + 2), 16));
    }
    return out;
  }

  function getRandomBytes(len) {
    var cryptoObj = root.crypto || root.msCrypto;
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
      var arr = new Uint8Array(len);
      cryptoObj.getRandomValues(arr);
      var out = [];
      for (var i = 0; i < len; i++) out.push(arr[i]);
      return out;
    }
    throw new Error('Secure random generator unavailable.');
  }

  var SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function sha256(msgBytes) {
    var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    var h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    var len = msgBytes.length;
    var bitLenHi = Math.floor(len / 0x20000000);
    var bitLenLo = (len << 3) >>> 0;
    var padded = msgBytes.slice();
    padded.push(0x80);
    while ((padded.length % 64) !== 56) padded.push(0);
    padded.push(
      (bitLenHi >>> 24) & 0xff, (bitLenHi >>> 16) & 0xff, (bitLenHi >>> 8) & 0xff, bitLenHi & 0xff,
      (bitLenLo >>> 24) & 0xff, (bitLenLo >>> 16) & 0xff, (bitLenLo >>> 8) & 0xff, bitLenLo & 0xff
    );

    var w = new Array(64);
    for (var off = 0; off < padded.length; off += 64) {
      var i;
      for (i = 0; i < 16; i++) {
        var j = off + i * 4;
        w[i] = ((padded[j] << 24) | (padded[j + 1] << 16) | (padded[j + 2] << 8) | padded[j + 3]) >>> 0;
      }
      for (i = 16; i < 64; i++) {
        var w15 = w[i - 15];
        var s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
        var w2 = w[i - 2];
        var s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      var a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (i = 0; i < 64; i++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ ((~e) & g);
        var temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    var hs = [h0, h1, h2, h3, h4, h5, h6, h7];
    var out = [];
    for (var k = 0; k < 8; k++) {
      out.push((hs[k] >>> 24) & 0xff, (hs[k] >>> 16) & 0xff, (hs[k] >>> 8) & 0xff, hs[k] & 0xff);
    }
    return out;
  }

  function hmacSha256(keyBytes, msgBytes) {
    var k = keyBytes.length > 64 ? sha256(keyBytes) : keyBytes.slice();
    while (k.length < 64) k.push(0);
    var iPad = new Array(64);
    var oPad = new Array(64);
    for (var i = 0; i < 64; i++) {
      iPad[i] = k[i] ^ 0x36;
      oPad[i] = k[i] ^ 0x5c;
    }
    var inner = sha256(iPad.concat(msgBytes));
    return sha256(oPad.concat(inner));
  }

  function pbkdf2HmacSha256(passStr, saltBytes, iterations, dkLen) {
    var passBytes = utf8ToBytes(passStr);
    var blocks = Math.ceil(dkLen / 32);
    var dk = [];
    for (var b = 1; b <= blocks; b++) {
      var blockInput = saltBytes.concat([(b >>> 24) & 0xff, (b >>> 16) & 0xff, (b >>> 8) & 0xff, b & 0xff]);
      var u = hmacSha256(passBytes, blockInput);
      var t = u.slice();
      for (var c = 1; c < iterations; c++) {
        u = hmacSha256(passBytes, u);
        for (var j = 0; j < 32; j++) t[j] ^= u[j];
      }
      dk = dk.concat(t);
    }
    return dk.slice(0, dkLen);
  }

  function constantTimeEqual(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) diff |= (a[i] ^ b[i]);
    return diff === 0;
  }

  function xorStreamHmac(encKey, ivBytes, inputBytes) {
    var out = new Array(inputBytes.length);
    var blkCount = Math.ceil(inputBytes.length / 32);
    for (var blk = 0; blk < blkCount; blk++) {
      var ctr = [(blk >>> 24) & 0xff, (blk >>> 16) & 0xff, (blk >>> 8) & 0xff, blk & 0xff];
      var ks = hmacSha256(encKey, ivBytes.concat(ctr));
      var start = blk * 32;
      var limit = Math.min(32, inputBytes.length - start);
      for (var j = 0; j < limit; j++) {
        out[start + j] = inputBytes[start + j] ^ ks[j];
      }
    }
    return out;
  }

  function encryptApiKey(plainKey, passcode) {
    var iter = 10000;
    var salt = getRandomBytes(16);
    var iv = getRandomBytes(16);
    var mk = pbkdf2HmacSha256(passcode, salt, iter, 32);
    var ke = hmacSha256(mk, [0x01, 0x65, 0x6e, 0x63]);
    var km = hmacSha256(mk, [0x02, 0x6d, 0x61, 0x63]);
    var ct = xorStreamHmac(ke, iv, utf8ToBytes(plainKey));
    var tag = hmacSha256(km, salt.concat(iv, ct));
    return {
      v: 1,
      iter: iter,
      salt: bytesToHex(salt),
      iv: bytesToHex(iv),
      ct: bytesToHex(ct),
      tag: bytesToHex(tag)
    };
  }

  function decryptApiKey(payload, passcode) {
    if (!payload || payload.v !== 1) return null;
    var iter = parseInt(payload.iter, 10);
    if (isNaN(iter) || iter < 1000 || iter > 200000) return null;
    var salt = hexToBytes(payload.salt);
    var iv = hexToBytes(payload.iv);
    var ct = hexToBytes(payload.ct);
    var tag = hexToBytes(payload.tag);
    if (!salt || !iv || !ct || !tag || salt.length !== 16 || iv.length !== 16 || tag.length !== 32) return null;
    var mk = pbkdf2HmacSha256(passcode, salt, iter, 32);
    var ke = hmacSha256(mk, [0x01, 0x65, 0x6e, 0x63]);
    var km = hmacSha256(mk, [0x02, 0x6d, 0x61, 0x63]);
    var expectedTag = hmacSha256(km, salt.concat(iv, ct));
    if (!constantTimeEqual(expectedTag, tag)) return null;
    return bytesToUtf8(xorStreamHmac(ke, iv, ct));
  }

  LegacyChat.crypto = {
    utf8ToBytes: utf8ToBytes,
    bytesToUtf8: bytesToUtf8,
    bytesToHex: bytesToHex,
    hexToBytes: hexToBytes,
    getRandomBytes: getRandomBytes,
    sha256: sha256,
    hmacSha256: hmacSha256,
    pbkdf2HmacSha256: pbkdf2HmacSha256,
    constantTimeEqual: constantTimeEqual,
    encryptApiKey: encryptApiKey,
    decryptApiKey: decryptApiKey
  };
})(window);

