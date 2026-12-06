/*
 * CancerCompass — data store, shared through Supabase.
 *
 * Every family member's phone reads the same online database. The rules (only one taker,
 * only the patient edits, who sees what) are enforced by the database itself: see
 * supabase/schema.sql. Changes go through database functions; this file mirrors the
 * signed-in person's circle in memory so screens can read it instantly, refreshes it when
 * the database reports a change (live updates), and keeps a copy on the device so the app
 * opens with the last known data when offline.
 */
window.CC = window.CC || {};

CC.store = (() => {
  const { visibleLength } = CC.util;

  const CATEGORIES = ['Transportation', 'Appointment assistance', 'Financial assistance', 'Other help'];
  const STATUS_LABEL = { requested: 'Requested', in_progress: 'In progress', done: 'Done', cancelled: 'Cancelled' };
  const MIN_TEXT = 3;
  const MAX_TEXT = 500;
  const MIN_PASSWORD = 8;
  const CACHE_PREFIX = 'cancercompass.cache.';

  const isNativeApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const cfg = window.CC_CONFIG || {};
  const configured = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const sb = configured
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'cancercompass.auth' },
      })
    : null;

  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());

  let session = null;
  let state = configured ? 'loading' : 'not_configured'; // loading | signed_out | needs_profile | ready | not_configured
  let creatingProfile = false;
  let data = empty();
  let channel = null;

  function empty() {
    return { users: [], links: [], appointments: [], requests: [], notifications: [], messages: [] };
  }

  /* ------------------------------------------------------------- mapping */

  const mapUser = (p) => ({ id: p.id, name: p.name, role: p.role, relation: p.relation || '', inviteCode: p.invite_code || null });

  function build(rows) {
    const history = new Map();
    for (const h of rows.history) {
      if (!history.has(h.request_id)) history.set(h.request_id, []);
      history.get(h.request_id).push({ at: h.at, type: h.type, actorId: h.actor_id });
    }
    return {
      users: rows.profiles.map(mapUser),
      links: rows.links.map((l) => ({ patientId: l.patient_id, familyId: l.family_id })),
      appointments: rows.appointments.map((a) => ({ id: a.id, patientId: a.patient_id, title: a.title, at: a.at })),
      requests: rows.requests.map((r) => ({
        id: r.id,
        patientId: r.patient_id,
        category: r.category,
        text: r.text,
        status: r.status,
        assigneeId: r.assignee_id,
        appointmentId: r.appointment_id,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        history: history.get(r.id) || [],
      })),
      notifications: rows.notifications.map((n) => ({
        id: n.id,
        recipientId: n.recipient_id,
        type: n.type,
        actorId: n.actor_id,
        requestId: n.request_id,
        patientId: n.patient_id,
        category: n.category,
        excerpt: n.excerpt,
        createdAt: n.created_at,
        read: n.read,
      })),
      messages: rows.messages.map((m) => ({
        id: m.id,
        fromId: m.from_id,
        toId: m.to_id,
        text: m.text,
        quote: m.quote_request_id || m.quote_category
          ? { requestId: m.quote_request_id, category: m.quote_category, excerpt: m.quote_excerpt || '' }
          : null,
        createdAt: m.created_at,
      })),
    };
  }

  /* ------------------------------------------------------------- loading */

  const uidNow = () => (session ? session.user.id : null);
  const cacheKey = () => CACHE_PREFIX + uidNow();

  function loadCache() {
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey()) || 'null');
      if (cached && cached.users) data = cached;
    } catch (e) {
      /* ignore damaged cache */
    }
  }

  async function refresh() {
    if (!session) return;
    const q = (table, order, asc = true, limit = 1000) => sb.from(table).select('*').order(order, { ascending: asc }).limit(limit);
    const results = await Promise.all([
      q('profiles', 'created_at'),
      q('links', 'created_at'),
      q('appointments', 'at'),
      q('requests', 'created_at', false, 500),
      q('request_history', 'at', true, 3000),
      q('notifications', 'created_at', false, 300),
      q('messages', 'created_at', true, 2000),
    ]);
    const failed = results.find((r) => r.error);
    if (failed) throw failed.error;
    const [profiles, links, appointments, requests, history, notifications, messages] = results.map((r) => r.data);
    data = build({ profiles, links, appointments, requests, history, notifications, messages });
    try {
      localStorage.setItem(cacheKey(), JSON.stringify(data));
    } catch (e) {
      /* storage full: fine, it's only a cache */
    }
    if (!creatingProfile) state = currentUser() ? 'ready' : 'needs_profile';
    emit();
  }

  let refreshTimer = null;
  function scheduleRefresh(delay = 250) {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => refresh().catch(() => {}), delay);
  }

  function subscribe() {
    unsubscribe();
    channel = sb
      .channel(`cc-${uidNow()}`)
      .on('postgres_changes', { event: '*', schema: 'public' }, () => scheduleRefresh())
      .subscribe();
  }

  function unsubscribe() {
    if (channel) sb.removeChannel(channel);
    channel = null;
  }

  async function applySession(next) {
    const prevUid = uidNow();
    session = next;
    if (!next) {
      unsubscribe();
      data = empty();
      state = 'signed_out';
      emit();
      return;
    }
    if (prevUid !== next.user.id) {
      data = empty();
      loadCache();
      if (!creatingProfile) {
        state = currentUser() ? 'ready' : 'loading';
        emit();
      }
    }
    if (!channel) subscribe();
    try {
      await refresh();
    } catch (e) {
      // Offline with no cached data yet: show the sign-in screen's connection message.
      if (state === 'loading') {
        state = 'offline';
        emit();
      }
    }
  }

  if (sb) {
    // Supabase advises not to await its own calls inside this callback, so defer.
    sb.auth.onAuthStateChange((event, next) => {
      if (event === 'TOKEN_REFRESHED' && next && uidNow() === next.user.id) {
        session = next;
        return;
      }
      setTimeout(() => applySession(next), 0);
    });
    window.addEventListener('online', () => scheduleRefresh(0));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') scheduleRefresh(0);
    });
  }

  /* ------------------------------------------------------- account & auth */

  function authReason(error) {
    const msg = String((error && error.message) || '').toLowerCase();
    if (msg.includes('invalid login')) return 'wrong_login';
    if (msg.includes('already registered') || msg.includes('already been registered')) return 'email_taken';
    if (msg.includes('password')) return 'weak_password';
    if (msg.includes('email') && msg.includes('confirm')) return 'confirm_email';
    if (msg.includes('valid email') || msg.includes('invalid email') || msg.includes('email address')) return 'bad_email';
    if (msg.includes('fetch') || msg.includes('network')) return 'network';
    return 'unknown';
  }

  async function createProfile({ name, role, relation }) {
    const { error } = await sb.rpc('create_profile', { p_name: name.trim(), p_role: role, p_relation: (relation || '').trim() });
    if (error) return { ok: false, reason: 'network' };
    creatingProfile = false;
    await refresh().catch(() => {});
    return { ok: true };
  }

  async function signUp({ name, email, password, role, relation }) {
    creatingProfile = true;
    try {
      const { data: d, error } = await sb.auth.signUp({ email: email.trim(), password });
      if (error) return { ok: false, reason: authReason(error) };
      if (!d.session) return { ok: false, reason: 'confirm_email' };
      session = d.session;
      return await createProfile({ name, role, relation });
    } catch (e) {
      return { ok: false, reason: 'network' };
    } finally {
      creatingProfile = false;
      if (session) state = currentUser() ? 'ready' : 'needs_profile';
      emit();
    }
  }

  async function signIn(email, password) {
    try {
      const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      return error ? { ok: false, reason: authReason(error) } : { ok: true };
    } catch (e) {
      return { ok: false, reason: 'network' };
    }
  }

  async function signOut() {
    try {
      localStorage.removeItem(cacheKey());
    } catch (e) {
      /* ignore */
    }
    await sb.auth.signOut().catch(() => {});
    await applySession(null);
  }

  /* ---------------------------------------------------------------- queries */

  const user = (id) => data.users.find((u) => u.id === id) || null;
  const currentUser = () => (session ? user(session.user.id) : null);
  const isLinked = (patientId, familyId) => data.links.some((l) => l.patientId === patientId && l.familyId === familyId);
  const familyOf = (patientId) =>
    data.links.filter((l) => l.patientId === patientId).map((l) => user(l.familyId)).filter(Boolean);
  const patientsOf = (familyId) =>
    data.links.filter((l) => l.familyId === familyId).map((l) => user(l.patientId)).filter(Boolean);

  const request = (id) => data.requests.find((r) => r.id === id) || null;

  function canView(viewer, req) {
    if (!viewer || !req) return false;
    return viewer.role === 'patient' ? req.patientId === viewer.id : isLinked(req.patientId, viewer.id);
  }

  const requestsFor = (viewer) =>
    viewer ? data.requests.filter((r) => canView(viewer, r)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : [];

  const notificationsFor = (userId) =>
    data.notifications.filter((n) => n.recipientId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unreadCount = (userId) => data.notifications.filter((n) => n.recipientId === userId && !n.read).length;

  const appointment = (id) => data.appointments.find((a) => a.id === id) || null;
  function appointmentsFor(patientId, upcomingOnly = true) {
    const cutoff = Date.now() - 60 * 60 * 1000;
    return data.appointments
      .filter((a) => a.patientId === patientId && (!upcomingOnly || new Date(a.at) >= cutoff))
      .sort((a, b) => a.at.localeCompare(b.at));
  }

  const thread = (a, b) =>
    data.messages
      .filter((m) => (m.fromId === a && m.toId === b) || (m.fromId === b && m.toId === a))
      .sort((x, y) => x.createdAt.localeCompare(y.createdAt));

  /* ---------------------------------------------------------------- changes */

  function validateDraft({ category, text }) {
    if (!CATEGORIES.includes(category)) return { ok: false, reason: 'category' };
    if (visibleLength(text) < MIN_TEXT) return { ok: false, reason: 'text' };
    if (String(text).length > MAX_TEXT) return { ok: false, reason: 'too_long' };
    return { ok: true };
  }

  /** Calls a database function; network or permission failures come back as { ok: false, reason: 'network' }. */
  async function call(fn, args) {
    try {
      const { data: out, error } = await sb.rpc(fn, args);
      if (error) return { ok: false, reason: 'network', error };
      await refresh().catch(() => {});
      return out && typeof out === 'object' ? out : { ok: true, value: out };
    } catch (e) {
      return { ok: false, reason: 'network' };
    }
  }

  async function createRequest(patientId, draft) {
    const v = validateDraft(draft);
    if (!v.ok) return v;
    const r = await call('create_request', {
      p_category: draft.category,
      p_text: draft.text,
      p_appointment: draft.appointmentId || null,
    });
    return r.ok ? { ok: true, request: request(r.id), sharedWith: r.shared_with } : r;
  }

  async function updateRequest(id, actorId, draft) {
    const v = validateDraft(draft);
    if (!v.ok) return v;
    const r = await call('update_request', {
      p_id: id,
      p_category: draft.category,
      p_text: draft.text,
      p_appointment: draft.appointmentId || null,
    });
    return { ...r, request: request(id) };
  }

  const cancelRequest = async (id) => ({ ...(await call('cancel_request', { p_id: id })), request: request(id) });
  const takeRequest = async (id) => ({ ...(await call('take_request', { p_id: id })), request: request(id) });
  const completeRequest = async (id) => ({ ...(await call('complete_request', { p_id: id })), request: request(id) });

  /** Marks read on screen at once; the database catches up in the background. */
  function markRead(notificationId, userId) {
    const n = data.notifications.find((x) => x.id === notificationId && x.recipientId === userId);
    if (!n) return null;
    if (!n.read) {
      n.read = true;
      sb.rpc('mark_read', { p_id: notificationId }).then(() => {}, () => {});
    }
    return n;
  }

  function markAllRead(userId) {
    data.notifications.forEach((n) => n.recipientId === userId && (n.read = true));
    sb.rpc('mark_all_read').then(() => {}, () => {});
  }

  function markThreadRead(userId, otherId) {
    let changed = false;
    data.notifications.forEach((n) => {
      if (n.recipientId === userId && n.type === 'message' && n.actorId === otherId && !n.read) {
        n.read = true;
        changed = true;
      }
    });
    if (changed) sb.rpc('mark_thread_read', { p_other: otherId }).then(() => {}, () => {});
  }

  const sendMessage = (fromId, toId, text, quoteRequestId) =>
    call('send_message', { p_to: toId, p_text: text, p_quote: quoteRequestId || null });

  const addAppointment = (patientId, { title, at }) => call('add_appointment', { p_title: title, p_at: at });

  const unlinkFamily = (patientId, familyId) => call('remove_family', { p_family: familyId });

  async function joinWithCode(code) {
    const r = await call('join_with_code', { p_code: code });
    if (!r.ok) return r;
    return r.value ? { ok: true, patientName: r.value } : { ok: false, reason: 'wrong_code' };
  }

  async function newInviteCode() {
    const r = await call('new_invite_code', {});
    return r.ok ? { ok: true, code: r.value } : r;
  }

  const onExternalChange = (fn) => listeners.add(fn);

  return {
    CATEGORIES,
    STATUS_LABEL,
    MIN_TEXT,
    MAX_TEXT,
    MIN_PASSWORD,
    isNativeApp,
    state: () => state,
    hasSession: () => !!session,
    signUp,
    signIn,
    signOut,
    createProfile,
    currentUser,
    user,
    isLinked,
    familyOf,
    patientsOf,
    request,
    canView,
    requestsFor,
    notificationsFor,
    unreadCount,
    appointment,
    appointmentsFor,
    thread,
    validateDraft,
    createRequest,
    updateRequest,
    cancelRequest,
    takeRequest,
    completeRequest,
    markRead,
    markAllRead,
    markThreadRead,
    sendMessage,
    addAppointment,
    unlinkFamily,
    joinWithCode,
    newInviteCode,
    refresh: () => refresh().catch(() => {}),
    onExternalChange,
  };
})();
