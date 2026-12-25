'use strict';
let currentUser = null;
let cartItems   = [];
let toastTimer;
let db = null;

const SHIPPING_FEE = 60;
const FREE_SHIPPING_THRESHOLD = 1000;
async function callUserAPI(action, data = {}) {
    try {
        const response = await fetch('user_api.jsp', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: new URLSearchParams({
                action: action,
                ...data
            })
        });

        if (!response.ok) {
            throw new Error('伺服器回應錯誤：' + response.status);
        }

        return await response.json();

    } catch (error) {
        console.error('會員 API 錯誤：', error);
        return {
            success: false,
            message: '無法連接伺服器，請稍後再試'
        };
    }
}
// ===================================
// MySQL 購物車 API
// ===================================
async function callCartAPI(action, data = {}) {
    try {
        const response = await fetch(
          `cart_api.jsp?action=${action}`,
          {
              method: 'POST',
              credentials: 'same-origin',
              headers: {
                  'Content-Type': 'application/json'
              },
              body: JSON.stringify(data)
          }
      );

        return await response.json();

    } catch (error) {
        console.error('購物車 API 錯誤：', error);

        return {
            success: false,
            message: '無法連接購物車伺服器'
        };
    }
}
function saveDB() {
  const data = db.export();
  const chars = new Array(data.length);
  for (let i = 0; i < data.length; i++) chars[i] = String.fromCharCode(data[i]);
  localStorage.setItem('store_db', btoa(chars.join('')));
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length) stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  return queryAll(sql, params)[0] ?? null;
}

function runSQL(sql, params = []) {
  db.run(sql, params);
  saveDB();
}

function insertSQL(sql, params = []) {
  db.run(sql, params);
  const id = db.exec('SELECT last_insert_rowid()')[0].values[0][0];
  saveDB();
  return id;
}

function nowStr() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

async function loadSession() {
    const result = await callUserAPI('check');

    if (result.success && result.user) {
        return result.user;
    }

    return null;
}

function saveSession(user) {
  if (user) localStorage.setItem('store_session', JSON.stringify({ id: user.id }));
  else      localStorage.removeItem('store_session');
}


// ===================================
// MySQL 會員註冊
// ===================================
async function dbRegister(username, email, password) {

    if (!username?.trim() || !password) {
        return {
            success: false,
            error: '帳號與密碼必填'
        };
    }

    const result = await callUserAPI('register', {
        username: username.trim(),
        email: email || '',
        password: password
    });

    return {
        success: result.success,
        error: result.success ? '' : result.message,
        message: result.message
    };
}

async function dbLogin(username, password) {

    const result = await callUserAPI('login', {
        username: username.trim(),
        password: password
    });

    if (!result.success) {
        return {
            success: false,
            error: result.message
        };
    }

    return {
        success: true,
        user: result.user
    };
}

// ===================================
// MySQL 購物車功能
// ===================================

// 讀取購物車
async function reloadCart() {

    if (!currentUser) {
        cartItems = [];
        updateBadge();
        return;
    }

    const result = await callCartAPI('list');

    if (!result.success) {
        console.error('讀取購物車失敗：', result.message);
        return;
    }

    cartItems = result.items.map(item => ({
        id: item.id,
        product_id: item.product_id,
        name: item.name,
        price: 'NT$ ' + Number(item.price).toLocaleString('en-US'),
        img: item.img,
        quantity: item.quantity,
        stock: item.stock
    }));

    updateBadge();
}


// 加入購物車
async function dbAddToCart(productId, name, price, img, quantity = 1) {

    if (!currentUser) {
        return {
            success: false,
            message: '請先登入'
        };
    }

    const result = await callCartAPI('add', {
        product_id: productId,
        quantity: quantity
    });

    if (result.success) {
        await reloadCart();
    }

    return result;
}


