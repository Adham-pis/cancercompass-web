/* CancerCompass — screens, router and interactions. */
(() => {
  const S = CC.store;
  const U = CC.util;
  const { esc } = U;

  const view = document.getElementById('view');
  const tabbar = document.getElementById('tabbar');

  /* ================================================================ icons */

  const PATHS = {
    home: '<path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M16 3v3M8 3v3M3 9.5h18"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    chev: '<path d="M9 18l6-6-6-6"/>',
    heart:
      '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
    people:
      '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    compass: '<circle cx="12" cy="12" r="10"/><path d="m16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    phone:
      '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.8 2z"/>',
  };
  const icon = (name, size = 20) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;

  /* ============================================================== helpers */

  const me = () => S.currentUser();
  const isPatient = (u) => !!u && u.role === 'patient';
  const nameText = (id) => (S.user(id) || {}).name || 'Someone';
  /** A person's name, isolated so Arabic names don't flip the surrounding English. */
  const nm = (id) => `<bdi>${esc(nameText(id))}</bdi>`;
  const possessive = (id) => `${nm(id)}’s`;
  function listNames(ids) {
    const n = ids.map(nm);
    if (n.length <= 1) return n.join('');
    return `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
  }
  const listNamesText = (ids) => {
    const n = ids.map(nameText);
    return n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
  };
  const timeEl = (iso) =>
    `<time datetime="${esc(iso)}" data-rel="${esc(iso)}" title="${esc(U.fmtDateTime(iso))}">${esc(U.relTime(iso))}</time>`;
  const avatar = (id) => `<span class="avatar" aria-hidden="true">${esc([...nameText(id)][0] || '?')}</span>`;
  const empty = (text) => `<p class="empty">${text}</p>`;
  const NETWORK_ERROR = 'Couldn’t reach CancerCompass. Check your connection and try again.';

  function chip(req) {
    let label = esc(S.STATUS_LABEL[req.status]);
    if (req.status === 'in_progress' && req.assigneeId) label += ` · ${nm(req.assigneeId)}`;
    return `<span class="chip chip-${req.status}">${label}</span>`;
  }

  function header(title, { back, actions = '' } = {}) {
    return `<header class="topbar">
      ${back ? `<button class="icon-btn" data-action="back" data-fallback="${esc(back)}" aria-label="Back">${icon('back', 22)}</button>` : ''}
      <h1 class="serif topbar-title" tabindex="-1">${title}</h1>
      <div class="topbar-actions">${actions}</div>
    </header>`;
  }

  function bell() {
    const n = S.unreadCount(me().id);
    return `<a class="icon-btn bell" href="#/notifications" data-bell aria-label="Notifications${n ? `, ${n} unread` : ''}">
      ${icon('bell', 22)}${n ? `<span class="badge">${n > 9 ? '9+' : n}</span>` : ''}</a>`;
  }

  const tile = (href, ic, label) =>
    `<a class="tile" href="${href}"><span class="tile-icon">${icon(ic, 22)}</span><span class="tile-label">${label}</span></a>`;

  const menuRow = (href, ic, label, sub) =>
    `<li><a class="card menu-row" href="${href}"><span class="tile-icon">${icon(ic, 20)}</span>
      <span class="row-main"><span class="row-title">${label}</span>${sub ? `<span class="row-sub">${sub}</span>` : ''}</span>
      <span class="chev">${icon('chev', 18)}</span></a></li>`;

  const apptRow = (a) => `<li class="card row">
      <span class="tile-icon">${icon('calendar', 20)}</span>
      <span class="row-main"><span class="row-title" dir="auto">${esc(a.title)}</span>
      <span class="row-sub">${esc(U.fmtDate(a.at))} · ${esc(U.fmtTime(a.at))}</span></span>
      <span class="chip chip-upcoming">Upcoming</span></li>`;

  function requestCard(req) {
    const u = me();
    const who = isPatient(u) ? esc(req.category) : `${nm(req.patientId)} · ${esc(req.category)}`;
    const edited = req.history.some((h) => h.type === 'edited') ? ' · edited' : '';
    return `<a class="card req-card" href="#/requests/${esc(req.id)}">
      <span class="req-top"><span class="req-cat">${who}</span>${chip(req)}</span>
      <span class="req-text" dir="auto">${esc(req.text)}</span>
      <span class="req-meta">Asked ${timeEl(req.createdAt)}${edited}</span>
    </a>`;
  }

  const OPEN = (r) => r.status === 'requested' || r.status === 'in_progress';

  /* ========================================================== ui feedback */

  let toastTimer;
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 4500);
  }

  function confirmDialog({ title, body, confirm, cancel = 'Not now', danger = false }) {
    return new Promise((resolve) => {
      const root = document.getElementById('dialog-root');
      const prev = document.activeElement;
      root.innerHTML = `<div class="scrim"><div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t" aria-describedby="dlg-b">
        <h2 id="dlg-t" class="serif">${title}</h2><p id="dlg-b">${body}</p>
        <div class="dialog-actions"><button class="btn ghost" data-r="0">${cancel}</button>
        <button class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${confirm}</button></div></div></div>`;
      const onKey = (e) => e.key === 'Escape' && close(false);
      function close(v) {
        root.innerHTML = '';
        document.removeEventListener('keydown', onKey);
        if (prev && prev.focus) prev.focus();
        resolve(v);
      }
      root.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => close(b.dataset.r === '1')));
      root.querySelector('.scrim').onclick = (e) => e.target.classList.contains('scrim') && close(false);
      document.addEventListener('keydown', onKey);
      root.querySelector('[data-r="0"]').focus();
    });
  }

  /* =============================================================== screens */

  const brand = () => `<div class="brand">${icon('compass', 30)}<span class="serif">CancerCompass</span></div>`;
  const notMedical = '<p class="fine">CancerCompass is for practical planning. It doesn’t provide medical care.</p>';

  function viewStart() {
    return `<section class="start">
      ${brand()}
      <h1 class="serif start-title" tabindex="-1">Practical support, one step at a time</h1>
      <p class="muted">Patients ask for everyday help; the people close to them see it and offer to take care of it.</p>
      <div class="role-list">
        <a class="role-card role-patient" href="#/signup">
          <span class="role-icon">${icon('plus', 26)}</span>
          <span class="row-main"><span class="role-name serif">Create an account</span>
          <span class="role-desc">For patients and for family members. It takes a minute.</span></span>
          ${icon('chev')}
        </a>
        <a class="role-card role-family" href="#/signin">
          <span class="role-icon">${icon('user', 26)}</span>
          <span class="row-main"><span class="role-name serif">Sign in</span>
          <span class="role-desc">Already have an account? Pick up where you left off.</span></span>
          ${icon('chev')}
        </a>
      </div>
      ${notMedical}
    </section>`;
  }

  function viewLoading() {
    return `<section class="start loading">${brand()}<p class="muted" role="status">Loading your family’s updates…</p></section>`;
  }

  function viewOffline() {
    return `<section class="start">${brand()}
      <h1 class="serif start-title" tabindex="-1">You’re offline</h1>
      <p class="muted">CancerCompass needs a connection the first time you sign in on this device. Check your connection and try again.</p>
      <button class="btn primary block" data-action="retry">Try again</button></section>`;
  }

  function viewNotConfigured() {
    return `<section class="start">${brand()}
      <h1 class="serif start-title" tabindex="-1">Almost ready</h1>
      <p class="muted">This copy of CancerCompass isn’t connected to its database yet. Add the Supabase address and key in <code>js/config.js</code>.</p></section>`;
  }

  const AUTH_ERRORS = {
    wrong_login: 'That email and password don’t match. Check them and try again.',
    email_taken: 'There’s already an account with this email. Try signing in instead.',
    weak_password: `Please choose a longer password (at least ${S.MIN_PASSWORD} characters).`,
    bad_email: 'Please check the email address.',
    confirm_email: 'Please confirm your email address using the link we sent, then sign in.',
    network: NETWORK_ERROR,
    unknown: 'Something went wrong. Please try again.',
  };

  /** Disables a submit button while a change is being saved. */
  async function busy(btn, label, work) {
    const old = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = label;
    try {
      return await work();
    } finally {
      if (btn.isConnected) {
        btn.innerHTML = old;
        btn.disabled = false;
      }
    }
  }

  function roleFields(selected = '') {
    return `<fieldset class="role-pick"><legend class="label">I am…</legend>
        <label class="role-option"><input type="radio" name="role" value="patient" ${selected === 'patient' ? 'checked' : ''} />
          <span><strong>A patient</strong><span class="muted"> · I’ll ask for help</span></span></label>
        <label class="role-option"><input type="radio" name="role" value="family" ${selected === 'family' ? 'checked' : ''} />
          <span><strong>A family member or friend</strong><span class="muted"> · I’ll help</span></span></label>
      </fieldset>
      <div id="rel-wrap" hidden>
        <label class="label" for="s-rel">Relationship to the patient <span class="optional">(optional)</span></label>
        <input id="s-rel" type="text" dir="auto" maxlength="30" placeholder="For example: Sister, Son, Friend" />
      </div>`;
  }

  function viewSignup() {
    const html = `<section class="start">${brand()}
      <h1 class="serif start-title" tabindex="-1">Create your account</h1>
      <form class="card form" id="signup" novalidate>
        <label class="label" for="s-name">Your first name</label>
        <input id="s-name" type="text" dir="auto" maxlength="40" autocomplete="given-name" />
        <label class="label" for="s-email">Email</label>
        <input id="s-email" type="email" autocomplete="email" inputmode="email" autocapitalize="off" />
        <label class="label" for="s-pass">Password</label>
        <input id="s-pass" type="password" autocomplete="new-password" minlength="${S.MIN_PASSWORD}" />
        <p class="hint">At least ${S.MIN_PASSWORD} characters.</p>
        ${roleFields()}
        <p class="form-error" id="s-error" role="alert"></p>
        <button class="btn primary block" id="s-save" type="submit" disabled>Create account</button>
      </form>
      <p class="muted center">Already have an account? <a href="#/signin">Sign in</a></p>
      ${notMedical}</section>`;
    const mount = (root) => {
      const form = root.querySelector('#signup');
      const [name, email, pass, save, err, relWrap, rel] = ['#s-name', '#s-email', '#s-pass', '#s-save', '#s-error', '#rel-wrap', '#s-rel'].map(
        (s) => form.querySelector(s)
      );
      const role = () => (form.querySelector('input[name="role"]:checked') || {}).value;
      const update = () => {
        relWrap.hidden = role() !== 'family';
        save.disabled = !(U.visibleLength(name.value) >= 1 && email.value.includes('@') && pass.value.length >= S.MIN_PASSWORD && role());
      };
      form.addEventListener('input', update);
      form.addEventListener('change', update);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (save.disabled) return;
        err.textContent = '';
        const r = await busy(save, 'Creating your account…', () =>
          S.signUp({ name: name.value, email: email.value, password: pass.value, role: role(), relation: rel.value })
        );
        if (!r.ok) {
          err.textContent = AUTH_ERRORS[r.reason] || AUTH_ERRORS.unknown;
          return;
        }
        toast(`Welcome, ${nameText(S.currentUser() ? S.currentUser().id : '')}.`);
        go('#/home', { replace: true });
      });
      update();
    };
    return { html, mount };
  }

  function viewSignin() {
    const html = `<section class="start">${brand()}
      <h1 class="serif start-title" tabindex="-1">Welcome back</h1>
      <form class="card form" id="signin" novalidate>
        <label class="label" for="l-email">Email</label>
        <input id="l-email" type="email" autocomplete="username" inputmode="email" autocapitalize="off" />
        <label class="label" for="l-pass">Password</label>
        <input id="l-pass" type="password" autocomplete="current-password" />
        <p class="form-error" id="l-error" role="alert"></p>
        <button class="btn primary block" id="l-save" type="submit" disabled>Sign in</button>
      </form>
      <p class="muted center">New to CancerCompass? <a href="#/signup">Create an account</a></p>
      ${notMedical}</section>`;
    const mount = (root) => {
      const form = root.querySelector('#signin');
      const [email, pass, save, err] = ['#l-email', '#l-pass', '#l-save', '#l-error'].map((s) => form.querySelector(s));
      form.addEventListener('input', () => (save.disabled = !(email.value.includes('@') && pass.value)));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (save.disabled) return;
        err.textContent = '';
        const r = await busy(save, 'Signing in…', () => S.signIn(email.value, pass.value));
        if (!r.ok) err.textContent = AUTH_ERRORS[r.reason] || AUTH_ERRORS.unknown;
        // On success the store loads the account and the router moves on.
      });
    };
    return { html, mount };
  }

  /** Signed in but the profile step didn't finish (e.g. the connection dropped during sign-up). */
  function viewFinishProfile() {
    const html = `<section class="start">${brand()}
      <h1 class="serif start-title" tabindex="-1">One more step</h1>
      <form class="card form" id="finish" novalidate>
        <label class="label" for="s-name">Your first name</label>
        <input id="s-name" type="text" dir="auto" maxlength="40" autocomplete="given-name" />
        ${roleFields()}
        <p class="form-error" id="s-error" role="alert"></p>
        <button class="btn primary block" id="s-save" type="submit" disabled>Continue</button>
      </form>
      <p class="muted center"><button class="text-btn" data-action="sign-out-now">Sign out</button></p></section>`;
    const mount = (root) => {
      const form = root.querySelector('#finish');
      const [name, save, err, relWrap, rel] = ['#s-name', '#s-save', '#s-error', '#rel-wrap', '#s-rel'].map((s) => form.querySelector(s));
      const role = () => (form.querySelector('input[name="role"]:checked') || {}).value;
      const update = () => {
        relWrap.hidden = role() !== 'family';
        save.disabled = !(U.visibleLength(name.value) >= 1 && role());
      };
      form.addEventListener('input', update);
      form.addEventListener('change', update);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (save.disabled) return;
        const r = await busy(save, 'Saving…', () => S.createProfile({ name: name.value, role: role(), relation: rel.value }));
        if (!r.ok) err.textContent = AUTH_ERRORS.network;
        else go('#/home', { replace: true });
      });
    };
    return { html, mount };
  }

  /** A family member enters the code the patient shared with them. */
  function viewJoin(u) {
    if (isPatient(u)) return { redirect: '#/contacts' };
    const html =
      header('Connect with a patient', { back: '#/home' }) +
      `<form class="card form" id="join" novalidate>
        <p class="lead">Ask the person you’re supporting for their invite code. They’ll find it in <strong>More → Family &amp; contacts</strong>.</p>
        <label class="label" for="j-code">Invite code</label>
        <input id="j-code" type="text" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false"
          class="code-input" placeholder="For example: K7Q4MX" />
        <p class="form-error" id="j-error" role="alert"></p>
        <button class="btn primary block" id="j-save" type="submit" disabled>Connect</button>
      </form>`;
    const mount = (root) => {
      const form = root.querySelector('#join');
      const [code, save, err] = ['#j-code', '#j-save', '#j-error'].map((s) => form.querySelector(s));
      form.addEventListener('input', () => (save.disabled = code.value.replace(/[^a-z0-9]/gi, '').length < 6));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (save.disabled) return;
        err.textContent = '';
        const r = await busy(save, 'Connecting…', () => S.joinWithCode(code.value));
        if (!r.ok) {
          err.textContent =
            r.reason === 'wrong_code' ? 'That code didn’t match anyone. Check it with the patient and try again.' : AUTH_ERRORS.network;
          return;
        }
        toast(`You’re now connected with ${r.patientName}. You’ll see their requests here.`);
        go('#/home', { replace: true });
      });
      code.focus();
    };
    return { html, mount };
  }

  function viewHome(u) {
    return isPatient(u) ? patientHome(u) : familyHome(u);
  }

  function patientHome(u) {
    const appts = S.appointmentsFor(u.id).slice(0, 3);
    const open = S.requestsFor(u).filter(OPEN).slice(0, 3);
    return `<header class="home-head">
        <div><p class="muted greet">${U.greeting()},</p><h1 class="serif" tabindex="-1">${nm(u.id)}</h1></div>${bell()}
      </header>
      <section class="card hero"><h2 class="serif">One step at a time</h2>
        <p>Take today gently. Here’s what’s coming up, and the people ready to help.</p></section>
      <h2 class="section-title serif">How can we help?</h2>
      <nav class="grid" aria-label="Quick actions">
        ${tile('#/calendar', 'calendar', 'Appointments')}${tile('#/help', 'heart', 'Request help')}
        ${tile('#/contacts', 'people', 'My people')}${tile('#/messages', 'chat', 'Messages')}
      </nav>
      ${open.length ? `<h2 class="section-title serif">Your open requests</h2><div class="stack">${open.map(requestCard).join('')}</div>` : ''}
      <h2 class="section-title serif">Coming up</h2>
      ${appts.length ? `<ul class="stack plain">${appts.map(apptRow).join('')}</ul>` : empty('Nothing scheduled yet.')}`;
  }

  function familyHome(u) {
    const patient = S.patientsOf(u.id)[0];
    const open = S.requestsFor(u).filter(OPEN);
    const appts = patient ? S.appointmentsFor(patient.id).slice(0, 3) : [];
    const hero = patient
      ? `<h2 class="serif">Supporting ${nm(patient.id)}</h2>
         <p>Small things make a big difference. When ${nm(patient.id)} asks for help, you’ll see it here first.</p>`
      : `<h2 class="serif">You’re not connected to anyone yet</h2>
         <p>Ask the person you’re supporting for their invite code. Once you enter it, their requests appear here.</p>
         <a class="btn primary block" href="#/join">Enter an invite code</a>`;
    return `<header class="home-head">
        <div><p class="muted greet">${U.greeting()},</p>
        <h1 class="serif" tabindex="-1">${nm(u.id)} <span class="role-tag">· Family Member</span></h1></div>${bell()}
      </header>
      <section class="card hero">${hero}</section>
      <h2 class="section-title serif">How can you help?</h2>
      <nav class="grid" aria-label="Quick actions">
        ${tile('#/requests', 'list', 'Help requests')}${tile('#/calendar', 'calendar', 'Calendar')}
        ${tile('#/messages', 'chat', 'Messages')}${tile('#/contacts', 'people', 'Family')}
      </nav>
      <h2 class="section-title serif">Open requests</h2>
      ${open.length ? `<div class="stack">${open.map(requestCard).join('')}</div>` : empty('No open requests right now. That’s okay — check back anytime.')}
      ${patient ? `<h2 class="section-title serif">Coming up for ${nm(patient.id)}</h2>
        ${appts.length ? `<ul class="stack plain">${appts.map(apptRow).join('')}</ul>` : empty('Nothing scheduled yet.')}` : ''}`;
  }

  /* --------------------------------------------------------- notifications */

  function notifContent(n, u) {
    const a = nm(n.actorId);
    const cat = esc(n.category || '');
    const toPatient = u.id === n.patientId;
    switch (n.type) {
      case 'created':
        return { title: `${a} needs help · ${cat}` };
      case 'edited':
        return { title: `${a} updated a request · ${cat}` };
      case 'cancelled':
        return { title: `${a} cancelled a request · ${cat}`, meta: 'No action needed' };
      case 'taken':
        return toPatient
          ? { title: `${a} is taking care of your request`, meta: n.category }
          : { title: `${a} is handling ${possessive(n.patientId)} request · ${cat}` };
      case 'done':
        return toPatient
          ? { title: `${a} marked your request as done`, meta: n.category }
          : { title: `${possessive(n.patientId)} request is done · ${cat}`, meta: `Taken care of by ${nameText(n.actorId)}` };
      case 'message':
        return { title: `${a} sent you a message`, meta: n.category ? `About: ${n.category}` : '' };
      default:
        return { title: 'Update' };
    }
  }

  function viewNotifications(u) {
    const list = S.notificationsFor(u.id);
    const hasUnread = list.some((n) => !n.read);
    const emptyText = isPatient(u)
      ? 'You’re all caught up. When someone in your family responds to a request, you’ll see it here.'
      : 'You’re all caught up. When someone asks for help, you’ll see it here.';
    const items = list
      .map((n) => {
        const c = notifContent(n, u);
        return `<li><button class="card notif ${n.read ? '' : 'unread'}" data-action="open-notif" data-id="${esc(n.id)}">
          ${n.read ? '<span class="dot read" aria-hidden="true"></span>' : '<span class="dot" aria-hidden="true"></span>'}
          <span class="notif-body">
            <span class="notif-title">${c.title}${n.read ? '' : '<span class="sr-only"> (unread)</span>'}</span>
            ${n.excerpt ? `<span class="notif-excerpt" dir="auto">${esc(n.excerpt)}</span>` : ''}
            <span class="notif-meta">${c.meta ? `${esc(c.meta)} · ` : ''}${timeEl(n.createdAt)}</span>
          </span></button></li>`;
      })
      .join('');
    return (
      header('Notifications', {
        back: '#/home',
        actions: hasUnread ? '<button class="text-btn" data-action="mark-all-read">Mark all read</button>' : '',
      }) + (list.length ? `<ul class="stack plain">${items}</ul>` : empty(emptyText))
    );
  }

  /* ------------------------------------------------- request form (patient) */

  function viewHelpForm(u, editId) {
    if (!isPatient(u)) return { redirect: '#/requests' };
    const req = editId ? S.request(editId) : null;
    if (editId && (!req || !S.canView(u, req))) return { redirect: '#/requests' };
    if (req && req.status !== 'requested') {
      return (
        header('Edit request', { back: `#/requests/${editId}` }) +
        `<div class="banner">${icon('info')}<span>This request can’t be edited any more because it’s ${esc(S.STATUS_LABEL[req.status].toLowerCase())}.
        <a href="#/requests/${esc(editId)}">Back to the request</a></span></div>`
      );
    }

    const fam = S.familyOf(u.id);
    const appts = S.appointmentsFor(u.id);
    const mine = S.requestsFor(u);
    const audience = fam.length
      ? `<p class="audience" id="f-audience">${icon('people', 18)}<span>Your family members will see this: ${listNames(fam.map((f) => f.id))}.</span></p>`
      : `<p class="audience warn" id="f-audience">${icon('info', 18)}<span>No family members are connected yet, so no one will see this request.
         <a href="#/contacts">Share your invite code in Family &amp; contacts</a>.</span></p>`;
    const catOptions = S.CATEGORIES.map(
      (c) => `<option value="${esc(c)}" ${req && req.category === c ? 'selected' : ''}>${esc(c)}</option>`
    ).join('');
    const apptOptions = appts
      .map(
        (a) =>
          `<option value="${esc(a.id)}" ${req && req.appointmentId === a.id ? 'selected' : ''}>${esc(a.title)} · ${esc(U.fmtDate(a.at))}</option>`
      )
      .join('');

    const html =
      header(editId ? 'Edit request' : 'Request help', { back: editId ? `#/requests/${editId}` : '#/home' }) +
      `<form class="card form" id="help-form" novalidate>
        ${editId ? '' : '<p class="lead">Tell your family what would make things a little easier: rides, errands, paperwork, a hand at an appointment.</p>'}
        <label for="f-cat" class="label">What kind of help?</label>
        <select id="f-cat" name="category"><option value="">Choose a type of help</option>${catOptions}</select>
        <div id="f-appt-wrap" ${req && req.category === 'Appointment assistance' ? '' : 'hidden'}>
          <label for="f-appt" class="label">Which appointment? <span class="optional">(optional)</span></label>
          <select id="f-appt"><option value="">Not linked to an appointment</option>${apptOptions}</select>
        </div>
        <label for="f-text" class="label">What would help?</label>
        <textarea id="f-text" name="text" dir="auto" rows="4" maxlength="${S.MAX_TEXT}"
          placeholder="For example: a lift to the hospital on Thursday morning">${esc(req ? req.text : '')}</textarea>
        <div class="field-foot"><span id="f-hint" class="hint"></span><span class="counter" id="f-count" aria-hidden="true"></span></div>
        <button type="submit" class="btn primary block" id="f-save" disabled aria-describedby="f-hint f-audience">
          ${editId ? 'Save changes' : 'Save request'}</button>
        ${audience}
        <p class="notice">This space is for practical planning. Please don’t enter medical details or urgent requests here.</p>
        <p class="notice emergency">${icon('phone', 18)}<span><strong>In an emergency, call your local emergency number now.</strong></span></p>
      </form>
      ${
        editId
          ? ''
          : `<h2 class="section-title serif">Your requests</h2>
             ${mine.length ? `<div class="stack">${mine.map(requestCard).join('')}</div>` : empty('Requests you save will appear here, with updates from your family.')}`
      }`;

    const mount = (root) => {
      const form = root.querySelector('#help-form');
      const cat = form.querySelector('#f-cat');
      const txt = form.querySelector('#f-text');
      const save = form.querySelector('#f-save');
      const hint = form.querySelector('#f-hint');
      const count = form.querySelector('#f-count');
      const apptWrap = form.querySelector('#f-appt-wrap');
      const appt = form.querySelector('#f-appt');

      const update = () => {
        const hasCat = !!cat.value;
        const hasText = U.visibleLength(txt.value) >= S.MIN_TEXT;
        save.disabled = !(hasCat && hasText);
        hint.textContent =
          hasCat && hasText
            ? ''
            : !hasCat && !hasText
              ? 'To save, choose a type of help and add a few words (at least 3 characters).'
              : !hasCat
                ? 'To save, choose a type of help above.'
                : 'To save, add a few more words (at least 3 characters).';
        count.textContent = `${txt.value.length}/${S.MAX_TEXT}`;
        apptWrap.hidden = cat.value !== 'Appointment assistance';
      };

      form.addEventListener('input', () => {
        form.dataset.dirty = '1';
        update();
      });
      form.addEventListener('change', update);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (save.disabled) return;
        const draft = {
          category: cat.value,
          text: txt.value,
          appointmentId: cat.value === 'Appointment assistance' ? appt.value || null : null,
        };
        if (editId) {
          const r = await busy(save, 'Saving…', () => S.updateRequest(editId, u.id, draft));
          if (!r.ok) {
            toast(
              r.reason === 'locked'
                ? 'This request can’t be edited any more — someone is already helping.'
                : r.reason === 'network'
                  ? NETWORK_ERROR
                  : 'Couldn’t save your changes.'
            );
            if (r.reason === 'network') return; // keep what they typed
          } else {
            toast(r.unchanged ? 'No changes to save.' : 'Changes saved. Your family members can see the update.');
          }
          delete form.dataset.dirty;
          goBack(`#/requests/${editId}`);
          return;
        }
        const r = await busy(save, 'Saving…', () => S.createRequest(u.id, draft));
        if (!r.ok) return toast(r.reason === 'network' ? NETWORK_ERROR : 'Please check the form and try again.');
        toast(
          r.sharedWith
            ? 'Request shared with your family members. It was not sent to a medical service.'
            : 'Request saved. No family members are connected yet, so no one has been notified.'
        );
        delete form.dataset.dirty;
        render();
      });
      update();
    };
    return { html, mount };
  }

  /* -------------------------------------------------------- request detail */

  function historyText(h, u) {
    const actor = h.actorId === u.id ? 'You' : nm(h.actorId);
    return (
      {
        created: `${actor} asked for help`,
        edited: `${actor} edited the request`,
        taken: `${actor} offered to take care of it`,
        done: `${actor} marked it as done`,
        cancelled: `${actor} cancelled the request`,
      }[h.type] || `${actor} updated the request`
    );
  }

  function viewRequestDetail(u, id) {
    const req = S.request(id);
    if (!req || !S.canView(u, req)) {
      return (
        header('Request', { back: '#/requests' }) +
        empty('This request isn’t available. It may have been removed, or you may no longer be linked to this person.')
      );
    }
    const patient = isPatient(u);
    const fam = S.familyOf(req.patientId);
    const famIds = fam.map((f) => f.id);
    const mine = req.assigneeId === u.id;
    const appt = req.appointmentId ? S.appointment(req.appointmentId) : null;
    const msgPatient = `<a class="btn secondary block" href="#/messages/${esc(req.patientId)}?quote=${esc(req.id)}">${icon('chat', 18)}<span>Message ${nm(req.patientId)}</span></a>`;
    const msgHelper = req.assigneeId
      ? `<a class="btn secondary block" href="#/messages/${esc(req.assigneeId)}?quote=${esc(req.id)}">${icon('chat', 18)}<span>Message ${nm(req.assigneeId)}</span></a>`
      : '';

    let banner = '';
    let actions = '';
    switch (req.status) {
      case 'requested':
        if (patient) {
          banner = fam.length
            ? `<div class="banner">${icon('clock')}<span>Waiting for someone to offer help. ${listNames(famIds)} can see this.</span></div>`
            : `<div class="banner warn">${icon('info')}<span>No family members are linked, so no one can see this yet. <a href="#/contacts">Add someone in Family &amp; contacts</a>.</span></div>`;
          actions = `<a class="btn secondary block" href="#/requests/${esc(req.id)}/edit">${icon('edit', 18)}<span>Edit request</span></a>
            <button class="btn ghost danger-text block" data-action="cancel-request" data-id="${esc(req.id)}">Cancel request</button>`;
        } else {
          actions = `<button class="btn primary block" data-action="take" data-id="${esc(req.id)}">${icon('heart', 18)}<span>I’ll take care of it</span></button>${msgPatient}`;
        }
        break;
      case 'in_progress':
        if (patient) {
          banner = `<div class="banner teal">${icon('heart')}<span>${nm(req.assigneeId)} is taking care of this.</span></div>`;
          actions = msgHelper;
        } else if (mine) {
          banner = `<div class="banner teal">${icon('heart')}<span>You’re taking care of this. ${nm(req.patientId)} can see that you’re helping.</span></div>`;
          actions = `<button class="btn primary block" data-action="done" data-id="${esc(req.id)}">${icon('check', 18)}<span>Mark as done</span></button>${msgPatient}`;
        } else {
          banner = `<div class="banner">${icon('info')}<span>${nm(req.assigneeId)} is handling this.</span></div>`;
          actions = msgPatient;
        }
        break;
      case 'done':
        banner = `<div class="banner green">${icon('check')}<span>${
          req.assigneeId ? `${mine ? 'You' : nm(req.assigneeId)} took care of this.` : 'This request is done.'
        }</span></div>`;
        actions = patient ? msgHelper : msgPatient;
        break;
      case 'cancelled':
        banner = `<div class="banner muted-banner">${icon('info')}<span>${
          patient ? 'You cancelled this request.' : `${nm(req.patientId)} cancelled this request. No action needed.`
        }</span></div>`;
        break;
    }

    const history = req.history
      .map(
        (h) => `<li class="tl-item tl-${esc(h.type)}"><span class="tl-dot" aria-hidden="true"></span>
          <div><div class="tl-text">${historyText(h, u)}</div><div class="tl-time">${esc(U.fmtDateTime(h.at))} · ${timeEl(h.at)}</div></div></li>`
      )
      .join('');

    return (
      header(patient ? 'Your request' : 'Help request', { back: '#/requests' }) +
      `<article class="card detail">
        <div class="detail-head">${avatar(req.patientId)}
          <div class="row-main"><div class="detail-name">${nm(req.patientId)}${patient ? ' <span class="muted">(you)</span>' : ''}</div>
          <div class="detail-cat">${esc(req.category)}</div></div>${chip(req)}</div>
        <p class="detail-text" dir="auto">${esc(req.text)}</p>
        ${appt ? `<p class="appt-ref">${icon('calendar', 16)}<span><span dir="auto">${esc(appt.title)}</span> · ${esc(U.fmtDateTime(appt.at))}</span></p>` : ''}
        <dl class="meta">
          <div><dt>Asked</dt><dd>${esc(U.fmtDateTime(req.createdAt))} (${timeEl(req.createdAt)})</dd></div>
          <div><dt>Status</dt><dd>${esc(S.STATUS_LABEL[req.status])}</dd></div>
          ${req.assigneeId ? `<div><dt>Helper</dt><dd>${nm(req.assigneeId)}</dd></div>` : ''}
          <div><dt>Shared with</dt><dd>${fam.length ? listNames(famIds) : 'No one yet'}</dd></div>
          ${req.updatedAt !== req.createdAt ? `<div><dt>Last update</dt><dd>${timeEl(req.updatedAt)}</dd></div>` : ''}
        </dl>
      </article>
      ${banner}
      ${actions ? `<div class="actions">${actions}</div>` : ''}
      <h2 class="section-title serif">Activity</h2>
      <ol class="timeline">${history}</ol>`
    );
  }

  /* ---------------------------------------------------------- request list */

  function viewRequests(u) {
    const all = S.requestsFor(u);
    const open = all.filter(OPEN);
    const closed = all.filter((r) => !OPEN(r));
    const patient = isPatient(u);
    const p = patient ? null : S.patientsOf(u.id)[0];
    const intro = patient
      ? '<a class="btn primary block" href="#/help">' + icon('plus', 18) + '<span>New request</span></a>'
      : p
        ? `<p class="lead">Requests from ${nm(p.id)}. Tap one to see the details and offer help.</p>`
        : '<p class="lead">You’re not linked to anyone yet.</p>';
    return (
      header('Help requests', { back: '#/more' }) +
      intro +
      `<h2 class="section-title serif">Open</h2>
      ${open.length ? `<div class="stack">${open.map(requestCard).join('')}</div>` : empty('No open requests.')}
      ${closed.length ? `<h2 class="section-title serif">Done &amp; cancelled</h2><div class="stack">${closed.map(requestCard).join('')}</div>` : ''}`
    );
  }

  /* -------------------------------------------------------------- messages */

  function contactsFor(u) {
    return isPatient(u) ? S.familyOf(u.id) : S.patientsOf(u.id);
  }

  function viewMessages(u) {
    const people = contactsFor(u);
    const unreadFrom = new Set(
      S.notificationsFor(u.id)
        .filter((n) => n.type === 'message' && !n.read)
        .map((n) => n.actorId)
    );
    const rows = people
      .map((p) => {
        const t = S.thread(u.id, p.id);
        const last = t[t.length - 1];
        const unread = unreadFrom.has(p.id);
        return `<li><a class="card menu-row ${unread ? 'unread' : ''}" href="#/messages/${esc(p.id)}">
          ${avatar(p.id)}
          <span class="row-main"><span class="row-title">${nm(p.id)}${p.relation ? ` <span class="muted">· ${esc(p.relation)}</span>` : ''}</span>
          <span class="row-sub" dir="auto">${last ? esc(U.excerpt(last.text, 60)) : 'No messages yet'}</span></span>
          ${last ? `<span class="row-time">${timeEl(last.createdAt)}</span>` : ''}
          ${unread ? '<span class="dot" aria-label="unread"></span>' : ''}</a></li>`;
      })
      .join('');
    return (
      header('Messages') +
      (people.length
        ? `<ul class="stack plain">${rows}</ul>`
        : empty(
            isPatient(u)
              ? 'Add family members in <a href="#/contacts">Family &amp; contacts</a> to message them here.'
              : 'You’re not linked to anyone yet.'
          ))
    );
  }

  function viewThread(u, otherId, query) {
    const other = S.user(otherId);
    const allowed = other && contactsFor(u).some((p) => p.id === otherId);
    if (!allowed) return header('Messages', { back: '#/messages' }) + empty('This conversation isn’t available.');

    const quoteId = query.get('quote');
    const quoteReq = quoteId ? S.request(quoteId) : null;
    const quote = quoteReq && S.canView(u, quoteReq) ? quoteReq : null;
    const msgs = S.thread(u.id, otherId);

    const quoteBlock = (q, asLink = true) => {
      const inner = `<span class="quote-cat">${esc(q.category)}</span><span class="quote-text" dir="auto">${esc(q.excerpt)}</span>`;
      return asLink ? `<a class="quote" href="#/requests/${esc(q.requestId)}">${inner}</a>` : `<div class="quote">${inner}</div>`;
    };

    const html =
      header(`${nm(otherId)}${other.relation ? ` <span class="topbar-sub">${esc(other.relation)}</span>` : ''}`, { back: '#/messages' }) +
      `<ol class="thread" aria-live="polite">
        ${
          msgs.length
            ? msgs
                .map(
                  (m) => `<li class="msg ${m.fromId === u.id ? 'mine' : 'theirs'}">
              ${m.quote ? quoteBlock(m.quote) : ''}<p dir="auto">${esc(m.text)}</p>
              <span class="msg-time">${m.fromId === u.id ? 'You' : nm(m.fromId)} · ${esc(U.fmtTime(m.createdAt))}</span></li>`
                )
                .join('')
            : `<li class="thread-empty">Start the conversation with ${nm(otherId)}.</li>`
        }
      </ol>
      <form class="composer" id="composer">
        ${
          quote
            ? `<div class="quote-preview">${quoteBlock({ requestId: quote.id, category: quote.category, excerpt: U.excerpt(quote.text, 80) }, false)}
               <button type="button" class="icon-btn small" id="q-remove" aria-label="Remove quoted request">${icon('x', 18)}</button></div>`
            : ''
        }
        <div class="composer-row">
          <label class="sr-only" for="m-text">Message to ${esc(other.name)}</label>
          <textarea id="m-text" dir="auto" rows="1" maxlength="1000" placeholder="${quote ? 'Write a message about this request…' : 'Write a message…'}"></textarea>
          <button class="send-btn" id="m-send" type="submit" disabled aria-label="Send message">${icon('send', 20)}</button>
        </div>
      </form>`;

    const mount = (root) => {
      S.markThreadRead(u.id, otherId);
      refreshBell();
      const form = root.querySelector('#composer');
      const txt = form.querySelector('#m-text');
      const send = form.querySelector('#m-send');
      let quoteRequestId = quote ? quote.id : null;
      const autosize = () => {
        txt.style.height = 'auto';
        txt.style.height = `${Math.min(txt.scrollHeight, 140)}px`;
      };
      txt.addEventListener('input', () => {
        send.disabled = !txt.value.trim();
        form.dataset.dirty = txt.value.trim() ? '1' : '';
        autosize();
      });
      txt.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit();
      });
      const removeBtn = form.querySelector('#q-remove');
      if (removeBtn) {
        removeBtn.onclick = () => {
          quoteRequestId = null;
          form.querySelector('.quote-preview').remove();
          txt.placeholder = 'Write a message…';
          history.replaceState(null, '', `#/messages/${otherId}`);
          txt.focus();
        };
      }
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!txt.value.trim() || send.dataset.sending) return;
        send.dataset.sending = '1';
        send.disabled = true;
        const r = await S.sendMessage(u.id, otherId, txt.value, quoteRequestId);
        delete send.dataset.sending;
        if (!r.ok) {
          send.disabled = false;
          toast(NETWORK_ERROR); // keep the text so nothing is lost
          return;
        }
        history.replaceState(null, '', `#/messages/${otherId}`);
        delete form.dataset.dirty;
        render();
        const next = view.querySelector('#m-text');
        if (next) next.focus();
      });
      window.scrollTo(0, document.body.scrollHeight);
      if (quote) txt.focus({ preventScroll: true });
    };
    return { html, mount };
  }

  /* -------------------------------------------------------------- calendar */

  function viewCalendar(u) {
    const patient = isPatient(u);
    const p = patient ? u : S.patientsOf(u.id)[0];
    if (!p) return header('Calendar') + empty('You’re not linked to anyone yet.');
    const appts = S.appointmentsFor(p.id);
    const list = appts.length ? `<ul class="stack plain">${appts.map(apptRow).join('')}</ul>` : empty('Nothing scheduled yet.');
    if (!patient) return header(`${possessive(p.id)} calendar`) + list;

    const html =
      header('Appointments') +
      list +
      `<p class="muted small-note">Need a lift or company at an appointment? <a href="#/help">Request help</a>.</p>
      <details class="card add-appt">
        <summary>${icon('plus', 18)} Add an appointment</summary>
        <form id="appt-form" novalidate>
          <label class="label" for="a-title">What is it?</label>
          <input id="a-title" type="text" dir="auto" maxlength="80" placeholder="For example: Follow-up visit" />
          <div class="two-col">
            <div><label class="label" for="a-date">Date</label><input id="a-date" type="date" /></div>
            <div><label class="label" for="a-time">Time</label><input id="a-time" type="time" /></div>
          </div>
          <button class="btn primary block" id="a-save" type="submit" disabled>Add appointment</button>
        </form>
      </details>`;
    const mount = (root) => {
      const form = root.querySelector('#appt-form');
      const [title, date, time, save] = ['#a-title', '#a-date', '#a-time', '#a-save'].map((s) => form.querySelector(s));
      form.addEventListener('input', () => {
        form.dataset.dirty = '1';
        save.disabled = !(U.visibleLength(title.value) >= 2 && date.value && time.value);
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (save.disabled) return;
        const r = await busy(save, 'Adding…', () =>
          S.addAppointment(u.id, { title: title.value, at: new Date(`${date.value}T${time.value}`).toISOString() })
        );
        if (!r.ok) return toast(NETWORK_ERROR);
        delete form.dataset.dirty;
        toast('Appointment added.');
        render();
      });
    };
    return { html, mount };
  }

  /* ------------------------------------------------------------------ more */

  function viewMore(u) {
    const patient = isPatient(u);
    const p = patient ? null : S.patientsOf(u.id)[0];
    return (
      header('More') +
      `<ul class="stack plain">
        ${menuRow('#/profile', 'user', 'My profile', patient ? 'Your details' : 'Your details and who you’re viewing as')}
        ${menuRow('#/requests', 'list', 'Help requests', patient ? 'Your requests and their status' : p ? `${possessive(p.id)} requests` : '')}
        ${menuRow('#/contacts', 'people', 'Family &amp; contacts', patient ? 'Who can see your requests' : p ? `${possessive(p.id)} family` : '')}
        ${menuRow('#/resources', 'book', 'Health Resources', 'Trusted places to turn')}
      </ul>
      <p class="notice boxed">${icon('info', 18)}<span>This space is for practical planning. Please don’t enter medical details or urgent requests here.</span></p>`
    );
  }

  function viewProfile(u) {
    const patient = isPatient(u);
    return (
      header('My profile', { back: '#/more' }) +
      `<section class="card profile">${avatar(u.id)}
        <div><div class="detail-name">${nm(u.id)}</div><div class="muted">${patient ? 'Patient' : `Family Member${u.relation ? ` · ${esc(u.relation)}` : ''}`}</div></div>
      </section>
      <div class="actions">
        <button class="btn secondary block" data-action="sign-out">Sign out</button>
      </div>`
    );
  }

  async function shareCode(code) {
    const text = `Join me on CancerCompass so you can see when I need a hand. My invite code is ${code}. ${location.origin}${location.pathname}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'CancerCompass invite', text });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast('Invite copied. Paste it into a message to your family.');
    } catch (e) {
      toast(`Your invite code is ${code}.`);
    }
  }

  function viewContacts(u) {
    if (!isPatient(u)) {
      const p = S.patientsOf(u.id)[0];
      if (!p) {
        return (
          header('Family &amp; contacts', { back: '#/more' }) +
          empty('You’re not connected to anyone yet.') +
          '<div class="actions"><a class="btn primary block" href="#/join">Enter an invite code</a></div>'
        );
      }
      const others = S.familyOf(p.id);
      return (
        header('Family &amp; contacts', { back: '#/more' }) +
        `<ul class="stack plain">
          <li class="card row">${avatar(p.id)}<span class="row-main"><span class="row-title">${nm(p.id)}</span><span class="row-sub">Patient</span></span></li>
          ${others
            .map(
              (f) => `<li class="card row">${avatar(f.id)}<span class="row-main"><span class="row-title">${nm(f.id)}${f.id === u.id ? ' <span class="muted">(you)</span>' : ''}</span>
              <span class="row-sub">${esc(f.relation || 'Family')}</span></span></li>`
            )
            .join('')}
        </ul><p class="notice">Only ${nm(p.id)} can change who is in this list.</p>`
      );
    }
    const linked = S.familyOf(u.id);
    const code = u.inviteCode || '';
    const pretty = code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code;
    return (
      header('Family &amp; contacts', { back: '#/more' }) +
      `<p class="lead">The people listed here can see your help requests and offer to take care of them.</p>
      ${
        linked.length
          ? `<ul class="stack plain">${linked
              .map(
                (f) => `<li class="card row">${avatar(f.id)}<span class="row-main"><span class="row-title">${nm(f.id)}</span>
              <span class="row-sub">${esc(f.relation || 'Family')}</span></span>
              <button class="btn ghost danger-text compact" data-action="unlink" data-id="${esc(f.id)}">Remove</button></li>`
              )
              .join('')}</ul>`
          : empty('No one is connected yet. Share your invite code below so your family can see your requests.')
      }
      <h2 class="section-title serif">Invite your family</h2>
      <section class="card invite">
        <p>Send this code to the people you want to help you. They create an account, choose “family member”, and enter it.</p>
        <p class="invite-code" aria-label="Invite code ${esc(code.split('').join(' '))}">${esc(pretty)}</p>
        <button class="btn primary block" data-action="share-code" data-code="${esc(code)}">${icon('send', 18)}<span>Share invite</span></button>
        <button class="btn ghost block" data-action="new-code">Make a new code</button>
        <p class="notice">A new code stops the old one from working. People already connected stay connected.</p>
      </section>`
    );
  }

  function viewResources() {
    const items = [
      ['Questions about treatment or symptoms', 'Your care team is the right place for medical questions. Keep their number somewhere easy to find.'],
      ['Practical and financial support', 'Hospital social workers can often point you to local transport schemes, grants and support groups.'],
      ['Looking after yourself', 'Caring and being cared for are both tiring. Rest, short breaks and asking for help are part of doing it well.'],
      ['In an emergency', 'Call your local emergency number right away. Messages and requests in CancerCompass are not monitored.'],
    ];
    return (
      header('Health Resources', { back: '#/more' }) +
      `<ul class="stack plain">${items
        .map(([t, b]) => `<li class="card"><h2 class="serif card-title">${t}</h2><p class="card-body">${b}</p></li>`)
        .join('')}</ul>`
    );
  }

  /* ================================================================ router */

  const ROUTES = [
    { re: /^\/start$/, view: viewStart, noTab: true, public: true },
    { re: /^\/signup$/, view: viewSignup, noTab: true, public: true },
    { re: /^\/signin$/, view: viewSignin, noTab: true, public: true },
    { re: /^\/join$/, view: viewJoin, tab: 'more' },
    { re: /^\/home$/, view: viewHome, tab: 'home' },
    { re: /^\/notifications$/, view: viewNotifications, tab: 'home' },
    { re: /^\/help$/, view: (u) => viewHelpForm(u, null), tab: 'home' },
    { re: /^\/requests$/, view: viewRequests, tab: 'more' },
    { re: /^\/requests\/([\w-]+)$/, view: viewRequestDetail, tab: 'more' },
    { re: /^\/requests\/([\w-]+)\/edit$/, view: viewHelpForm, tab: 'more' },
    { re: /^\/calendar$/, view: viewCalendar, tab: 'calendar' },
    { re: /^\/messages$/, view: viewMessages, tab: 'messages' },
    { re: /^\/messages\/([\w-]+)$/, view: viewThread, tab: 'messages' },
    { re: /^\/more$/, view: viewMore, tab: 'more' },
    { re: /^\/profile$/, view: viewProfile, tab: 'more' },
    { re: /^\/contacts$/, view: viewContacts, tab: 'more' },
    { re: /^\/resources$/, view: viewResources, tab: 'more' },
  ];

  const TABS = [
    ['home', '#/home', 'home', 'Home'],
    ['calendar', '#/calendar', 'calendar', 'Calendar'],
    ['messages', '#/messages', 'chat', 'Messages'],
    ['more', '#/more', 'menu', 'More'],
  ];

  let lastPath = null;
  let depth = 0; // in-app navigation depth, so Back never leaves the app
  let goingBack = false;
  let replacing = false;

  function parseHash() {
    const raw = location.hash.replace(/^#/, '') || '/home';
    const [path, qs] = raw.split('?');
    return { path, query: new URLSearchParams(qs || '') };
  }

  function go(hash, { replace = false } = {}) {
    if (location.hash === hash) return render();
    if (replace) {
      replacing = true;
      location.replace(hash);
    } else location.hash = hash;
  }

  function goBack(fallback) {
    if (depth > 0) {
      goingBack = true;
      history.back();
    } else go(fallback, { replace: true });
  }

  function refreshBell() {
    document.querySelectorAll('[data-bell]').forEach((el) => (el.outerHTML = bell()));
  }

  /** A whole-screen view shown outside the normal routes (loading, offline, setup). */
  function showPlain(out) {
    const v = typeof out === 'string' ? { html: out } : out;
    document.body.className = 'theme-start';
    view.innerHTML = v.html;
    tabbar.hidden = true;
    lastPath = null;
    if (v.mount) v.mount(view);
  }

  function render() {
    const { path, query } = parseHash();
    const st = S.state();
    if (st === 'not_configured') return showPlain(viewNotConfigured());
    if (st === 'loading') return showPlain(viewLoading());
    if (st === 'offline') return showPlain(viewOffline());
    if (st === 'needs_profile') return showPlain(viewFinishProfile());

    const u = st === 'ready' ? me() : null;
    const route = ROUTES.find((r) => r.re.test(path));
    if (!u) {
      if (!route || !route.public) return go('#/start', { replace: true });
    } else if (!route || route.public) {
      depth = 0;
      return go('#/home', { replace: true });
    }

    const params = path.match(route.re).slice(1);
    const out = route.view(u, ...params, query);
    const v = typeof out === 'string' ? { html: out } : out;
    if (v.redirect) return go(v.redirect, { replace: true });

    document.body.className = u ? `theme-${u.role}` : 'theme-start';
    view.innerHTML = v.html;
    tabbar.hidden = !!route.noTab;
    if (!route.noTab) {
      tabbar.innerHTML = TABS.map(
        ([key, href, ic, label]) =>
          `<a href="${href}" class="tab ${key === route.tab ? 'active' : ''}" ${key === route.tab ? 'aria-current="page"' : ''}>
            <span class="tab-ic">${icon(ic, 22)}</span><span>${label}</span></a>`
      ).join('');
    }
    const changed = path !== lastPath;
    lastPath = path;
    if (changed) {
      window.scrollTo(0, 0);
      const h1 = view.querySelector('h1');
      if (h1) h1.focus({ preventScroll: true }); // announce the new screen to screen readers
    }
    if (v.mount) v.mount(view);
  }

  window.addEventListener('hashchange', () => {
    if (goingBack) {
      goingBack = false;
      depth = Math.max(0, depth - 1);
    } else if (replacing) {
      replacing = false;
    } else depth++;
    render();
  });

  /* ============================================================== actions */

  const actions = {
    back: (el) => goBack(el.dataset.fallback || '#/home'),

    'open-notif': (el) => {
      const n = S.markRead(el.dataset.id, me().id);
      if (!n) return render();
      if (n.type === 'message') go(`#/messages/${n.actorId}`);
      else go(`#/requests/${n.requestId}`);
    },

    'mark-all-read': () => {
      S.markAllRead(me().id);
      render();
    },

    take: async (el) => {
      if (el.disabled) return;
      const r = await busy(el, 'Saving…', () => S.takeRequest(el.dataset.id));
      const req = r.request || {};
      if (r.ok) toast(`Thank you. ${nameText(req.patientId)} will see that you’re taking care of it.`);
      else if (r.reason === 'network') toast(NETWORK_ERROR);
      else if (r.reason === 'in_progress') toast(`${nameText(r.assignee_id || req.assigneeId)} is already handling this.`);
      else toast('This request is no longer open.');
      render();
    },

    done: async (el) => {
      if (el.disabled) return;
      const r = await busy(el, 'Saving…', () => S.completeRequest(el.dataset.id));
      const req = r.request || {};
      if (r.ok) toast(`Marked as done. ${nameText(req.patientId)} will see it’s taken care of.`);
      else toast(r.reason === 'network' ? NETWORK_ERROR : 'Only the person handling this can mark it as done.');
      render();
    },

    'cancel-request': async (el) => {
      const ok = await confirmDialog({
        title: 'Cancel this request?',
        body: 'Your family members will see that it’s no longer needed.',
        confirm: 'Cancel request',
        cancel: 'Keep it',
        danger: true,
      });
      if (!ok) return;
      const r = await S.cancelRequest(el.dataset.id);
      if (r.ok) toast('Request cancelled.');
      else if (r.reason === 'network') toast(NETWORK_ERROR);
      else toast('Someone is already helping with this, so it can’t be cancelled here. Send them a message instead.');
      render();
    },

    unlink: async (el) => {
      const id = el.dataset.id;
      const ok = await confirmDialog({
        title: `Remove ${esc(nameText(id))}?`,
        body: `${esc(nameText(id))} will no longer see your help requests or be able to respond to them.`,
        confirm: 'Remove',
        cancel: 'Keep',
        danger: true,
      });
      if (!ok) return;
      const who = nameText(id);
      const r = await S.unlinkFamily(me().id, id);
      toast(r.ok ? `${who} has been removed. To reconnect, share a new invite code with them.` : NETWORK_ERROR);
      render();
    },

    'share-code': (el) => shareCode(el.dataset.code),

    'new-code': async (el) => {
      const ok = await confirmDialog({
        title: 'Make a new invite code?',
        body: 'The old code will stop working. People already connected to you stay connected.',
        confirm: 'Make new code',
        cancel: 'Keep this code',
      });
      if (!ok) return;
      const r = await S.newInviteCode();
      toast(r.ok ? 'Your new invite code is ready.' : NETWORK_ERROR);
      render();
    },

    retry: (el) => busy(el, 'Trying again…', () => S.refresh()).then(render),

    'sign-out': async () => {
      const ok = await confirmDialog({
        title: 'Sign out?',
        body: 'You’ll need your email and password to sign in again on this device.',
        confirm: 'Sign out',
        cancel: 'Stay signed in',
      });
      if (!ok) return;
      await S.signOut();
      depth = 0;
      go('#/start', { replace: true });
    },

    'sign-out-now': async () => {
      await S.signOut();
      depth = 0;
      go('#/start', { replace: true });
    },
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || !actions[el.dataset.action]) return;
    e.preventDefault();
    actions[el.dataset.action](el, e);
  });

  /* ======================================================= live updates */

  // Someone else changed the data (e.g. Rawda took Karim's request on her phone): redraw,
  // unless this screen is in the middle of typing, in which case only the bell updates.
  let lastState = S.state();
  S.onExternalChange(() => {
    const st = S.state();
    const stateChanged = st !== lastState;
    lastState = st;
    const typing = view.querySelector('[data-dirty="1"]');
    if (!stateChanged && st === 'ready' && typing) refreshBell();
    else if (!stateChanged && st === 'signed_out' && view.querySelector('form')) return; // keep a half-filled sign-in form
    else render();
  });

  // iOS/Android app: dark status-bar text on the app's light background, even in dark mode.
  if (S.isNativeApp) {
    const bars = window.Capacitor.Plugins && window.Capacitor.Plugins.SystemBars;
    if (bars && bars.setStyle) bars.setStyle({ style: 'LIGHT' }).catch(() => {});
  }

  // Website (not the iOS/Android app): keep the files on the device so it opens offline.
  if (!S.isNativeApp && 'serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  setInterval(() => {
    document.querySelectorAll('[data-rel]').forEach((el) => (el.textContent = U.relTime(el.dataset.rel)));
  }, 30000);

  render();
})();
