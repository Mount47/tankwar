/* Minimal DOM + HTML parser — just enough to run the game's UI layer headlessly.
   Not a browser. Supports only what js/main.js and index.html actually use. */
"use strict";

var VOID = { meta: 1, link: 1, input: 1, br: 1, img: 1, hr: 1, source: 1, area: 1, base: 1, col: 1 };

function ClassList(el) { this.el = el; }
ClassList.prototype = {
  _list: function () { var c = this.el.attrs["class"]; return c ? c.split(/\s+/).filter(Boolean) : []; },
  _set: function (a) { this.el.attrs["class"] = a.join(" "); },
  contains: function (c) { return this._list().indexOf(c) >= 0; },
  add: function (c) { var l = this._list(); if (l.indexOf(c) < 0) { l.push(c); this._set(l); } },
  remove: function (c) { this._set(this._list().filter(function (x) { return x !== c; })); },
  toggle: function (c, force) {
    var want = force === undefined ? !this.contains(c) : !!force;
    if (want) this.add(c); else this.remove(c);
    return want;
  }
};

function Element(tag) {
  this.tagName = String(tag).toUpperCase();
  this.attrs = {};
  this.childNodes = [];
  this.parentNode = null;
  this.style = {};
  this.classList = new ClassList(this);
  this._handlers = {};
  this._textNode = null;
}

Object.defineProperty(Element.prototype, "children", {
  get: function () { return this.childNodes.filter(function (n) { return n instanceof Element; }); }
});

Object.defineProperty(Element.prototype, "textContent", {
  get: function () {
    if (this._textNode !== null) return this._textNode;
    return this.childNodes.map(function (n) { return n instanceof Element ? n.textContent : n.text; }).join("");
  },
  set: function (v) { this.childNodes = []; this._textNode = String(v); }
});

Object.defineProperty(Element.prototype, "innerHTML", {
  get: function () { return this._textNode !== null ? this._textNode : ""; },
  set: function (v) {
    this.childNodes = [];
    this._textNode = null;
    if (String(v).length) {
      var frag = parseHTML(String(v));
      for (var i = 0; i < frag.length; i++) this.appendChild(frag[i]);
    }
  }
});

Element.prototype.getAttribute = function (k) { return this.attrs[k] === undefined ? null : this.attrs[k]; };
Element.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
Element.prototype.hasAttribute = function (k) { return this.attrs[k] !== undefined; };
Element.prototype.appendChild = function (n) {
  if (this._textNode !== null) { this.childNodes.push({ text: this._textNode }); this._textNode = null; }
  n.parentNode = this;
  this.childNodes.push(n);
  return n;
};
Element.prototype.remove = function () {
  if (!this.parentNode) return;
  var i = this.parentNode.childNodes.indexOf(this);
  if (i >= 0) this.parentNode.childNodes.splice(i, 1);
  this.parentNode = null;
};
Element.prototype.addEventListener = function (t, fn) { (this._handlers[t] = this._handlers[t] || []).push(fn); };
Element.prototype.removeEventListener = function (t, fn) {
  var h = this._handlers[t]; if (!h) return;
  var i = h.indexOf(fn); if (i >= 0) h.splice(i, 1);
};
Element.prototype.dispatchEvent = function (ev) {
  ev.target = ev.target || this;
  var node = this;
  while (node) {
    var h = node._handlers[ev.type];
    if (h) for (var i = 0; i < h.slice().length; i++) h.slice()[i].call(node, ev);
    node = node.parentNode || (node === ev._doc ? null : node._doc || null);
  }
  return !ev.defaultPrevented;
};
Element.prototype.click = function () {
  var doc = ownerDocument(this);
  var ev = makeEvent("click", { target: this });
  bubble(this, ev, doc);
};
Element.prototype.focus = function () { var d = ownerDocument(this); if (d) d.activeElement = this; };
Element.prototype.blur = function () { var d = ownerDocument(this); if (d && d.activeElement === this) d.activeElement = d.body; };

function ownerDocument(el) { while (el.parentNode) el = el.parentNode; return el._document || null; }

function bubble(target, ev, doc) {
  ev.target = target;
  var node = target;
  while (node && node !== doc) {
    var h = node._handlers[ev.type];
    if (h) { var list = h.slice(); for (var i = 0; i < list.length; i++) list[i].call(node, ev); }
    node = node.parentNode;
  }
  if (doc) {
    var dh = doc._handlers[ev.type];
    if (dh) { var dl = dh.slice(); for (var j = 0; j < dl.length; j++) dl[j].call(doc, ev); }
    if (doc.defaultView) {
      var wh = doc.defaultView._handlers[ev.type];
      if (wh) { var wl = wh.slice(); for (var k = 0; k < wl.length; k++) wl[k].call(doc.defaultView, ev); }
    }
  }
}

function makeEvent(type, props) {
  var ev = { type: type, defaultPrevented: false, target: null };
  ev.preventDefault = function () { ev.defaultPrevented = true; };
  ev.stopPropagation = function () {};
  for (var k in props) ev[k] = props[k];
  return ev;
}