// 修改購物車數量
async function dbUpdateCart(id, qty) {
    if (!currentUser) {
        return {
            success: false,
            message: '請先登入'
        };
    }

    if (qty < 1) {
        return await dbRemoveCart(id);
    }

    const result = await callCartAPI('update', {
        id: id,
        quantity: qty
    });

    if (result.success) {
        await reloadCart();
    }

    return result;
}


// 刪除購物車商品
async function dbRemoveCart(id) {
    if (!currentUser) {
        return {
            success: false,
            message: '請先登入'
        };
    }

    const result = await callCartAPI('remove', {
        id: id
    });

    if (result.success) {
        await reloadCart();
    }

    return result;
}

function dbCheckout() {
  if (!currentUser || !cartItems.length) return { error: '購物車是空的' };
  const subtotal = cartItems.reduce((s, i) => s + parseInt(i.price.replace(/[^\d]/g,'')) * i.quantity, 0);
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  const total    = subtotal + shipping;
  const orderId  = insertSQL('INSERT INTO orders (user_id,total,status,created_at) VALUES (?,?,?,?)', [currentUser.id, total, 'completed', nowStr()]);
  for (const item of cartItems) {
    insertSQL('INSERT INTO order_items (order_id,product_id,name,price,img,quantity) VALUES (?,?,?,?,?,?)',
      [orderId, item.product_id, item.name, item.price, item.img, item.quantity]);
  }
  runSQL('DELETE FROM cart_items WHERE user_id=?', [currentUser.id]);
  cartItems = [];
  return { success: true, orderId, total };
}

function showToast(msg, type = '') {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.className   = ['show', type].filter(Boolean).join(' ');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = ''), 2400);
}


function createRipple(e, el) {
  el.querySelector('.ripple')?.remove();
  const r = document.createElement('span');
  r.className = 'ripple';
  const rect = el.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 2;
  Object.assign(r.style, { width:`${size}px`, height:`${size}px`, left:`${e.clientX-rect.left-size/2}px`, top:`${e.clientY-rect.top-size/2}px` });
  el.appendChild(r);
  r.addEventListener('animationend', () => r.remove());
}
function updateHeader(user) {
  const authBtn  = document.getElementById('auth-btn');
  const userInfo = document.getElementById('user-info');
  const nameEl   = document.getElementById('header-username');
  if (user) {
    authBtn?.setAttribute('hidden','');
    userInfo?.removeAttribute('hidden');
    if (nameEl) nameEl.textContent = user.username;
  } else {
    authBtn?.removeAttribute('hidden');
    userInfo?.setAttribute('hidden','');
  }
  updateBadge();
}

function updateBadge() {
  const badge = document.getElementById('cart-count');
  if (!badge) return;
  const total = cartItems.reduce((s,i) => s + i.quantity, 0);
  badge.textContent = total;
  if (total > 0) { badge.classList.remove('bounce'); void badge.offsetWidth; badge.classList.add('bounce'); }
}

