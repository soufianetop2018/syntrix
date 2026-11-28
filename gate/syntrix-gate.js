/* Syntrix subscription gate — one file, no library.
 *
 * In an app (blocks the app until the visitor has a trial or a subscription):
 *   <script src="https://syntrixfikra.com/gate/syntrix-gate.js" data-app="kimya" data-name="Kimya"></script>
 *   optional: data-lang="ar|fr|en" (default: <html lang>, then the browser)
 *
 * On the Syntrix site (no data-app): window.Syntrix.open() shows the account panel
 * (sign in, my subscriptions, enter a code).
 *
 * Accounts and periods live in the shared Supabase project (public.syntrix_* functions, see
 * portfolio/supabase/subscriptions.sql). The last good answer is cached so the app keeps working
 * offline until the paid period really ends.
 */
(function () {
  'use strict';
  if (window.Syntrix) return;

  const API = 'https://aouqeijefinznksaizig.supabase.co/rest/v1/rpc/';
  const KEY = 'sb_publishable_WV3O2dovNw2Bvnc6ccJd9Q_Ns_TJoXx';     // publishable key (safe in the browser)
  const SITE = 'https://syntrixfikra.com/';
  const AUTH_KEY = 'syntrix.auth';
  const ACC_KEY = 'syntrix.access.';

  const me = document.currentScript || document.querySelector('script[src*="syntrix-gate"]');
  const APP = (me && me.dataset.app || '').toLowerCase();
  const APP_NAME = me && me.dataset.name || APP;
  let L = (() => {
    const pick = v => (v || '').slice(0, 2).toLowerCase();
    for (const v of [me && me.dataset.lang, document.documentElement.lang, navigator.language]) {
      if (['ar', 'fr', 'en'].includes(pick(v))) return pick(v);
    }
    return 'ar';
  })();

  // ---------------------------------------------------------------- texts
  const TX = {
    ar: {
      hello: 'مرحباً', login: 'تسجيل الدخول', signup: 'حساب جديد', name: 'الاسم', email: 'البريد الإلكتروني',
      pass: 'كلمة السر (6 أحرف على الأقل)', go: 'دخول', create: 'إنشاء الحساب', logout: 'خروج',
      why: 'حساب Syntrix واحد يفتح كل تطبيقاتنا. جرّب أي تطبيق ساعة كاملة مجاناً.',
      locked: 'هذا التطبيق يعمل بالاشتراك', trial: '🎁 جرّب ساعة مجاناً', trialUsed: 'انتهت تجربتك المجانية لهذا التطبيق.',
      subscribe: '💳 اشترك الآن', code: 'كود التفعيل', redeem: 'تفعيل', haveCode: 'عندي كود تفعيل',
      left: 'متبقٍّ', trialLeft: 'تجربة', until: 'مشترك حتى', min: 'د', h: 'س', d: 'يوم',
      ended: 'انتهت المدة. اشترك للمتابعة.', mySubs: 'اشتراكاتي', none: 'لا يوجد اشتراك نشط بعد.',
      allApps: 'كل التطبيقات', appId: 'التطبيق', offline: 'لا يوجد اتصال بالإنترنت. حاول مرة أخرى.',
      close: 'إغلاق', ok: 'تم التفعيل ✓',
      plans: { trial: 'تجربة', week: 'أسبوع', month: 'شهر', year: 'سنة' },
      err: { bad_login: 'البريد أو كلمة السر غير صحيحة.', email_taken: 'هذا البريد مسجّل، سجّل الدخول.',
        bad_email: 'البريد غير صحيح.', bad_pass: 'كلمة السر قصيرة جداً.', bad_name: 'اكتب اسمك.',
        bad_code: 'الكود غير صحيح.', code_used: 'هذا الكود استُعمل من قبل.', trial_used: 'استعملت التجربة المجانية من قبل.',
        bad_token: 'انتهت الجلسة، سجّل الدخول من جديد.', other: 'حدث خطأ، حاول مرة أخرى.' },
    },
    fr: {
      hello: 'Bonjour', login: 'Connexion', signup: 'Nouveau compte', name: 'Nom', email: 'E-mail',
      pass: 'Mot de passe (6 caractères min.)', go: 'Se connecter', create: 'Créer le compte', logout: 'Déconnexion',
      why: 'Un seul compte Syntrix pour toutes nos applications. Essayez chacune gratuitement pendant une heure.',
      locked: 'Cette application fonctionne par abonnement', trial: '🎁 Essai gratuit 1 heure', trialUsed: 'Votre essai gratuit pour cette application est terminé.',
      subscribe: '💳 S\'abonner', code: 'Code d\'activation', redeem: 'Activer', haveCode: 'J\'ai un code',
      left: 'restant', trialLeft: 'Essai', until: 'Abonné jusqu\'au', min: 'min', h: 'h', d: 'j',
      ended: 'Période terminée. Abonnez-vous pour continuer.', mySubs: 'Mes abonnements', none: 'Aucun abonnement actif.',
      allApps: 'Toutes les applications', appId: 'Application', offline: 'Pas de connexion Internet. Réessayez.',
      close: 'Fermer', ok: 'Activé ✓',
      plans: { trial: 'essai', week: 'semaine', month: 'mois', year: 'an' },
      err: { bad_login: 'E-mail ou mot de passe incorrect.', email_taken: 'E-mail déjà inscrit : connectez-vous.',
        bad_email: 'E-mail invalide.', bad_pass: 'Mot de passe trop court.', bad_name: 'Indiquez votre nom.',
        bad_code: 'Code invalide.', code_used: 'Ce code a déjà été utilisé.', trial_used: 'Essai gratuit déjà utilisé.',
        bad_token: 'Session expirée, reconnectez-vous.', other: 'Erreur, réessayez.' },
    },
    en: {
      hello: 'Hi', login: 'Sign in', signup: 'New account', name: 'Name', email: 'E-mail',
      pass: 'Password (6+ characters)', go: 'Sign in', create: 'Create account', logout: 'Sign out',
      why: 'One Syntrix account opens all our apps. Try any app free for a full hour.',
      locked: 'This app works with a subscription', trial: '🎁 Try free for 1 hour', trialUsed: 'Your free trial for this app is over.',
      subscribe: '💳 Subscribe', code: 'Activation code', redeem: 'Activate', haveCode: 'I have a code',
      left: 'left', trialLeft: 'Trial', until: 'Subscribed until', min: 'min', h: 'h', d: 'd',
      ended: 'Your time is up. Subscribe to continue.', mySubs: 'My subscriptions', none: 'No active subscription yet.',
      allApps: 'All apps', appId: 'App', offline: 'No internet connection. Try again.',
      close: 'Close', ok: 'Activated ✓',
      plans: { trial: 'trial', week: 'week', month: 'month', year: 'year' },
      err: { bad_login: 'Wrong e-mail or password.', email_taken: 'This e-mail is registered: sign in.',
        bad_email: 'Invalid e-mail.', bad_pass: 'Password too short.', bad_name: 'Enter your name.',
        bad_code: 'Invalid code.', code_used: 'This code was already used.', trial_used: 'Free trial already used.',
        bad_token: 'Session expired, sign in again.', other: 'Something went wrong, try again.' },
    },
  };
  let T = TX[L];

  // ---------------------------------------------------------------- storage + api
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  };
  let auth = store.get(AUTH_KEY);          // {token, user}
  let skew = 0;                            // server now − local now (ms)

  async function rpc(fn, args) {
    let res;
    try {
      res = await fetch(API + 'syntrix_' + fn, {
        method: 'POST',
        headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify(args || {}),
      });
    } catch (e) { const er = new Error('offline'); er.code = 'offline'; throw er; }
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (body && (body.message || body.hint)) || 'other';
      const er = new Error(msg); er.code = msg; throw er;
    }
    return body;
  }
  const errText = e => e.code === 'offline' ? T.offline : (T.err[e.code] || T.err.other);
  const nowSrv = () => Date.now() + skew;
  function noteNow(acc) { if (acc && acc.now) skew = new Date(acc.now).getTime() - Date.now(); }

  function setAuth(r) { auth = r ? { token: r.token, user: r.user } : null; store.set(AUTH_KEY, auth); }
  async function logout() {
    if (auth) rpc('logout', { p_token: auth.token }).catch(() => {});
    setAuth(null);
    if (APP) store.set(ACC_KEY + APP, null);
  }

  // ---------------------------------------------------------------- UI shell
  const css = `
  .sxg{position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;background:rgba(4,7,22,.86);
    backdrop-filter:blur(6px);font:15px/1.5 system-ui,"Segoe UI",Tahoma,sans-serif;color:#e9ecff;padding:16px}
  .sxg *{box-sizing:border-box;font:inherit}
  .sxg .sxg-box{width:min(420px,100%);max-height:calc(100vh - 32px);overflow:auto;background:#0c1233;border:1px solid #2a3570;
    border-radius:18px;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.5)}
  .sxg .sxg-hd{display:flex;align-items:center;gap:10px;margin-bottom:12px}
  .sxg .sxg-hd img{width:34px;height:34px;border-radius:9px}
  .sxg .sxg-hd b{font-size:17px}.sxg .sxg-hd small{display:block;color:#9aa4d6;font-size:13px}
  .sxg h3{margin:6px 0 8px;font-size:18px;font-weight:700}
  .sxg p{margin:0 0 12px;color:#b9c1ea}
  .sxg .sxg-tabs{display:flex;gap:6px;margin-bottom:12px}
  .sxg .sxg-tabs button{flex:1;padding:8px;border-radius:10px;border:1px solid #2a3570;background:transparent;color:#b9c1ea;cursor:pointer}
  .sxg .sxg-tabs button[aria-pressed=true]{background:#1f2a66;color:#fff;border-color:#4b5bd6}
  .sxg input,.sxg select{width:100%;padding:11px 12px;margin:0 0 9px;border-radius:10px;border:1px solid #2a3570;background:#070b25;color:#fff}
  .sxg .sxg-btn{display:block;width:100%;padding:12px;margin:6px 0;border:0;border-radius:12px;cursor:pointer;font-weight:700;
    text-align:center;text-decoration:none;color:#fff;background:linear-gradient(90deg,#3d5afe,#00c6ff)}
  .sxg .sxg-btn.alt{background:#1a2257;border:1px solid #3a4796}
  .sxg .sxg-btn.gold{background:linear-gradient(90deg,#ff9800,#ffc400);color:#1b1200}
  .sxg .sxg-btn[disabled]{opacity:.55;cursor:wait}
  .sxg .sxg-row{display:flex;gap:8px}.sxg .sxg-row input{margin:0}.sxg .sxg-row .sxg-btn{width:auto;margin:0;padding:0 16px}
  .sxg .sxg-msg{min-height:20px;margin:8px 0 0;font-size:14px;color:#ff8a80}.sxg .sxg-msg.ok{color:#69f0ae}
  .sxg .sxg-link{background:none;border:0;color:#8fa2ff;cursor:pointer;padding:4px 0;text-decoration:underline}
  .sxg .sxg-ft{display:flex;justify-content:space-between;align-items:center;margin-top:10px;font-size:13px;color:#8d96c7}
  .sxg ul{list-style:none;margin:0 0 12px;padding:0}.sxg li{display:flex;justify-content:space-between;gap:8px;padding:8px 10px;
    border:1px solid #232d66;border-radius:10px;margin-bottom:6px}
  .sxg-pill{position:fixed;bottom:12px;inset-inline-start:12px;z-index:2147483645;padding:6px 12px;border-radius:999px;border:0;
    background:rgba(12,18,51,.92);color:#e9ecff;font:13px system-ui,"Segoe UI",Tahoma,sans-serif;cursor:pointer;
    box-shadow:0 4px 14px rgba(0,0,0,.35)}
  .sxg-pill.warn{background:#b23c17}`;
  const style = document.createElement('style');
  style.textContent = css;

  let layer = null, pill = null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  function mount() {
    if (!style.isConnected) document.head.appendChild(style);
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'sxg';
      layer.dir = L === 'ar' ? 'rtl' : 'ltr';
      layer.lang = L;
      document.body.appendChild(layer);
    }
    layer.hidden = false;
    return layer;
  }
  function unmount() { if (layer) { layer.remove(); layer = null; } }

  function header() {
    return `<div class="sxg-hd"><img src="${SITE}img/mark-192.png" alt=""><div><b>${esc(APP ? APP_NAME : 'Syntrix')}</b>
      <small>Syntrix${auth ? ' · ' + esc(auth.user.email) : ''}</small></div></div>`;
  }

  function busy(btn, on) { if (btn) btn.disabled = on; }
  function say(text, ok) { const m = layer && layer.querySelector('.sxg-msg'); if (m) { m.textContent = text || ''; m.className = 'sxg-msg' + (ok ? ' ok' : ''); } }

  // ---------------------------------------------------------------- screens
  function showLogin(mode, closable) {
    mount();
    mode = mode || 'login';
    layer.innerHTML = `<div class="sxg-box">${header()}
      <p>${esc(T.why)}</p>
      <div class="sxg-tabs"><button data-m="login" aria-pressed="${mode === 'login'}">${T.login}</button>
        <button data-m="signup" aria-pressed="${mode === 'signup'}">${T.signup}</button></div>
      <form>
        ${mode === 'signup' ? `<input name="n" autocomplete="name" placeholder="${T.name}" required>` : ''}
        <input name="e" type="email" autocomplete="email" placeholder="${T.email}" dir="ltr" required>
        <input name="p" type="password" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" placeholder="${T.pass}" dir="ltr" required minlength="6">
        <button class="sxg-btn" type="submit">${mode === 'signup' ? T.create : T.go}</button>
      </form>
      <p class="sxg-msg"></p>
      ${closable ? `<div class="sxg-ft"><span></span><button class="sxg-link" data-x>${T.close}</button></div>` : ''}</div>`;
    layer.querySelectorAll('[data-m]').forEach(b => b.onclick = () => showLogin(b.dataset.m, closable));
    const x = layer.querySelector('[data-x]'); if (x) x.onclick = unmount;
    layer.querySelector('form').onsubmit = async ev => {
      ev.preventDefault();
      const f = ev.target, btn = f.querySelector('button');
      busy(btn, true); say('');
      try {
        const r = mode === 'signup'
          ? await rpc('register', { p_name: f.n.value, p_email: f.e.value, p_pass: f.p.value })
          : await rpc('login', { p_email: f.e.value, p_pass: f.p.value });
        setAuth(r);
        APP ? await refresh(true) : showAccount();
      } catch (e) { say(errText(e)); busy(btn, false); }
    };
  }

  function codeBlock() {
    return `<details${APP ? '' : ' open'}><summary class="sxg-link">${T.haveCode}</summary>
      <div class="sxg-row" style="margin-top:8px"><input id="sxgCode" placeholder="${T.code}" dir="ltr" autocomplete="off">
      <button class="sxg-btn alt" id="sxgRedeem" type="button">${T.redeem}</button></div></details>`;
  }
  function wireCode(app, after) {
    const b = layer.querySelector('#sxgRedeem');
    if (!b) return;
    b.onclick = async () => {
      const code = layer.querySelector('#sxgCode').value.trim();
      if (!code) return;
      busy(b, true); say('');
      try {
        const acc = await rpc('redeem', { p_token: auth.token, p_code: code, p_app: app() });
        noteNow(acc);
        say(T.ok, true);
        setTimeout(() => after(acc), 700);
      } catch (e) { say(errText(e)); busy(b, false); }
    };
  }

  function showLocked(acc) {
    mount();
    const trialOk = !acc || !acc.trial_used;
    const ended = acc && acc.trial_used;
    layer.innerHTML = `<div class="sxg-box">${header()}
      <h3>${T.hello} ${esc(auth.user.name)} 👋</h3>
      <p>${esc(ended ? T.ended : T.locked)}</p>
      ${trialOk ? `<button class="sxg-btn gold" id="sxgTrial">${T.trial}</button>` : ''}
      <a class="sxg-btn" href="${SITE}?sub=${encodeURIComponent(APP)}&lang=${L}#pricing" target="_blank" rel="noopener">${T.subscribe}</a>
      ${codeBlock()}
      <p class="sxg-msg"></p>
      <div class="sxg-ft"><span>${trialOk ? '' : esc(T.trialUsed)}</span><button class="sxg-link" data-out>${T.logout}</button></div></div>`;
    layer.querySelector('[data-out]').onclick = async () => { await logout(); showLogin(); };
    const tb = layer.querySelector('#sxgTrial');
    if (tb) tb.onclick = async () => {
      busy(tb, true); say('');
      try { const a = await rpc('start_trial', { p_token: auth.token, p_app: APP }); noteNow(a); open(a); }
      catch (e) { say(errText(e)); busy(tb, false); if (e.code === 'trial_used') refresh(true); }
    };
    wireCode(() => APP, a => open(a));
  }

  async function showAccount() {
    if (!auth) return showLogin('login', true);
    mount();
    layer.innerHTML = `<div class="sxg-box">${header()}<h3>${T.mySubs}</h3><ul><li>…</li></ul></div>`;
    let info;
    try { info = await rpc('me', { p_token: auth.token }); noteNow(info); }
    catch (e) { if (e.code === 'bad_token') { setAuth(null); return showLogin('login', true); } info = { subs: [] }; }
    const list = (typeof APPS !== 'undefined' ? APPS : window.APPS) || [];
    const apps = list.filter(a => !a.free).map(a => [a.id, Array.isArray(a.n) ? a.n[['ar', 'fr', 'en'].indexOf(L)] : a.id]);
    const nameOf = id => id === '*' ? T.allApps : ((apps.find(a => a[0] === id) || [])[1] || id);
    layer.innerHTML = `<div class="sxg-box">${header()}
      <h3>${T.mySubs}</h3>
      ${info.subs.length ? `<ul>${info.subs.map(s => `<li><span>${esc(nameOf(s.app))} · ${esc(T.plans[s.plan] || s.plan)}</span>
        <span dir="ltr">${esc(fmtLeft(s.ends_at))}</span></li>`).join('')}</ul>` : `<p>${T.none}</p>`}
      ${apps.length ? `<select id="sxgApp">${apps.map(a => `<option value="${a[0]}">${esc(a[1])}</option>`).join('')}</select>` : ''}
      ${codeBlock()}
      <p class="sxg-msg"></p>
      <div class="sxg-ft"><button class="sxg-link" data-out>${T.logout}</button><button class="sxg-link" data-x>${T.close}</button></div></div>`;
    const sel = layer.querySelector('#sxgApp');
    if (sel && Syntrix.preselect) sel.value = Syntrix.preselect;
    layer.querySelector('[data-out]').onclick = async () => { await logout(); showLogin('login', true); };
    layer.querySelector('[data-x]').onclick = unmount;
    wireCode(() => sel ? sel.value : '', () => showAccount());
  }

  function fmtLeft(endsAt) {
    const ms = new Date(endsAt).getTime() - nowSrv();
    if (ms <= 0) return '0 ' + T.min;
    const m = Math.ceil(ms / 60000);
    if (m < 60) return m + ' ' + T.min;
    const h = Math.floor(m / 60);
    if (h < 48) return h + ' ' + T.h + ' ' + (m % 60) + ' ' + T.min;
    return Math.floor(h / 24) + ' ' + T.d;
  }

  // ---------------------------------------------------------------- gate logic (apps only)
  let current = null, tick = null;

  function open(acc) {
    current = acc;
    store.set(ACC_KEY + APP, { plan: acc.plan, ends_at: acc.ends_at, trial_used: acc.trial_used, saved: Date.now(), skew });
    unmount();
    document.documentElement.removeAttribute('data-syntrix-locked');
    drawPill();
    clearInterval(tick);
    tick = setInterval(() => {
      if (!current || new Date(current.ends_at).getTime() <= nowSrv()) { clearInterval(tick); refresh(true); }
      else drawPill();
    }, 30000);
  }

  function lock(acc) {
    current = null;
    clearInterval(tick);
    if (pill) { pill.remove(); pill = null; }
    document.documentElement.setAttribute('data-syntrix-locked', '');
    if (!auth) showLogin(); else showLocked(acc);
  }

  function drawPill() {
    if (!current) return;
    if (!pill) {
      pill = document.createElement('button');
      pill.className = 'sxg-pill';
      pill.onclick = () => showAccount();
      document.body.appendChild(pill);
    }
    const trial = current.plan === 'trial';
    const ms = new Date(current.ends_at).getTime() - nowSrv();
    pill.classList.toggle('warn', ms < 10 * 60000);
    pill.dir = L === 'ar' ? 'rtl' : 'ltr';
    pill.textContent = (trial ? '⏳ ' + T.trialLeft + ': ' : '✓ ') + fmtLeft(current.ends_at) + (trial ? '' : ' ' + T.left);
  }

  async function refresh(online) {
    if (!auth) return lock(null);
    try {
      const acc = await rpc('access', { p_token: auth.token, p_app: APP });
      noteNow(acc);
      acc.active ? open(acc) : lock(acc);
    } catch (e) {
      if (e.code === 'bad_token') { setAuth(null); return lock(null); }
      // offline: trust the cached period until it really ends
      const c = store.get(ACC_KEY + APP);
      if (c && c.ends_at && new Date(c.ends_at).getTime() > Date.now() + (c.skew || 0)) {
        skew = c.skew || 0;
        open(c);
      } else {
        lock(c);
        if (online) say(errText(e));
      }
    }
  }

  function relang() {
    const v = (document.documentElement.lang || '').slice(0, 2);
    if (TX[v]) { L = v; T = TX[v]; if (layer) layer.dir = L === 'ar' ? 'rtl' : 'ltr'; }
  }

  window.Syntrix = {
    app: APP, rpc, open: () => { relang(); return showAccount(); }, login: () => { relang(); showLogin('login', true); },
    get user() { return auth && auth.user; }, logout, preselect: '',
  };

  function start() {
    if (!APP) return;
    const c = store.get(ACC_KEY + APP);
    if (auth && c && c.ends_at && new Date(c.ends_at).getTime() > Date.now() + (c.skew || 0)) {
      skew = c.skew || 0;
      open(c);                  // a known good period: start at once, the server check follows
    } else if (auth) {
      document.documentElement.setAttribute('data-syntrix-locked', '');
      mount().innerHTML = `<div class="sxg-box">${header()}<p>…</p></div>`;
    } else {
      lock(null);               // cover the app right away
    }
    if (auth) refresh(true);
    // re-check with the server every 10 minutes (a code redeemed on another device, a cancelled period…)
    setInterval(() => { if (auth && current) refresh(false); }, 10 * 60000);
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