// ---- selectors ----
function parseCompound(s) {
  var out = { tag: null, id: null, classes: [], attrs: [] };
  var re = /([#.]?[\w-]+|\[[^\]]+\])/g, m;
  while ((m = re.exec(s))) {
    var tok = m[1];
    if (tok[0] === "#") out.id = tok.slice(1);
    else if (tok[0] === ".") out.classes.push(tok.slice(1));
    else if (tok[0] === "[") {
      var body = tok.slice(1, -1);
      var eqAt = body.indexOf("=");
      if (eqAt < 0) out.attrs.push({ name: body, value: null });
      else out.attrs.push({ name: body.slice(0, eqAt), value: body.slice(eqAt + 1).replace(/^["']|["']$/g, "") });
    } else out.tag = tok.toUpperCase();
  }
  return out;
}
function matchCompound(el, c) {
  if (!(el instanceof Element)) return false;
  if (c.tag && el.tagName !== c.tag) return false;
  if (c.id && el.attrs.id !== c.id) return false;
  for (var i = 0; i < c.classes.length; i++) if (!el.classList.contains(c.classes[i])) return false;
  for (var j = 0; j < c.attrs.length; j++) {
    var a = c.attrs[j];
    if (el.attrs[a.name] === undefined) return false;
    if (a.value !== null && el.attrs[a.name] !== a.value) return false;
  }
  return true;
}
function walk(root, fn) {
  var kids = root.children;
  for (var i = 0; i < kids.length; i++) { fn(kids[i]); walk(kids[i], fn); }
}
function queryAll(root, selector) {
  // Selector lists ("a, b") behave like the union, as in a real browser.
  if (selector.indexOf(",") >= 0) {
    var seen = [], merged = [];
    selector.split(",").forEach(function (s) {
      queryAll(root, s.trim()).forEach(function (el) {
        if (seen.indexOf(el) < 0) { seen.push(el); merged.push(el); }
      });
    });
    return merged;
  }
  var parts = selector.trim().split(/\s+/).map(parseCompound);
  var last = parts[parts.length - 1];
  var out = [];
  walk(root, function (el) {
    if (!matchCompound(el, last)) return;
    var pi = parts.length - 2, node = el.parentNode;
    while (pi >= 0) {
      var found = false;
      while (node) { if (matchCompound(node, parts[pi])) { found = true; node = node.parentNode; break; } node = node.parentNode; }
      if (!found) return;
      pi--;
    }
    out.push(el);
  });
  return out;
}
Element.prototype.closest = function (sel) {
  var compounds = sel.split(",").map(function (s) { return parseCompound(s.trim()); });
  var node = this;
  while (node && node instanceof Element) {
    for (var i = 0; i < compounds.length; i++) if (matchCompound(node, compounds[i])) return node;
    node = node.parentNode;
  }
  return null;
};
Element.prototype.querySelectorAll = function (s) { return queryAll(this, s); };
Element.prototype.querySelector = function (s) { return queryAll(this, s)[0] || null; };

// ---- HTML parser (handles this project's hand-written markup only) ----
function parseHTML(html) {
  var roots = [], stack = [];
  var re = /<!--[\s\S]*?-->|<!\[[\s\S]*?\]>|<!DOCTYPE[^>]*>|<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[\w-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>|([^<]+)/gi;
  var m;
  function push(node) {
    if (stack.length) stack[stack.length - 1].appendChild(node);
    else { node.parentNode = null; roots.push(node); }
  }
  while ((m = re.exec(html))) {
    if (m[0].slice(0, 4) === "<!--" || m[0].slice(0, 2) === "<!") continue;
    if (m[1]) { // close
      for (var i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tagName === m[1].toUpperCase()) { stack.length = i; break; }
      }
      continue;
    }
    if (m[2]) { // open
      var el = new Element(m[2]);
      var ar = /([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g, a;
      while ((a = ar.exec(m[3] || ""))) el.attrs[a[1]] = a[2] !== undefined ? a[2] : (a[3] !== undefined ? a[3] : (a[4] !== undefined ? a[4] : ""));
      push(el);
      var tag = m[2].toLowerCase();
      if (!VOID[tag] && !m[4]) {
        stack.push(el);
        if (tag === "script" || tag === "style") { // skip raw content
          var close = new RegExp("</" + tag + "\\s*>", "i");
          close.lastIndex = re.lastIndex;
          var idx = html.slice(re.lastIndex).search(close);
          if (idx >= 0) { re.lastIndex += idx; }
          stack.pop();
        }
      }
      continue;
    }
    if (m[5] && m[5].trim()) push({ text: m[5] });
  }
  return roots;
}

// ---- document / window ----
function createDocument(html) {
  var doc = new Element("#document");
  doc._document = doc;
  var roots = parseHTML(html);
  for (var i = 0; i < roots.length; i++) doc.appendChild(roots[i]);
  doc.body = doc.querySelector("body") || doc;
  doc.documentElement = doc.querySelector("html") || doc;
  doc.activeElement = doc.body;
  doc.title = "";
  doc.getElementById = function (id) {
    var found = null;
    walk(doc, function (el) { if (!found && el.attrs.id === id) found = el; });
    return found;
  };
  doc.createElement = function (t) { var e = new Element(t); e._doc = doc; return e; };
  doc.createTextNode = function (t) { return { text: String(t) }; };
  return doc;
}

module.exports = { Element: Element, createDocument: createDocument, parseHTML: parseHTML, makeEvent: makeEvent, bubble: bubble, queryAll: queryAll };
