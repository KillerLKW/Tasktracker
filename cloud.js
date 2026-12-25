"use strict";

// Load the official browser client only after an explicit login. Keep credentials
// and account state outside documents, exports, and the original tracker's stores.
const trackerCloud = (() => {
  const configKey = 'tasktracker-sb-settings-v1';
  const clientEnabled = 'tasktracker-sb-login-v1';
  let config = null, client = null, session = null, loading = null;
  function normalize(url, key) {
    const origin = url.trim().replace(/\/$/, '');
    if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(origin)) throw Error('Bitte die HTTPS-Projekt-URL aus Supabase eintragen.');
    if (!/^sb_publishable_[a-zA-Z0-9_-]{12,200}$/.test(key.trim())) throw Error('Bitte ausschließlich den öffentlichen Publishable Key verwenden.');
    return { clientId: origin, apiKey: key.trim() };
  }
  function configure(url, key) {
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
  async function connect() {
    if (client) return;
    if (location.protocol !== 'https:' && !['localhost','127.0.0.1'].includes(location.hostname)) {
      throw Error('Für die Anmeldung diese Version über HTTPS oder localhost öffnen.');
    }
    await loadSDK();
    const storageKey = 'tasktracker-sb-auth-' + new URL(config.clientId).hostname;
    client = window.supabase.createClient(config.clientId, config.apiKey, {
      auth: { storageKey, flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    const callback = new URL(location.href);
    const code = callback.searchParams.get('code');
    if (code && sessionStorage.getItem('tasktracker-sb-callback') === config.clientId) {
      sessionStorage.removeItem('tasktracker-sb-callback');
      callback.searchParams.delete('code');
      callback.hash = 'einstellungen';
      history.replaceState(null, '', callback);
      window.dispatchEvent(new Event('hashchange'));
      const {error} = await client.auth.exchangeCodeForSession(code);
      if (error) throw Error('Die Anmeldung konnte nicht abgeschlossen werden. Bitte erneut anmelden.');
    }
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (data.session) {
      const accountId = data.session.user.id;
      session = { accountId, displayName: data.session.user.email || accountId };
      client.auth.onAuthStateChange((_event, next) => {
        if (session && next?.user.id !== accountId) {
          session = null;
          location.reload();
        }
      });
    }
  }
  async function init() {
    const raw = JSON.parse(localStorage.getItem(configKey) || 'null');
    if (!raw) return;
    config = normalize(raw.clientId, raw.apiKey);
    if (localStorage.getItem(clientEnabled) === config.clientId) await connect();
  }
  async function login() {
    localStorage.setItem(clientEnabled, config.clientId);
    await connect();
    if (session) return;
    sessionStorage.setItem('tasktracker-sb-callback', config.clientId);
    const redirectTo = new URL('./', location.href).href;
    const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) throw error;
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
  return { init, configure, login, logout, spaces, get, membership,
    create: (doc, title, personal) => write(doc, null, 0, title, personal),
    put: (id, doc, etag) => write(doc, id, Number(JSON.parse(etag))),
    get session() { return session; }, get config() { return config; } };
})();
