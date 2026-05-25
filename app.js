// ── Custo TM — Shared Application Logic ──

// ── EmailJS Integration ───────────────────────────────────────────────────────
// SETUP: Fill in your EmailJS credentials below.
// 1. Sign up at https://www.emailjs.com (free — 200 emails/month)
// 2. Add your email provider (Gmail, Outlook, etc.)
// 3. Create two email templates (order-notification, contact-notification)
// 4. Replace the placeholder values below with your real credentials.

const EmailConfig = {
  publicKey:           'YOUR_EMAILJS_PUBLIC_KEY',    // Account → API Keys
  serviceId:           'YOUR_EMAILJS_SERVICE_ID',    // Email Services → Service ID
  orderTemplateId:     'YOUR_ORDER_TEMPLATE_ID',     // Email Templates → Template ID
  contactTemplateId:   'YOUR_CONTACT_TEMPLATE_ID',   // Email Templates → Template ID
  ownerEmail:          'hello@custotm.co.zm',        // Your email address

  isConfigured() {
    return !this.publicKey.includes('YOUR_');
  },

  init() {
    if (typeof emailjs !== 'undefined' && this.isConfigured()) {
      emailjs.init(this.publicKey);
    }
  },

  sendOrderNotification(order) {
    if (!this.isConfigured() || typeof emailjs === 'undefined') return;
    const items = order.items.map(i => `${i.quantity}× ${i.name} (${i.size}, ${i.colorName||i.color}) — K${i.price*i.quantity}`).join('\n');
    emailjs.send(this.serviceId, this.orderTemplateId, {
      to_email:        this.ownerEmail,
      order_id:        order.id,
      customer_name:   order.customer?.name || 'Unknown',
      customer_phone:  order.customer?.phone || '—',
      customer_email:  order.customer?.email || '—',
      items_list:      items,
      subtotal:        `K${order.subtotal}`,
      delivery_fee:    order.deliveryFee ? `K${order.deliveryFee}` : 'Free pickup',
      total:           `K${order.total}`,
      payment_method:  order.paymentMethod || '—',
      delivery_method: order.delivery === 'delivery' ? 'Delivery' : 'Pickup',
      delivery_address: order.customer?.address || 'Pickup from studio',
      notes:           order.notes || 'None',
      ordered_at:      new Date(order.createdAt).toLocaleString('en-ZM'),
    });
  },

  sendContactNotification(data) {
    if (!this.isConfigured() || typeof emailjs === 'undefined') return;
    emailjs.send(this.serviceId, this.contactTemplateId, {
      to_email:   this.ownerEmail,
      from_name:  data.name,
      phone:      data.phone,
      reason:     data.reason,
      message:    data.message,
      sent_at:    new Date().toLocaleString('en-ZM'),
    });
  },
};

const CONFIG = {
  siteName: 'Custo TM',
  currency: 'K',
  phone: '+260 97 123 4567',
  whatsapp: '+260971234567',
  email: 'hello@custotm.co.zm',
  address: 'Cairo Road, Lusaka, Zambia',
  instagram: '@custotm',
  facebook: 'Custo TM Zambia',
};

// ── Auth ──────────────────────────────────────────────────────────────────────

const Auth = {
  _users() { return JSON.parse(localStorage.getItem('ctm_users') || '[]'); },
  _saveUsers(u) { localStorage.setItem('ctm_users', JSON.stringify(u)); },
  getSession() {
    try { return JSON.parse(localStorage.getItem('ctm_session') || 'null'); } catch { return null; }
  },
  isLoggedIn() { return !!this.getSession(); },
  getCurrentUser() {
    const s = this.getSession();
    if (!s) return null;
    return this._users().find(u => u.id === s.userId) || null;
  },
  async _hash(pwd) {
    const enc = new TextEncoder();
    const buf = await crypto.subtle.digest('SHA-256', enc.encode(pwd + 'ctm2024salt!'));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
  },
  async register(name, email, password) {
    const users = this._users();
    if (!name.trim()) throw new Error('Please enter your full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Please enter a valid email address.');
    if (users.find(u => u.email.toLowerCase() === email.toLowerCase().trim())) throw new Error('An account with this email already exists.');
    if (password.length < 8) throw new Error('Password must be at least 8 characters long.');
    const hash = await this._hash(password);
    const user = { id: crypto.randomUUID(), name: name.trim(), email: email.toLowerCase().trim(), password: hash, createdAt: new Date().toISOString() };
    users.push(user);
    this._saveUsers(users);
    this._startSession(user);
    return user;
  },
  async login(email, password) {
    const users = this._users();
    const user = users.find(u => u.email.toLowerCase() === email.toLowerCase().trim());
    if (!user) throw new Error('No account found with this email address.');
    const hash = await this._hash(password);
    if (user.password !== hash) throw new Error('Incorrect password. Please try again.');
    this._startSession(user);
    return user;
  },
  logout() { localStorage.removeItem('ctm_session'); window.location.href = 'index.html'; },
  _startSession(user) {
    localStorage.setItem('ctm_session', JSON.stringify({ userId: user.id, token: crypto.randomUUID(), at: Date.now() }));
  },
  requireAuth(redirect) {
    if (!this.isLoggedIn()) {
      const dest = redirect || window.location.href;
      window.location.href = 'auth.html?redirect=' + encodeURIComponent(dest);
      return false;
    }
    return true;
  },
};

