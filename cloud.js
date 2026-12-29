"use strict";

// Load the official browser client only after an explicit login. Keep credentials
// and account state outside documents, exports, and the original tracker's stores.
const trackerCloud = (() => {
  const configKey = 'tasktracker-sb-settings-v1';
  const clientEnabled = 'tasktracker-sb-login-v1';
  // Only the published Tasktracker subdirectory is bound to this project.
  // Its publishable key identifies the app. User sessions and RLS control access.
  const hosted = location.origin === 'https://killerlkw.github.io' && /^\/Tasktracker\/(?:supabase\/)?(?:index\.html)?$/.test(location.pathname);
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
    if (error?.code === 'email_not_confirmed') throw Error('Bitte bestätige zuerst deine E-Mail-Adresse über den Link in deinem Postfach.');
    if (error?.status === 429) throw Error('Zu viele Anmeldeversuche. Bitte warte einige Minuten.');
    if (error || !data.session) throw Error('Anmeldung fehlgeschlagen. Bitte prüfe die Verbindung und die Supabase-Einstellungen.');
    localStorage.setItem(clientEnabled, config.clientId);
    rememberAccount(data.session.user);
  }
  async function signup(email, password) {
    if (session) throw Error('Bitte zuerst abmelden.');
    await connect();
    const { data, error } = await client.auth.signUp({ email, password });
    if (error?.status === 429) throw Error('Zu viele Versuche. Bitte später erneut versuchen.');
    if (error?.code === 'weak_password') throw Error('Bitte ein stärkeres Passwort wählen.');
    if (error?.code === 'user_already_exists') throw Error('Diese E-Mail-Adresse ist bereits registriert. Bitte anmelden.');
    if (!error && !data.session && data.user) return false;
    if (error || !data.session) throw Error('Konto konnte nicht erstellt werden. Bitte E-Mail und Passwort prüfen oder später erneut versuchen.');
    localStorage.setItem(clientEnabled, config.clientId);
    rememberAccount(data.session.user);
    return true;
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
    return checked(await client.from('tracker_spaces').select('id,title,owner_id,personal,revision,project_rows:document->projects,shared_key:document->>sharedProjectId').order('title'));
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
  async function people(operation, target = null, person = null, term = '', scope = null) {
    const args = { actor: session.accountId, operation, person, term };
    const result = scope
      ? await client.rpc('tracker_project_people', { ...args, source_id: target, project_key: scope.key, expected: scope.revision })
      : await client.rpc('tracker_people', { ...args, target });
    const error = result.error;
    if (scope && error?.code === 'PGRST202') throw Error('Bitte einmalig project-sharing.sql nach people.sql in Supabase ausführen.');
    if (scope && error?.code === '40001') throw Error('Das Projekt hat sich geändert. Bitte synchronisieren und neu öffnen.');
    if (scope && error?.message === 'shared_project_missing') throw Error('Dieses Projekt wurde verschoben oder entfernt. Bitte neu laden.');
    if (error?.code === 'PGRST202') throw Error('Für die Nutzersuche muss der Betreiber einmalig people.sql in Supabase ausführen.');
    if (error?.code === '23505') throw Error('Dieser Nutzername ist bereits vergeben.');
    if (error?.message === 'invitation_unavailable') throw Error('Diese Einladung ist nicht mehr offen. Bitte aktualisieren.');
    if (error?.message === 'invalid_recipient') throw Error('Bitte die Konto-ID eines anderen Nutzers prüfen.');
    if (error?.message === 'profile_changed') throw Error('Der Nutzername hat sich geändert. Bitte suche erneut.');
    return checked(result);
  }
  // Notebook payloads never enter a tracker document or its shared project mirror.
  async function notebook(actor, operation, value) {
    if (!actor || session?.accountId !== actor || !client) throw Error('Bitte erneut anmelden.');
    let result;
    if (operation === 'index') {
      result = await client.from('tracker_notes').select('id,author,rev,shared_with,changed,title:body->>title,folder:body->>folder,archived:body->>archived,link:body->link')
        .order('id').range(value, value+199);
    } else if (operation === 'read') {
      result = await client.from('tracker_notes').select('*').eq('id', value).single();
    } else {
      result = await client.rpc('tracker_note_save', { actor, note_id:value.id, prior:value.rev, audience:value.share || null, contents:value.body });
    }
    if (session?.accountId !== actor) throw Error('Konto gewechselt.');
    if (result.error?.code === '23514' || result.error?.code === '413' || result.status === 413) throw Error('Notiz zu groß für die Cloud. Bitte lokal exportieren oder aufteilen.');
    return checked(result);
  }
  return { notebook, hosted, init, configure, login, signup, logout, spaces, get, people,
    create: (doc, title, personal) => write(doc, null, 0, title, personal),
    put: (id, doc, etag) => write(doc, id, Number(JSON.parse(etag))),
    get session() { return session; }, get config() { return config; } };
})();
