/*
 * CancerCompass — data store.
 *
 * Everything lives in localStorage under one key so that two tabs (e.g. Karim in one,
 * Rawda in another) share the same data and see each other's changes live via the
 * `storage` event. Who is signed in is kept per tab in sessionStorage.
 *
 * Notifications are never hard-coded: every change to a request goes through
 * `record()`, which appends to the request's history and fans out one notification
 * to every person involved except the one who made the change.
 */
window.CC = window.CC || {};

CC.store = (() => {
  const { uid, excerpt, visibleLength } = CC.util;

  const KEY = 'cancercompass.db.v2';
  const SESSION_KEY = 'cancercompass.session';
  const CATEGORIES = ['Transportation', 'Appointment assistance', 'Financial assistance', 'Other help'];
  const STATUS_LABEL = { requested: 'Requested', in_progress: 'In progress', done: 'Done', cancelled: 'Cancelled' };
  const MIN_TEXT = 3;
  const MAX_TEXT = 500;

  const externalListeners = new Set();
  let db = null;

  const nowIso = () => new Date().toISOString();

  /* ------------------------------------------------------------------ seed */

  function seed() {
    const at = (days, hh, mm) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      d.setHours(hh, mm, 0, 0);
      return d.toISOString();
    };
    return {
      version: 2,
      users: [
        { id: 'p1', name: 'Karim', role: 'patient' },
        { id: 'f1', name: 'Rawda', role: 'family', relation: 'Sister' },
        { id: 'f2', name: 'Omar', role: 'family', relation: 'Son' },
      ],
      // Which family members can see a patient's requests ("Family & contacts").
      links: [
        { patientId: 'p1', familyId: 'f1' },
        { patientId: 'p1', familyId: 'f2' },
      ],
      appointments: [
        { id: 'a1', patientId: 'p1', title: 'Third chemotherapy session', at: at(3, 13, 15) },
        { id: 'a2', patientId: 'p1', title: 'Follow-up visit', at: at(12, 10, 0) },
      ],
      requests: [],
      notifications: [], // generated from request changes only, no placeholders
      messages: [],
    };
  }

  /* ------------------------------------------------------------- persistence */

  function read() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (parsed && parsed.version === 2) return parsed;
    } catch (e) {
      /* corrupted data: start fresh below */
    }
    const fresh = seed();
    localStorage.setItem(KEY, JSON.stringify(fresh));
    return fresh;
  }

  const get = () => (db ||= read());
  const write = () => localStorage.setItem(KEY, JSON.stringify(db));

  /** Re-read before every change so a second tab's edits are never overwritten. */
  function mutate(fn) {
    db = read();
    const result = fn(db);
    write();
    return result;
  }

  window.addEventListener('storage', (e) => {
    if (e.key !== KEY && e.key !== null) return;
    db = read();
    externalListeners.forEach((fn) => fn());
  });

  /* ----------------------------------------------------------------- session */

  // In the browser the signed-in person is per tab (so two tabs can play Karim and Rawda).
  // In the iOS/Android app, or opened from the home screen, there is one window, so remember
  // the choice between launches.
  const isNativeApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const isHomeScreenApp =
    window.navigator.standalone === true ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches);
  const sessionStore = isNativeApp || isHomeScreenApp ? localStorage : sessionStorage;

  const currentUser = () => {
    const id = sessionStore.getItem(SESSION_KEY);
    return id ? user(id) : null;
  };
  const signIn = (id) => sessionStore.setItem(SESSION_KEY, id);
  const signOut = () => sessionStore.removeItem(SESSION_KEY);
  const hasSession = () => !!sessionStore.getItem(SESSION_KEY);

  /* ----------------------------------------------------------------- queries */

  const user = (id) => get().users.find((u) => u.id === id) || null;
  const familyUsers = () => get().users.filter((u) => u.role === 'family');
  const isLinked = (patientId, familyId) =>
    get().links.some((l) => l.patientId === patientId && l.familyId === familyId);
  const familyOf = (patientId) =>
    get().links.filter((l) => l.patientId === patientId).map((l) => user(l.familyId)).filter(Boolean);
  const patientsOf = (familyId) =>
    get().links.filter((l) => l.familyId === familyId).map((l) => user(l.patientId)).filter(Boolean);

  const request = (id) => get().requests.find((r) => r.id === id) || null;

  function canView(viewer, req) {
    if (!viewer || !req) return false;
    return viewer.role === 'patient' ? req.patientId === viewer.id : isLinked(req.patientId, viewer.id);
  }

  function requestsFor(viewer) {
    if (!viewer) return [];
    return get()
      .requests.filter((r) => canView(viewer, r))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const notificationsFor = (userId) =>
    get()
      .notifications.filter((n) => n.recipientId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unreadCount = (userId) => get().notifications.filter((n) => n.recipientId === userId && !n.read).length;

  const appointment = (id) => get().appointments.find((a) => a.id === id) || null;
  function appointmentsFor(patientId, upcomingOnly = true) {
    const cutoff = Date.now() - 60 * 60 * 1000;
    return get()
      .appointments.filter((a) => a.patientId === patientId && (!upcomingOnly || new Date(a.at) >= cutoff))
      .sort((a, b) => a.at.localeCompare(b.at));
  }

  const thread = (a, b) =>
    get()
      .messages.filter((m) => (m.fromId === a && m.toId === b) || (m.fromId === b && m.toId === a))
      .sort((x, y) => x.createdAt.localeCompare(y.createdAt));

  /* ------------------------------------------------------- request lifecycle */

  function validateDraft({ category, text }) {
    if (!CATEGORIES.includes(category)) return { ok: false, reason: 'category' };
    if (visibleLength(text) < MIN_TEXT) return { ok: false, reason: 'text' };
    if (String(text).length > MAX_TEXT) return { ok: false, reason: 'too_long' };
    return { ok: true };
  }

  /** Append to history and notify everyone involved except the actor. */
  function record(d, req, type, actorId) {
    const at = nowIso();
    req.updatedAt = at;
    req.history.push({ at, type, actorId });
    const involved = [req.patientId, ...d.links.filter((l) => l.patientId === req.patientId).map((l) => l.familyId)];
    involved
      .filter((id) => id !== actorId)
      .forEach((recipientId) =>
        d.notifications.push({
          id: uid('n'),
          recipientId,
          type, // created | edited | cancelled | taken | done
          actorId,
          requestId: req.id,
          patientId: req.patientId,
          category: req.category,
          excerpt: excerpt(req.text, 80),
          createdAt: at,
          read: false,
        })
      );
  }

  function createRequest(patientId, draft) {
    return mutate((d) => {
      const v = validateDraft(draft);
      if (!v.ok) return v;
      const at = nowIso();
      const req = {
        id: uid('r'),
        patientId,
        category: draft.category,
        text: draft.text.trim(),
        status: 'requested',
        assigneeId: null,
        appointmentId: draft.appointmentId || null,
        createdAt: at,
        updatedAt: at,
        history: [],
      };
      d.requests.push(req);
      record(d, req, 'created', patientId);
      return { ok: true, request: req, sharedWith: d.links.filter((l) => l.patientId === patientId).length };
    });
  }

  function updateRequest(id, actorId, draft) {
    return mutate((d) => {
      const req = d.requests.find((r) => r.id === id);
      if (!req || req.patientId !== actorId) return { ok: false, reason: 'not_allowed' };
      if (req.status !== 'requested') return { ok: false, reason: 'locked', request: req };
      const v = validateDraft(draft);
      if (!v.ok) return v;
      const next = { category: draft.category, text: draft.text.trim(), appointmentId: draft.appointmentId || null };
      if (next.category === req.category && next.text === req.text && next.appointmentId === req.appointmentId) {
        return { ok: true, unchanged: true, request: req };
      }
      Object.assign(req, next);
      record(d, req, 'edited', actorId);
      return { ok: true, request: req };
    });
  }

  function cancelRequest(id, actorId) {
    return mutate((d) => {
      const req = d.requests.find((r) => r.id === id);
      if (!req || req.patientId !== actorId) return { ok: false, reason: 'not_allowed' };
      if (req.status !== 'requested') return { ok: false, reason: 'locked', request: req };
      req.status = 'cancelled';
      record(d, req, 'cancelled', actorId);
      return { ok: true, request: req };
    });
  }

  /** Only one family member can take a request: the check runs on freshly read data. */
  function takeRequest(id, familyId) {
    return mutate((d) => {
      const req = d.requests.find((r) => r.id === id);
      if (!req || !d.links.some((l) => l.patientId === req.patientId && l.familyId === familyId)) {
        return { ok: false, reason: 'not_allowed' };
      }
      if (req.status !== 'requested' || req.assigneeId) return { ok: false, reason: req.status, request: req };
      req.status = 'in_progress';
      req.assigneeId = familyId;
      record(d, req, 'taken', familyId);
      return { ok: true, request: req };
    });
  }

  function completeRequest(id, familyId) {
    return mutate((d) => {
      const req = d.requests.find((r) => r.id === id);
      if (!req || req.assigneeId !== familyId || req.status !== 'in_progress') {
        return { ok: false, reason: 'not_allowed', request: req };
      }
      req.status = 'done';
      record(d, req, 'done', familyId);
      return { ok: true, request: req };
    });
  }

  /* ----------------------------------------------------------- notifications */

  const markRead = (notificationId, userId) =>
    mutate((d) => {
      const n = d.notifications.find((x) => x.id === notificationId && x.recipientId === userId);
      if (n) n.read = true;
      return n || null;
    });

  const markAllRead = (userId) =>
    mutate((d) => d.notifications.forEach((n) => n.recipientId === userId && (n.read = true)));

  const markThreadRead = (userId, otherId) =>
    mutate((d) =>
      d.notifications.forEach((n) => {
        if (n.recipientId === userId && n.type === 'message' && n.actorId === otherId) n.read = true;
      })
    );

  /* ---------------------------------------------------------------- messages */

  function sendMessage(fromId, toId, text, quoteRequestId) {
    return mutate((d) => {
      const clean = String(text || '').trim();
      if (!clean) return { ok: false };
      const req = quoteRequestId ? d.requests.find((r) => r.id === quoteRequestId) : null;
      const at = nowIso();
      const msg = {
        id: uid('m'),
        fromId,
        toId,
        text: clean,
        quote: req ? { requestId: req.id, category: req.category, excerpt: excerpt(req.text, 80) } : null,
        createdAt: at,
      };
      d.messages.push(msg);
      d.notifications.push({
        id: uid('n'),
        recipientId: toId,
        type: 'message',
        actorId: fromId,
        requestId: req ? req.id : null,
        patientId: null,
        category: req ? req.category : null,
        excerpt: excerpt(clean, 80),
        createdAt: at,
        read: false,
      });
      return { ok: true, message: msg };
    });
  }

  /* ------------------------------------------------- appointments & contacts */

  const addAppointment = (patientId, { title, at }) =>
    mutate((d) => {
      const appt = { id: uid('a'), patientId, title: title.trim(), at };
      d.appointments.push(appt);
      return appt;
    });

  const linkFamily = (patientId, familyId) =>
    mutate((d) => {
      if (!d.links.some((l) => l.patientId === patientId && l.familyId === familyId)) {
        d.links.push({ patientId, familyId });
      }
    });

  const unlinkFamily = (patientId, familyId) =>
    mutate((d) => {
      d.links = d.links.filter((l) => !(l.patientId === patientId && l.familyId === familyId));
    });

  const addFamilyMember = (patientId, { name, relation }) =>
    mutate((d) => {
      const u = { id: uid('f'), name: name.trim(), role: 'family', relation: (relation || '').trim() };
      d.users.push(u);
      d.links.push({ patientId, familyId: u.id });
      return u;
    });

  function reset() {
    db = seed();
    write();
  }

  const onExternalChange = (fn) => externalListeners.add(fn);

  return {
    CATEGORIES,
    STATUS_LABEL,
    MIN_TEXT,
    MAX_TEXT,
    isNativeApp,
    currentUser,
    signIn,
    signOut,
    hasSession,
    user,
    familyUsers,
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
    linkFamily,
    unlinkFamily,
    addFamilyMember,
    reset,
    onExternalChange,
  };
})();