function injectModals() {
  document.body.insertAdjacentHTML('beforeend', `
    <div class="modal-overlay" id="auth-overlay">
      <div class="modal">
        <button class="modal-x" id="auth-close">✕</button>
        <div class="modal-tabs">
          <button class="modal-tab active" data-tab="login">登入</button>
          <button class="modal-tab" data-tab="register">加入會員</button>
        </div>
        <p class="auth-error" id="auth-error" hidden></p>
        <form class="auth-form" id="login-form">
          <div class="form-group"><label>帳號</label><input type="text" id="login-username" autocomplete="username" required /></div>
          <div class="form-group"><label>密碼</label><input type="password" id="login-password" autocomplete="current-password" required /></div>
          <button type="submit" class="form-submit">登入</button>
        </form>
        <form class="auth-form" id="register-form" style="display:none">
          <div class="form-group"><label>帳號</label><input type="text" id="reg-username" autocomplete="username" required /></div>
          <div class="form-group"><label>Email（選填）</label><input type="email" id="reg-email" autocomplete="email" /></div>
          <div class="form-group"><label>密碼</label><input type="password" id="reg-password" autocomplete="new-password" required /></div>
          <button type="submit" class="form-submit">建立帳號</button>
        </form>
      </div>
    </div>

    <div class="drawer-overlay" id="cart-overlay">
      <div class="cart-drawer">
        <div class="drawer-header">
          <h3>購物車</h3>
          <button class="modal-x" id="cart-close">✕</button>
        </div>
        <div class="drawer-body" id="cart-body"></div>
        <div class="drawer-footer">
          <span class="cart-total-text" id="cart-total"></span>
          <button class="btn-accent" id="go-checkout" hidden>前往結帳</button>
        </div>
      </div>
    </div>

    <div class="modal-overlay" id="checkout-overlay" style="display:none">
      <div class="modal checkout-modal">
        <button class="modal-x" id="checkout-close">✕</button>
        <h3 class="modal-title">確認訂單</h3>
        <div class="checkout-items" id="checkout-items"></div>
        <div class="checkout-total" id="checkout-total"></div>
        <div class="modal-actions">
          <button class="btn-accent" id="confirm-order">確認結帳</button>
          <button class="btn-ghost"  id="cancel-order">取消</button>
        </div>
      </div>
    </div>
  `);
}