// ── Cart ──────────────────────────────────────────────────────────────────────

const Cart = {
  get() { try { return JSON.parse(localStorage.getItem('ctm_cart') || '[]'); } catch { return []; } },
  _save(items) {
    localStorage.setItem('ctm_cart', JSON.stringify(items));
    this._badge();
    window.dispatchEvent(new CustomEvent('cartUpdate'));
  },
  add(item) {
    const items = this.get();
    const existing = items.find(i => i.id === item.id && i.size === item.size && i.color === item.color);
    if (existing) { existing.quantity += (item.quantity || 1); }
    else { items.push({ ...item, quantity: item.quantity || 1, cartId: crypto.randomUUID() }); }
    this._save(items);
  },
  remove(cartId) { this._save(this.get().filter(i => i.cartId !== cartId)); },
  update(cartId, qty) { this._save(this.get().map(i => i.cartId === cartId ? { ...i, quantity: Math.max(1, qty) } : i)); },
  clear() { localStorage.removeItem('ctm_cart'); this._badge(); },
  total() { return this.get().reduce((s, i) => s + i.price * i.quantity, 0); },
  count() { return this.get().reduce((s, i) => s + i.quantity, 0); },
  isEmpty() { return this.get().length === 0; },
  _badge() {
    const n = this.count();
    document.querySelectorAll('.cart-badge').forEach(b => {
      b.textContent = n;
      b.style.display = n > 0 ? 'flex' : 'none';
    });
  },
};

// ── Orders ────────────────────────────────────────────────────────────────────

const Orders = {
  _key() { const u = Auth.getCurrentUser(); return u ? `ctm_orders_${u.id}` : 'ctm_orders_guest'; },
  get() { try { return JSON.parse(localStorage.getItem(this._key()) || '[]'); } catch { return []; } },
  place(details) {
    const orders = this.get();
    const order = {
      id: 'CTM-' + Math.random().toString(36).slice(2,8).toUpperCase(),
      items: Cart.get(),
      subtotal: Cart.total(),
      shipping: 50,
      total: Cart.total() + 50,
      status: 'confirmed',
      ...details,
      createdAt: new Date().toISOString(),
    };
    orders.push(order);
    localStorage.setItem(this._key(), JSON.stringify(orders));
    Cart.clear();
    return order;
  },
};

// ── UI ────────────────────────────────────────────────────────────────────────

const UI = {
  formatPrice(n) { return 'K' + Math.round(n).toLocaleString('en-ZM'); },

  notify(msg, type = 'success', ms = 3500) {
    document.querySelector('.notification')?.remove();
    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const el = document.createElement('div');
    el.className = `notification ${type}`;
    el.innerHTML = `<span style="font-size:1rem">${icons[type]||'ℹ️'}</span><span style="font-size:0.875rem;font-weight:500;flex:1">${msg}</span>`;
    document.body.appendChild(el);
    setTimeout(() => { el.style.animation = 'slideOut 0.3s ease forwards'; setTimeout(() => el.remove(), 300); }, ms);
  },

  initTheme() {
    const t = localStorage.getItem('ctm_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', t);
    this._updateThemeIcon(t);
  },

  toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme');
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('ctm_theme', next);
    this._updateThemeIcon(next);
  },

  _updateThemeIcon(t) {
    document.querySelectorAll('.theme-icon').forEach(el => { el.textContent = t === 'light' ? '🌙' : '☀️'; });
  },

  initNavbar() {
    const nav = document.getElementById('navbar');
    if (!nav) return;
    const loggedIn = Auth.isLoggedIn();
    const user = Auth.getCurrentUser();
    const cur = window.location.pathname.split('/').pop() || 'index.html';
    const links = [
      { href: 'index.html', label: 'Home' },
      { href: 'studio.html', label: 'Studio' },
      { href: 'contact.html', label: 'Contact' },
    ];
    const cnt = Cart.count();
    nav.innerHTML = `
      <div class="navbar-inner">
        <a href="index.html" class="navbar-logo">Custo<span class="logo-accent">TM</span><sup class="logo-tm">®</sup></a>
        <ul class="navbar-nav">
          ${links.map(l=>`<li><a href="${l.href}" class="${cur===l.href?'active':''}">${l.label}</a></li>`).join('')}
        </ul>
        <div class="navbar-actions">
          <button class="theme-toggle" onclick="UI.toggleTheme()" title="Toggle theme"><span class="theme-icon">${localStorage.getItem('ctm_theme')==='light'?'🌙':'☀️'}</span></button>
          <a href="checkout.html" class="btn btn-ghost btn-icon cart-btn" title="Cart" style="font-size:1.05rem">🛍️<span class="cart-badge" style="display:${cnt>0?'flex':'none'}">${cnt}</span></a>
          ${loggedIn
            ? `<span style="font-size:0.82rem;color:var(--text-secondary)">Hi, ${user.name.split(' ')[0]}</span><button class="btn btn-ghost btn-sm" onclick="Auth.logout()">Logout</button>`
            : `<a href="auth.html" class="btn btn-secondary btn-sm">Login</a><a href="auth.html?tab=signup" class="btn btn-primary btn-sm">Sign Up</a>`
          }
          <button class="menu-toggle" onclick="UI.toggleMenu()">☰</button>
        </div>
      </div>
      <div class="mobile-menu" id="mobile-menu">
        ${links.map(l=>`<a href="${l.href}">${l.label}</a>`).join('')}
        <a href="checkout.html">🛍️ Cart (${cnt})</a>
        ${loggedIn?`<a href="#" onclick="Auth.logout()">Logout</a>`:`<a href="auth.html">Login / Sign Up</a>`}
      </div>`;
  },

  toggleMenu() { document.getElementById('mobile-menu')?.classList.toggle('open'); },

  initScrollFade() {
    const obs = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
    document.querySelectorAll('.fade-up').forEach(el => obs.observe(el));
  },
};

