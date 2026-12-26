"use strict";

// Load the official browser client only after an explicit login. Keep credentials
// and account state outside documents, exports, and the original tracker's stores.
const trackerCloud = (() => {
  const configKey = 'tasktracker-sb-settings-v1';
  const clientEnabled = 'tasktracker-sb-login-v1';
  // Only the published Tasktracker subdirectory is bound to this project.
  // Its publishable key identifies the app. User sessions and RLS control access.
  const hosted = location.origin === 'https://killerlkw.github.io' && location.pathname.startsWith('/Tasktracker/supabase/');
  let config = null, client = null, session = null, loading = null;
  function normalize(url, key) {
    const origin = url.trim().replace(/\/$/, '');
    if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(origin)) throw Error('Bitte die HTTPS-Projekt-URL aus Supabase eintragen.');
    if (!/^sb_publishable_[a-zA-Z0-9_-]{12,200}$/.test(key.trim())) throw Error('Bitte ausschließlich den öffentlichen Publishable Key verwenden.');
    return { clientId: origin, apiKey: key.trim() };
  }
  function configure(url, key) {
    if (hosted) throw Error('Das Supabase-Projekt dieser Website ist festgelegt.');
    if (session) throw Error('Bitte vor einem Projektwechsel abmelden.');
    const next = normalize(url, key);
    localStorage.removeItem(clientEnabled);
    localStorage.setItem(configKey, JSON.stringify(next));
    config = next;
    if (client) location.reload();
  }
  function loadSDK() {
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js';
      tag.crossOrigin = 'anonymous';
      tag.integrity = 'sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p';
      tag.onload = resolve;
      tag.onerror = () => { loading = null; reject(Error('Die Anmeldung konnte nicht geladen werden. Internetverbindung prüfen.')); };
      document.head.append(tag);
    });
    return loading;
  }
  function sessionKey() {
    return 'tasktracker-sb-auth-' + new URL(config.clientId).hostname;
  }
  async function connect() {
    if (client) return;
    if (location.protocol !== 'https:' && !['localhost','127.0.0.1'].includes(location.hostname)) {
      throw Error('Für die Anmeldung diese Version über HTTPS oder localhost öffnen.');
    }
    await loadSDK();
    client = window.supabase.createClient(config.clientId, config.apiKey, {
      auth: { storageKey: sessionKey(), storage: window.localStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    client.auth.onAuthStateChange((_event, next) => {
      if (session && next?.user.id !== session.accountId) {
        session = null;
        location.reload();
      }
    });
  }
  function rememberAccount(user) {
    session = { accountId: user.id, displayName: user.email || user.id };
  }
  async function init() {
    const raw = hosted ? {
      clientId: 'https://erbksywmmjrdhzwvjojt.supabase.co',
      apiKey: 'sb_publishable_j2o_oB1E1nH_QsG6OoG8IQ_H4De0LTE'
    } : JSON.parse(localStorage.getItem(configKey) || 'null');
    if (!raw) return;
    config = normalize(raw.clientId, raw.apiKey);
    // A window can close after Auth persists its session but before the login marker is written.
    if (localStorage.getItem(clientEnabled) !== config.clientId && !(hosted && localStorage.getItem(sessionKey()))) return;
    await connect();
    const { data, error } = await client.auth.getSession();
    if (error) throw Error('Die Sitzung konnte nicht wiederhergestellt werden. Bitte erneut anmelden.');
    if (data.session) {
      localStorage.setItem(clientEnabled, config.clientId);
      rememberAccount(data.session.user);
    } else localStorage.removeItem(clientEnabled);
  }
  async function login(email, password) {
    if (session) return;
    await connect();
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error?.code === 'invalid_credentials') throw Error('E-Mail-Adresse oder Passwort ist falsch.');
    if (error?.code === 'email_not_confirmed') throw Error('Das Konto ist noch nicht freigeschaltet. Bitte wende dich an die Person, die es angelegt hat.');
    if (error?.status === 429) throw Error('Zu viele Anmeldeversuche. Bitte warte einige Minuten.');
    if (error || !data.session) throw Error('Anmeldung fehlgeschlagen. Bitte prüfe die Verbindung und die Supabase-Einstellungen.');
    localStorage.setItem(clientEnabled, config.clientId);
    rememberAccount(data.session.user);
  }
  const invalidCode = 'Dieser Einladungscode ist ungültig, abgelaufen oder bereits verwendet. Prüfe die Eingabe oder fordere einen neuen Code an.';
  async function checkInvite(code) {
    if (session) throw Error('Bitte zuerst abmelden.');
    await connect();
    const valid = await client.rpc('tracker_invite_valid', { candidate: code });
    if (valid.error) throw Error('Einladungscode konnte nicht geprüft werden. Bitte versuche es später erneut.');
    if (valid.data !== true) throw Error(invalidCode);
  }
  async function signup(email, password, code) {
    await checkInvite(code);
    // Auth can echo the original metadata in its initial JWT. Keep that session in memory only.
    const registration = window.supabase.createClient(config.clientId, config.apiKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'tracker-signup-' + crypto.randomUUID() }
    });
    const { data, error } = await registration.auth.signUp({
      email, password, options: { data: { tracker_invite: code } }
    });
    if (error?.status === 429) throw Error('Zu viele Versuche. Bitte später erneut versuchen.');
    if (error?.code === 'weak_password') throw Error('Bitte ein stärkeres Passwort wählen.');
    if (error?.code === 'user_already_exists') throw Error('Diese E-Mail-Adresse ist bereits registriert. Bitte anmelden.');
    // A concurrent registration can redeem the code after the first check.
    if (error?.code === 'P0001') throw Error(invalidCode);
    if (!error && !data.session && data.user) return false;
    if (error || !data.session) throw Error('Konto konnte nicht erstellt werden. Bitte E-Mail und Passwort prüfen oder später erneut versuchen.');
    const fresh = await client.auth.refreshSession({ refresh_token: data.session.refresh_token });
    if (fresh.error || !fresh.data.session) throw Error('Dein Konto wurde erstellt. Bitte melde dich mit E-Mail-Adresse und Passwort an.');
    localStorage.setItem(clientEnabled, config.clientId);
    rememberAccount(fresh.data.session.user);
    return true;
  }
  async function invite(operation) {
    return checked(await client.rpc('tracker_invite', { operation }));
  }
  async function invitations(action, target = null, note = null) {
    return checked(await client.rpc('tracker_invitations', { action, target, invite_note: note }));
  }
  async function logout() {
    const previous = session;
    session = null;
    if (client) {
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) { session = previous; throw Error('Abmelden fehlgeschlagen. Bitte die Verbindung prüfen.'); }
    }
    localStorage.removeItem(clientEnabled);
  }
  function checked({ data, error }) {
    if (error?.code === '40001') throw Object.assign(Error('Neuerer Stand vorhanden.'), { conflict: true });
    if (error?.code === '23505') throw Error('Dieses Konto hat bereits einen privaten Tracker. Bitte den vorhandenen Tracker öffnen.');
    if (error?.code === '23503') throw Error('Das Konto wurde nicht gefunden. Bitte die Konto-ID prüfen.');
    if (error?.code === '42501') throw Error('Der Zugriff wurde verweigert. Konto und Freigabe prüfen.');
    if (error?.code === '23514') throw Error('Ungültiger Tracker oder zu große Datei (maximal 16 MiB).');
    if (error && (!navigator.onLine || (!error.code && /failed to fetch|fetch failed|networkerror|load failed|network request failed/i.test(error.message || '')))) {
      throw Object.assign(Error('Keine Verbindung zu Supabase. Der lokale Arbeitsstand bleibt erhalten.'), { offline: true });
    }
    if (error) throw Error('Supabase ist nicht erreichbar oder noch nicht eingerichtet. Verbindung und setup.sql prüfen.');
    return data;
  }
  function record(row) {
    if (!row || !Number.isSafeInteger(row.revision) || row.revision < 1) throw Error('Unbekannter Versionsstand.');
    trackerMerge.validate(row.document);
    return { id: row.id, title: row.title, owner: row.owner_id, personal: row.personal,
      etag: '"' + row.revision + '"', document: row.document };
  }
  async function spaces() {
    return checked(await client.from('tracker_spaces').select('id,title,owner_id,personal').order('title'));
  }
  async function get(id, etag) {
    const columns = etag ? 'revision' : '*';
    const row = checked(await client.from('tracker_spaces').select(columns).eq('id', id).maybeSingle());
    if (!row) throw Object.assign(Error('Keine Freigabe mehr für dieses Projekt. Lokale Änderungen werden nicht übertragen.'), { revoked: true });
    if (etag) return etag === '"' + row.revision + '"' ? { unchanged: true } : get(id);
    return record(row);
  }
  async function write(payload, target, expected, label, personal_space) {
    trackerMerge.validate(payload);
    const saved = checked(await client.rpc('tracker_write', {
      actor: session.accountId, target, expected, payload, label, personal_space
    }));
    const result = record(saved);
    if (!trackerMerge.equal(result.document, payload)) throw Error('Gesicherte Kopie weicht ab. Bitte den lokalen Stand exportieren.');
    return result;
  }
  async function membership(target, person = null, allow_access = null) {
    return checked(await client.rpc('tracker_membership', { actor: session.accountId, target, person, allow_access }));
  }
  return { hosted, init, configure, login, signup, checkInvite, invite, invitations, logout, spaces, get, membership,
    create: (doc, title, personal) => write(doc, null, 0, title, personal),
    put: (id, doc, etag) => write(doc, id, Number(JSON.parse(etag))),
    get session() { return session; }, get config() { return config; } };
})();
