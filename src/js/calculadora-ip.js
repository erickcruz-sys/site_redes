/* Calculadora de IP: cada campo converte para um número (BigInt) e depois
   reescreve os outros campos a partir dele. Por isso funciona nos dois sentidos. */
(function () {
  'use strict';

  function bits(v, n) { return v.toString(2).padStart(n, '0'); }
  function hex(v, n) { return '0x' + v.toString(16).toUpperCase().padStart(n, '0'); }
  function inteiro(max, msg) {
    return function (s) {
      if (!/^\d+$/.test(s.trim())) throw new Error(msg);
      var v = BigInt(s.trim());
      if (v > max) throw new Error('Número grande demais. O máximo é ' + max.toString() + '.');
      return v;
    };
  }
  function hexa(n) {
    return function (s) {
      var h = s.trim().replace(/^0x/i, '');
      if (!new RegExp('^[0-9a-f]{1,' + n + '}$', 'i').test(h)) throw new Error('Use até ' + n + ' dígitos hexadecimais (0-9, A-F).');
      return BigInt('0x' + h);
    };
  }
  function binario(n) {
    return function (s) {
      var b = s.replace(/[\s.:]/g, '');
      if (!new RegExp('^[01]{' + n + '}$').test(b)) throw new Error('O binário precisa ter exatamente ' + n + ' bits (0 e 1).');
      return BigInt('0b' + b);
    };
  }

  /* ---------- IPv4 ---------- */
  var MAX4 = 0xFFFFFFFFn;
  var v4 = [
    { key: 'dec',
      parse: function (s) {
        var p = s.trim().split('.');
        if (p.length !== 4 || p.some(function (x) { return !/^\d{1,3}$/.test(x) || +x > 255; }))
          throw new Error('Use 4 números de 0 a 255, como 192.168.0.1.');
        return p.reduce(function (a, x) { return (a << 8n) | BigInt(x); }, 0n);
      },
      fmt: function (v) { return [24n, 16n, 8n, 0n].map(function (s) { return ((v >> s) & 255n).toString(); }).join('.'); } },
    { key: 'bin', parse: binario(32), fmt: function (v) { return bits(v, 32).match(/.{8}/g).join('.'); } },
    { key: 'int', parse: inteiro(MAX4, 'Digite só números, de 0 a 4294967295.'), fmt: function (v) { return v.toString(); } },
    { key: 'hex', parse: hexa(8), fmt: function (v) { return hex(v, 8); } }
  ];

  /* ---------- IPv6 ---------- */
  var MAX6 = (1n << 128n) - 1n;
  var ERR6 = 'Endereço IPv6 inválido. Exemplo: 2001:db8::1';
  function parse6(s) {
    s = s.trim().toLowerCase();
    if (!s || /:::/.test(s) || (s.match(/::/g) || []).length > 1) throw new Error(ERR6);
    var g;
    if (s.indexOf('::') >= 0) {
      var parts = s.split('::');
      var a = parts[0] ? parts[0].split(':') : [];
      var b = parts[1] ? parts[1].split(':') : [];
      if (a.length + b.length > 7) throw new Error(ERR6);
      g = a.concat(new Array(8 - a.length - b.length).fill('0'), b);
    } else {
      g = s.split(':');
    }
    if (g.length !== 8 || g.some(function (x) { return !/^[0-9a-f]{1,4}$/.test(x); })) throw new Error(ERR6);
    return g.reduce(function (acc, x) { return (acc << 16n) | BigInt('0x' + x); }, 0n);
  }
  function grupos(v) {
    var r = [];
    for (var i = 7; i >= 0; i--) r.push(Number((v >> BigInt(16 * i)) & 0xFFFFn));
    return r;
  }
  function abreviado(v) {
    var g = grupos(v).map(function (x) { return x.toString(16); });
    var bestS = -1, bestL = 0, curS = -1, curL = 0;
    g.forEach(function (x, i) {
      if (x === '0') { if (curS < 0) { curS = i; curL = 0; } curL++; if (curL > bestL) { bestL = curL; bestS = curS; } }
      else curS = -1;
    });
    if (bestL < 2) return g.join(':');
    return g.slice(0, bestS).join(':') + '::' + g.slice(bestS + bestL).join(':');
  }
  var v6 = [
    { key: 'short', parse: parse6, fmt: abreviado },
    { key: 'full', parse: parse6, fmt: function (v) { return grupos(v).map(function (x) { return x.toString(16).padStart(4, '0'); }).join(':'); } },
    { key: 'bin', parse: binario(128), fmt: function (v) { return bits(v, 128).match(/.{16}/g).join(':'); } },
    { key: 'int', parse: inteiro(MAX6, 'Digite só números.'), fmt: function (v) { return v.toString(); } },
    { key: 'hex', parse: hexa(32), fmt: function (v) { return hex(v, 32); } }
  ];

  /* ---------- ligação com a página ---------- */
  function ligar(root, fields) {
    var el = {};
    fields.forEach(function (f) {
      el[f.key] = { inp: root.querySelector('[data-f="' + f.key + '"]'), err: root.querySelector('[data-e="' + f.key + '"]') };
    });
    function limparErros() { fields.forEach(function (g) { el[g.key].err.textContent = ''; el[g.key].inp.removeAttribute('aria-invalid'); }); }
    fields.forEach(function (f) {
      el[f.key].inp.addEventListener('input', function () {
        var raw = el[f.key].inp.value;
        limparErros();
        if (!raw.trim()) { fields.forEach(function (g) { if (g !== f) el[g.key].inp.value = ''; }); return; }
        try {
          var v = f.parse(raw);
          fields.forEach(function (g) { if (g !== f) el[g.key].inp.value = g.fmt(v); });
        } catch (e) {
          el[f.key].err.textContent = e.message;
          el[f.key].inp.setAttribute('aria-invalid', 'true');
        }
      });
    });
    root.querySelector('[data-clear]').addEventListener('click', function () {
      limparErros();
      fields.forEach(function (g) { el[g.key].inp.value = ''; });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    ligar(document.querySelector('[data-calc="ipv4"]'), v4);
    ligar(document.querySelector('[data-calc="ipv6"]'), v6);
  });
})();
