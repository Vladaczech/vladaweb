/* Private rollout UI. The Worker, not this script, is the security boundary. */
(() => {
  const WORKER = 'https://ted-ai-kroky.vladimircech03.workers.dev';
  let memo;
  function canAccess(user, endpoint) {
    if (!user?.uid || !endpoint) return Promise.resolve(false);
    let url;
    try { url = new URL(endpoint); } catch { return Promise.resolve(false); }
    if (url.origin !== WORKER || !['/steps','/weight'].includes(url.pathname)) return Promise.resolve(false);
    if (memo?.user === user && memo.until > Date.now()) return memo.result;
    const entry = { user, until:Date.now()+10000 };
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),8000);
    entry.result = (async () => {
      try {
        const token = await user.getIdToken();
        // Empty input is rejected only AFTER the server confirms the owner.
        // No task/workout data is sent and no model call or rate-limit slot is used.
        const res = await fetch(WORKER+'/steps',{
          method:'POST', cache:'no-store', credentials:'omit', redirect:'error',
          headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
          body:'{}', signal:controller.signal,
        });
        const allowed = res.status===400 && (await res.json()).error==='input';
        entry.until = Date.now() + (allowed || res.status===403 ? 300000 : 10000);
        return allowed;
      } catch { return false; }
      finally { clearTimeout(timer); }
    })();
    memo=entry;
    return entry.result;
  }
  async function reveal(root,user,endpoint,currentUser) {
    if (!root || !user || !endpoint) return;
    const templates=[...root.querySelectorAll('template[data-private-ai]')];
    if (!templates.length || !(await canAccess(user,endpoint)) || currentUser()!==user) return;
    for (const t of templates) if (t.isConnected) {
      const body=t.content.cloneNode(true);
      body.firstElementChild?.setAttribute('data-approved-ai','');
      t.replaceWith(body);
    }
  }
  function hide(root) {
    for (const item of root.querySelectorAll('[data-approved-ai]')) item.remove();
  }
  window.VladaAI = Object.freeze({ canAccess, reveal, hide });
})();
