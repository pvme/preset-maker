// A synthetic identity for the credential-free local server only. Production
// Firebase never accepts these HMAC tokens; this module never initializes it.
const listeners = new Set<(user: any) => void>();
const key = 'preset-maker-local-auth';
let user: any = null;
const origin = import.meta.env.VITE_LOCAL_API_ORIGIN;
async function userFromToken(token: string) {
  const response = await fetch(`${origin}/auth/session`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error('Invalid local session');
  const claims = await response.json();
  return { getIdToken: async () => token, getIdTokenResult: async () => ({ claims }) };
}
let ready: Promise<void> | undefined;
function initialize() {
  return ready ||= (async () => {
    const token = localStorage.getItem(key);
    if (token) try { user = await userFromToken(token); } catch { localStorage.removeItem(key); }
  })();
}
export const localAuth = {
  get currentUser() { return user; },
  onIdTokenChanged(callback: (value: any) => void) {
    listeners.add(callback); void initialize().then(() => { if (listeners.has(callback)) callback(user); });
    return () => { listeners.delete(callback); };
  },
};
export async function localSignIn(token: string) {
  await initialize(); user = await userFromToken(token); localStorage.setItem(key, token);
  listeners.forEach(callback => callback(user)); return { user };
}
export async function localSignOut() {
  await initialize(); user = null; localStorage.removeItem(key); listeners.forEach(callback => callback(null));
}
