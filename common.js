// Shared helpers: tiny MQTT 3.1.1 client over WebSocket (QoS 0), plus utilities.
const BROKERS = [
  "wss://broker.emqx.io:8084/mqtt",
  "wss://broker.hivemq.com:8884/mqtt",
  "wss://test.mosquitto.org:8081/mqtt"
];
const ROOM = (new URLSearchParams(location.search).get("room") || "DMEXMAS").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12) || "DMEXMAS";   // ?room=NAME gives a separate practice room
const TOPIC = room => "xq26/" + room;
const te = new TextEncoder(), td = new TextDecoder();
function mstr(s) { const b = te.encode(s), o = new Uint8Array(b.length + 2); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; }
function mpkt(h, parts) {
  let n = 0; for (const p of parts) n += p.length;
  const len = []; let x = n;
  do { let d = x % 128; x = Math.floor(x / 128); if (x > 0) d |= 128; len.push(d); } while (x > 0);
  const o = new Uint8Array(1 + len.length + n); o[0] = h; o.set(len, 1);
  let i = 1 + len.length; for (const p of parts) { o.set(p, i); i += p.length; }
  return o;
}
class MiniMQTT {
  constructor(url, h) { this.url = url; this.h = h || {}; this.subs = new Set(); this.buf = new Uint8Array(0); this.pid = 1; this.closed = false; this.connected = false; this.open(); }
  open() {
    let ws;
    try { ws = this.ws = new WebSocket(this.url, "mqtt"); } catch (e) { setTimeout(() => this.open(), 2000); return; }
    ws.binaryType = "arraybuffer"; this.buf = new Uint8Array(0);
    ws.onopen = () => ws.send(mpkt(0x10, [mstr("MQTT"), new Uint8Array([4, 2, 0, 30]), mstr("xq" + Math.random().toString(36).slice(2, 12))]));
    ws.onmessage = e => { if (ws === this.ws) this.feed(new Uint8Array(e.data)); };
    ws.onerror = () => {};
    ws.onclose = () => {
      if (ws !== this.ws) return;
      clearInterval(this.ping); this.connected = false;
      if (this.h.onStatus) this.h.onStatus(false);
      if (!this.closed) setTimeout(() => this.open(), 1500);
    };
  }
  feed(d) {
    const b = new Uint8Array(this.buf.length + d.length); b.set(this.buf); b.set(d, this.buf.length); this.buf = b;
    for (;;) {
      const B = this.buf; if (B.length < 2) return;
      let len = 0, mult = 1, i = 1, done = false;
      while (i < B.length && i <= 4) { const c = B[i++]; len += (c & 127) * mult; mult *= 128; if (!(c & 128)) { done = true; break; } }
      if (!done || B.length < i + len) return;
      const body = B.subarray(i, i + len), type = B[0] >> 4, flags = B[0] & 15;
      this.buf = B.slice(i + len);
      try { this.handle(type, flags, body); } catch (e) { console.error(e); }
    }
  }
  handle(type, flags, body) {
    if (type === 2) {
      if (body[1] !== 0) { this.ws.close(); return; }
      this.connected = true;
      for (const t of this.subs) this._sub(t);
      clearInterval(this.ping);
      this.ping = setInterval(() => { try { this.ws.send(new Uint8Array([0xC0, 0])); } catch (e) {} }, 20000);
      if (this.h.onStatus) this.h.onStatus(true);
      if (this.h.onConnect) this.h.onConnect();
    } else if (type === 3) {
      const tl = (body[0] << 8) | body[1], topic = td.decode(body.subarray(2, 2 + tl));
      let off = 2 + tl; if ((flags >> 1) & 3) off += 2;
      let msg = null; try { msg = JSON.parse(td.decode(body.subarray(off))); } catch (e) { return; }
      if (this.h.onMessage) this.h.onMessage(topic, msg);
    }
  }
  _sub(t) { this.pid = (this.pid % 65000) + 1; this.ws.send(mpkt(0x82, [new Uint8Array([this.pid >> 8, this.pid & 255]), mstr(t), new Uint8Array([0])])); }
  sub(t) { this.subs.add(t); if (this.connected) this._sub(t); }
  pub(t, obj, retain) {
    if (!this.connected) return false;
    try { this.ws.send(mpkt(0x30 | (retain ? 1 : 0), [mstr(t), te.encode(JSON.stringify(obj))])); return true; } catch (e) { return false; }
  }
  close() { this.closed = true; try { this.ws.close(); } catch (e) {} }
}
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function rid(n) { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; const r = crypto.getRandomValues(new Uint8Array(n)); for (let i = 0; i < n; i++) s += a[r[i] % a.length]; return s; }
const SEQ_POINTS = [5, 3, 2];
const SEQ_BONUS = 2;
const ORD = ["second", "third", "fourth"];
