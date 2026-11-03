const SESSION_KEY = "callbreak_sessions_v1";
const ACTIVE_SESSION_KEY = "callbreak_active_session_v1";

function getData(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch {
    return fallback;
  }
}

function setData(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    toast("Could not save your game. Check that browser storage is available.");
  }
}

function removeData(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    toast(
      "Could not clear the saved game. Check that browser storage is available.",
    );
  }
}

const loadSessions = () => getData(SESSION_KEY, []);
const saveSessions = (value) => setData(SESSION_KEY, value);
const loadActiveSession = () => getData(ACTIVE_SESSION_KEY, null);
const saveActiveSession = (value) =>
  value ? setData(ACTIVE_SESSION_KEY, value) : removeData(ACTIVE_SESSION_KEY);
const uid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
F;
