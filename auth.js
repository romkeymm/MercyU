// MercyU sign-in. Shared by every page so the button and dialog stay identical.
// Viewing is open; saving needs a signed-in editor. Access is enforced by the
// Supabase row level security rules, not by this file.
(function () {
  const URL_ = 'https://zeidgpqiczdwnuupnozm.supabase.co';
  const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InplaWRncHFpY3pkd251dXBub3ptIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY0MjU5NzIsImV4cCI6MjA5MjAwMTk3Mn0.VKRADdN5pdLAbYOS099e1yVdAkh2RY2tUo00119lciM';
  // Named for this site: other pages on the same github.io address share browser storage.
  const STORE = 'mercyu-auth';

  const read = () => { try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; } };
  function write(s) {
    try { s ? localStorage.setItem(STORE, JSON.stringify(s)) : localStorage.removeItem(STORE); } catch (e) {}
    paint();
  }

  async function authCall(path, body, token) {
    const res = await fetch(`${URL_}/auth/v1/${path}`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + (token || KEY), 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.msg || data.error_description || 'Sign-in failed');
      err.status = res.status;
      err.code = data.error_code;
      throw err;
    }
    return data;
  }
  const toSession = d => ({ access: d.access_token, refresh: d.refresh_token, expires: Date.now() + d.expires_in * 1000 });
  const fresh = s => s && s.expires - Date.now() > 60000;

  // One refresh at a time, across tabs where the browser supports locks.
  let refreshing = null;
  function refresh() {
    const run = async () => {
      const s = read();
      if (!s || fresh(s)) return s;
      try {
        const next = toSession(await authCall('token?grant_type=refresh_token', { refresh_token: s.refresh }));
        write(next);
        return next;
      } catch (e) {
        if (e.status >= 400 && e.status < 500 && e.status !== 429) { write(null); return null; }
        throw e; // offline or server trouble: keep the session and report it
      }
    };
    refreshing = refreshing || (navigator.locks ? navigator.locks.request(STORE, run) : run()).finally(() => { refreshing = null; });
    return refreshing;
  }

  // Headers for a save. Opens the dialog when signed out; throws if cancelled.
  async function saveHeaders(base) {
    let s = read();
    if (s && !fresh(s)) s = await refresh();
    if (!s) s = await openDialog();
    if (!s) throw new Error('Not saved. Sign in to save changes.');
    return { ...base, Authorization: 'Bearer ' + s.access, Prefer: 'resolution=merge-duplicates,return=representation' };
  }

  // Turns a failed save into a message a person can act on.
  async function saveError(res) {
    const text = await res.text();
    if (res.status === 401) { write(null); return new Error('Your sign-in expired. Save again to sign in.'); }
    if (res.status === 403) return new Error('This account is not allowed to edit.');
    return new Error(text.substring(0, 150));
  }

  async function signOut() {
    const s = read();
    write(null);
    if (s) { try { await authCall('logout?scope=local', {}, s.access); } catch (e) {} }
  }

  const css = document.createElement('style');
  css.textContent = `
    .au-btn{font:600 11px var(--sans);color:var(--p);background:var(--w);border:1px solid var(--p);padding:4px 11px;border-radius:5px;cursor:pointer;white-space:nowrap;}
    .au-btn:hover{background:var(--pl);}
    .au-dlg{border:none;border-radius:10px;padding:24px;width:340px;max-width:92vw;margin:auto;box-shadow:0 8px 32px rgba(0,0,0,.25);font-family:var(--sans);color:var(--tx);}
    .au-dlg::backdrop{background:rgba(0,0,0,.5);}
    .au-hd{font-size:15px;font-weight:700;color:var(--pd);margin-bottom:4px;}
    .au-sub{font-size:12px;color:var(--txm);margin-bottom:16px;}
    .au-lbl{display:block;font-size:11px;font-weight:600;color:var(--txm);margin-bottom:12px;}
    .au-lbl input{display:block;width:100%;margin-top:4px;padding:8px 10px;border:1px solid var(--bdr);border-radius:5px;font:400 14px var(--sans);color:var(--tx);}
    .au-dlg :focus-visible,.au-btn:focus-visible{outline:2px solid var(--p);outline-offset:1px;}
    .au-err{font-size:12px;color:#791F1F;min-height:16px;margin-bottom:8px;}
    .au-row{display:flex;gap:8px;justify-content:flex-end;}
    .au-row button{font:600 12px var(--sans);padding:8px 18px;border-radius:5px;cursor:pointer;}
    .au-cancel{background:var(--w);color:var(--txm);border:1px solid var(--bdr);}
    .au-go{background:var(--p);color:#fff;border:1px solid var(--p);}
    .au-go:disabled{opacity:.5;cursor:not-allowed;}`;
  document.head.appendChild(css);

  let dlg = null, pending = null;
  function openDialog() {
    if (pending) return pending;
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'au-dlg';
      dlg.setAttribute('aria-labelledby', 'au-hd');
      dlg.innerHTML = `<form>
        <div class="au-hd" id="au-hd">Sign in to edit</div>
        <div class="au-sub">Anyone can view these pages. Saving changes needs a sign-in.</div>
        <label class="au-lbl">Email<input type="email" name="email" autocomplete="username" required></label>
        <label class="au-lbl">Password<input type="password" name="password" autocomplete="current-password" required></label>
        <div class="au-err" role="alert"></div>
        <div class="au-row"><button type="button" class="au-cancel">Cancel</button><button type="submit" class="au-go">Sign in</button></div>
      </form>`;
      document.body.appendChild(dlg);
      dlg.querySelector('.au-cancel').addEventListener('click', () => dlg.close());
    }
    const form = dlg.querySelector('form'), err = dlg.querySelector('.au-err'), go = dlg.querySelector('.au-go');
    err.textContent = '';
    form.password.value = '';
    pending = new Promise(resolve => {
      let result = null;
      form.onsubmit = async ev => {
        ev.preventDefault();
        go.disabled = true;
        err.textContent = '';
        try {
          result = toSession(await authCall('token?grant_type=password', { email: form.email.value.trim(), password: form.password.value }));
          write(result);
          dlg.close();
        } catch (e) {
          err.textContent = e.code === 'invalid_credentials' ? 'That email and password do not match.'
            : e.status ? e.message : 'Could not reach the sign-in service. Try again.';
        }
        go.disabled = false;
      };
      dlg.onclose = () => { pending = null; form.password.value = ''; resolve(result); };
    });
    dlg.showModal();
    return pending;
  }

  let btn = null;
  function paint() {
    if (btn) btn.textContent = read() ? 'Sign out' : 'Sign in';
  }
  const nav = document.querySelector('.tn-right');
  if (nav) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'au-btn';
    btn.addEventListener('click', () => { read() ? signOut() : openDialog(); });
    nav.appendChild(btn);
    paint();
  }
  window.addEventListener('storage', e => { if (e.key === STORE) paint(); });

  window.MercyAuth = { saveHeaders, saveError };
})();