// ── Canvas Hero Animation ─────────────────────────────────────────────────────

const HeroAnim = {
  start(id) {
    const canvas = document.getElementById(id);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let W, H, lines = [], running = true;
    const mouse = { x: 0, y: 0 };
    const E = { friction: 0.5, trails: 40, size: 35, dampening: 0.025, tension: 0.99 };

    const resize = () => {
      W = canvas.width = canvas.offsetWidth;
      H = canvas.height = canvas.offsetHeight;
      mouse.x = W / 2; mouse.y = H / 2;
    };

    function Node() { this.x = W/2; this.y = H/2; this.vx = 0; this.vy = 0; }

    function Line(spring) {
      this.spring = spring + 0.1 * Math.random() - 0.05;
      this.friction = E.friction + 0.01 * Math.random() - 0.005;
      this.nodes = Array.from({ length: E.size }, () => new Node());
    }
    Line.prototype.update = function() {
      let e = this.spring, t = this.nodes[0];
      t.vx += (mouse.x - t.x) * e; t.vy += (mouse.y - t.y) * e;
      for (let i = 0; i < this.nodes.length; i++) {
        t = this.nodes[i];
        if (i > 0) { let n = this.nodes[i-1]; t.vx += (n.x-t.x)*e; t.vy += (n.y-t.y)*e; t.vx += n.vx*E.dampening; t.vy += n.vy*E.dampening; }
        t.vx *= this.friction; t.vy *= this.friction; t.x += t.vx; t.y += t.vy; e *= E.tension;
      }
    };
    Line.prototype.draw = function() {
      if (this.nodes.length < 2) return;
      ctx.beginPath(); ctx.moveTo(this.nodes[0].x, this.nodes[0].y);
      for (let a = 1; a < this.nodes.length - 2; a++) {
        const e = this.nodes[a], t = this.nodes[a+1];
        ctx.quadraticCurveTo(e.x, e.y, (e.x+t.x)/2, (e.y+t.y)/2);
      }
      const L = this.nodes.length - 1;
      ctx.quadraticCurveTo(this.nodes[L-1].x, this.nodes[L-1].y, this.nodes[L].x, this.nodes[L].y);
      ctx.stroke(); ctx.closePath();
    };

    const init = () => { lines = Array.from({ length: E.trails }, (_, i) => new Line(0.45 + (i/E.trails)*0.025)); };

    let hue = 20, frame = 0;
    const render = () => {
      if (!running) return;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      hue = (hue + 0.3) % 360;
      ctx.strokeStyle = `hsla(${Math.round(hue)},90%,55%,0.022)`;
      ctx.lineWidth = 10;
      for (const l of lines) { l.update(); l.draw(); }
      frame++;
      requestAnimationFrame(render);
    };

    resize(); init(); render();
    let angle = 0;
    const amb = setInterval(() => {
      angle += 0.008;
      mouse.x = W/2 + Math.cos(angle) * W * 0.28;
      mouse.y = H/2 + Math.sin(angle * 1.4) * H * 0.28;
    }, 16);

    const onMove = e => {
      const r = canvas.getBoundingClientRect();
      mouse.x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
      mouse.y = (e.touches ? e.touches[0].clientY : e.clientY) - r.top;
    };

    window.addEventListener('resize', resize);
    canvas.addEventListener('mousemove', onMove);
    return () => { running = false; clearInterval(amb); window.removeEventListener('resize', resize); };
  },
};

// ── Boot ──────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  UI.initTheme();
  UI.initNavbar();
  UI.initScrollFade();
  Cart._badge();
});