function showAuthModal(tab = 'login') {
  document.getElementById('auth-overlay').classList.add('visible');
  switchTab(tab);
}
function hideAuthModal() {
  document.getElementById('auth-overlay').classList.remove('visible');
  setAuthErr('');
}
function switchTab(tab) {
  document.querySelectorAll('.modal-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  document.getElementById('login-form').style.display    = tab === 'login'    ? '' : 'none';
  document.getElementById('register-form').style.display = tab === 'register' ? '' : 'none';
  setAuthErr('');
}
function setAuthErr(msg) {
  const el = document.getElementById('auth-error');
  if (!el) return;
  el.textContent = msg;
  msg ? el.removeAttribute('hidden') : el.setAttribute('hidden','');
}

async function showCartDrawer() {
    if (currentUser) {
        await reloadCart();
    }

    renderCart();

    document.getElementById('cart-overlay').classList.add('visible');
}
function hideCartDrawer() { document.getElementById('cart-overlay').classList.remove('visible'); }

function renderCart() {
  const body  = document.getElementById('cart-body');
  const totEl = document.getElementById('cart-total');
  const goBtn = document.getElementById('go-checkout');

  if (!body) return;

  if (!currentUser) {
    body.innerHTML = `
      <div class="cart-empty">
        <p>請先登入才能使用購物車</p>
        <button class="btn-accent" onclick="hideCartDrawer();showAuthModal()">前往登入</button>
      </div>`;
    if (totEl) totEl.textContent = '';
    goBtn?.setAttribute('hidden','');
    return;
  }
  if (!cartItems.length) {
    body.innerHTML = '<div class="cart-empty"><p>購物車是空的</p></div>';
    if (totEl) totEl.textContent = '';
    goBtn?.setAttribute('hidden','');
    return;
  }
  const subtotal = cartItems.reduce((s,i) => s + parseInt(i.price.replace(/[^\d]/g,'')) * i.quantity, 0);
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  const total    = subtotal + shipping;

  body.innerHTML = cartItems.map(item => `
    <div class="cart-item">
      <img src="${item.img}" class="cart-item-img" alt="${item.name}" />
      <div class="cart-item-info">
        <div class="cart-item-name">${item.name}</div>
        <div class="cart-item-price">${item.price}</div>
      </div>
      <div class="cart-qty">
        <button class="qty-btn" data-action="dec" data-id="${item.id}" data-qty="${item.quantity}">−</button>
        <span>${item.quantity}</span>
        <button class="qty-btn" data-action="inc" data-id="${item.id}" data-qty="${item.quantity}">+</button>
      </div>
      <button class="cart-remove" data-id="${item.id}">✕</button>
    </div>`).join('');

    const shippingNote = shipping === 0
      ? `<div class="cart-shipping-note free">🎉 已滿 NT$ ${FREE_SHIPPING_THRESHOLD.toLocaleString()}，享免運優惠！</div>`
      : `<div class="cart-shipping-note">還差 NT$ ${(FREE_SHIPPING_THRESHOLD - subtotal).toLocaleString()} 即可免運（目前運費 NT$ ${shipping}）</div>`;
    body.insertAdjacentHTML('beforeend', shippingNote);

    if (totEl) {
      totEl.innerHTML = `
        <span class="cart-subtotal-line">小計 NT$ ${subtotal.toLocaleString()}</span>
        <span class="cart-shipping-line">運費 ${shipping === 0 ? '免運' : 'NT$ ' + shipping}</span>
        <span class="cart-total-line">合計 NT$ ${total.toLocaleString()}</span>
      `;
    }
    goBtn?.removeAttribute('hidden');
  }
function showCheckoutModal() {
  if (!cartItems.length) return;
  const subtotal = cartItems.reduce((s,i) => s + parseInt(i.price.replace(/[^\d]/g,'')) * i.quantity, 0);
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  const total    = subtotal + shipping;
  const el = document.getElementById('checkout-items');
  const tl = document.getElementById('checkout-total');
  if (el) el.innerHTML = cartItems.map(i => `
    <div class="checkout-row">
      <img src="${i.img}" class="checkout-thumb" alt="${i.name}" />
      <span class="checkout-row-name">${i.name}</span>
      <span class="checkout-row-qty">× ${i.quantity}</span>
      <span class="checkout-row-price">${i.price}</span>
    </div>`).join('');
  if (tl) tl.innerHTML = `
    <div class="checkout-sub-row">小計 NT$ ${subtotal.toLocaleString()}</div>
    <div class="checkout-sub-row">運費 ${shipping === 0 ? '免運' : 'NT$ ' + shipping}</div>
    <div class="checkout-total-row">總計 NT$ ${total.toLocaleString()}</div>
  `;
  const ov = document.getElementById('checkout-overlay');
  if (ov) { ov.style.display = ''; ov.classList.add('visible'); }
}
function hideCheckoutModal() {
  document.getElementById('checkout-overlay')?.classList.remove('visible');
}

function setupEvents() {
  document.addEventListener('click', async e => {
    const addBtn = e.target.closest('.add-cart-btn');

    if (addBtn) {
        createRipple(e, addBtn);

        if (!currentUser) {
            showAuthModal();
            showToast('請先登入才能加入購物車', 'error');
            return;
        }

        const result = await dbAddToCart(
            parseInt(addBtn.dataset.id),
            addBtn.dataset.name,
            addBtn.dataset.price,
            addBtn.dataset.img
        );

        if (!result.success) {
            showToast(result.message || '加入購物車失敗', 'error');
            return;
        }

    showToast(`✓ ${addBtn.dataset.name} 已加入購物車`);
    return;
}
    if (e.target.closest('#cart-btn'))     { createRipple(e, e.target.closest('#cart-btn')); showCartDrawer(); return; }
    if (e.target.closest('#auth-btn'))     { showAuthModal(); return; }
    if (e.target.closest('#logout-btn')) {
        const result = await callUserAPI('logout');

        if (!result.success) {
            showToast(result.message || '登出失敗', 'error');
            return;
        }

        currentUser = null;
        cartItems = [];

        updateHeader(null);
        hideCartDrawer();

        showToast('已成功登出');
        return;
    }

    if (e.target.id==='auth-overlay'     || e.target.closest('#auth-close'))     { hideAuthModal(); return; }
    if (e.target.id==='cart-overlay'     || e.target.closest('#cart-close'))     { hideCartDrawer(); return; }
    if (e.target.id==='checkout-overlay' || e.target.closest('#checkout-close') || e.target.closest('#cancel-order')) { hideCheckoutModal(); return; }
    const tab = e.target.closest('.modal-tab');
    if (tab) { switchTab(tab.dataset.tab); return; }
    const qtyBtn = e.target.closest('.qty-btn');
    if (qtyBtn) {
        const newQty = parseInt(qtyBtn.dataset.qty) +
            (qtyBtn.dataset.action === 'inc' ? 1 : -1);

        const result = await dbUpdateCart(
            qtyBtn.dataset.id,
            newQty
        );

        if (!result.success) {
            showToast(result.message || '修改數量失敗', 'error');
        }

        renderCart();
        return;
    }
    const rmBtn = e.target.closest('.cart-remove');
    if (rmBtn) {
        const result = await dbRemoveCart(rmBtn.dataset.id);

        if (!result.success) {
            showToast(result.message || '刪除商品失敗', 'error');
            return;
        }

        renderCart();
        showToast('已移除商品');
        return;
    }
    if (e.target.closest('#go-checkout'))   { hideCartDrawer(); showCheckoutModal(); return; }
    if (e.target.closest('#confirm-order')) {
      const result = dbCheckout();
      if (result.success) {
        hideCheckoutModal(); updateBadge();
        showToast(`訂單 #${result.orderId} 已成立！感謝您的購買`);
      } else {
        showToast(result.error || '結帳失敗', 'error');
      }
      return;
    }
  });

  
  document.addEventListener('submit', async e => {
      if (e.target.id === 'login-form') {
          e.preventDefault();

          const username = document.getElementById('login-username').value.trim();
          const password = document.getElementById('login-password').value;

          const res = await dbLogin(username, password);

          if (!res.success) {
              setAuthErr(res.error);
              return;
          }

          currentUser = res.user;
          await reloadCart();

          updateHeader(currentUser);
          hideAuthModal();

          showToast(`歡迎回來，${currentUser.username}！`);
      }
      if (e.target.id === 'register-form') {
          e.preventDefault();

          const username = document.getElementById('reg-username').value.trim();
          const email = document.getElementById('reg-email').value.trim();
          const password = document.getElementById('reg-password').value;

          const res = await dbRegister(username, email, password);

          if (!res.success) {
              setAuthErr(res.error);
              return;
          }

          const loginResult = await dbLogin(username, password);

          if (!loginResult.success) {
              setAuthErr('註冊成功，但自動登入失敗，請手動登入。');
              return;
          }

          currentUser = loginResult.user;
          await reloadCart();

          updateHeader(currentUser);
          hideAuthModal();

          showToast(`歡迎加入，${currentUser.username}！`);
      }
  });

}


window.APP_READY = (async () => {
  const SQL = await initSqlJs({
    locateFile: f => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.2/${f}`
  });

  const saved = localStorage.getItem('store_db');
  if (saved) {
    const buf = Uint8Array.from(atob(saved), c => c.charCodeAt(0));
    db = new SQL.Database(buf);
  } else {
    db = new SQL.Database();
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email    TEXT DEFAULT '',
      phone    TEXT DEFAULT '',
      address  TEXT DEFAULT '',
      password TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      price TEXT NOT NULL,
      img TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      total INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      price TEXT NOT NULL,
      img TEXT NOT NULL,
      quantity INTEGER NOT NULL
    );
  `);
  try { db.run("ALTER TABLE users ADD COLUMN phone   TEXT DEFAULT ''"); } catch {}
  try { db.run("ALTER TABLE users ADD COLUMN address TEXT DEFAULT ''"); } catch {}
  saveDB();

  
  injectModals();
  currentUser = await loadSession();

  
  if (currentUser) {
      await reloadCart();
  } else {
      cartItems = [];
  }

  updateHeader(currentUser);
  setupEvents();

  document.dispatchEvent(new Event('app-ready'));
})();

