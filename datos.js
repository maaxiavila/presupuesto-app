// Conecta la app con Supabase: entrar con tu cuenta, leer y guardar.
{
  const { url, clave } = window.CONFIG || {};
  const sb = url && clave ? window.supabase.createClient(url, clave) : null;
  const caja = document.getElementById('app');
  const oyentes = new Set();
  let cambios = 0, usuario = null;

  const mirar = (r) => { if (r.error) throw { code: 'unavailable', message: r.error.message }; return r.data; };

  // Supabase entrega hasta 1000 filas por vez, así que se piden por tandas
  const traer = async (col) => {
    const filas = [];
    for (let i = 0; ; i += 1000) {
      const t = mirar(await sb.from('documentos').select('ruta,dato').like('ruta', col + '/%').order('ruta').range(i, i + 999));
      filas.push(...t);
      if (t.length < 1000) return filas;
    }
  };

  const escuchar = (col, listo, falla) => {
    let vivo = true, ocupado = false, primera = true;
    const leer = async () => {
      if (ocupado || !vivo) return;
      ocupado = true;
      try {
        for (;;) {
          const v = cambios, filas = await traer(col);
          if (!vivo) return;
          if (v !== cambios) continue; // se guardó algo mientras leía: esa lectura ya es vieja
          primera = false;
          listo({ docs: filas.map((f) => ({ id: f.ruta.slice(col.length + 1), exists: true, data: () => f.dato })), metadata: { fromCache: false } });
          break;
        }
      } catch (e) { if (vivo && primera) falla(e); } finally { ocupado = false; }
    };
    oyentes.add(leer); leer();
    return () => { vivo = false; oyentes.delete(leer); };
  };

  const guardar = async (hacer) => { cambios++; try { mirar(await hacer()); } finally { cambios++; } };
  const db = {
    collection: (col) => ({ onSnapshot: (a, b) => escuchar(col, a, b) }),
    doc: (ruta) => ({
      set: (dato) => guardar(() => sb.from('documentos').upsert({ usuario, ruta, dato, cambiado: new Date().toISOString() })),
      delete: () => guardar(() => sb.from('documentos').delete().eq('usuario', usuario).eq('ruta', ruta))
    })
  };

  // al volver a la app se trae lo que hayas cargado en otro lado
  const refrescar = () => { if (document.visibilityState === 'visible') oyentes.forEach((f) => f()); };
  document.addEventListener('visibilitychange', refrescar);
  addEventListener('online', refrescar);
  setInterval(refrescar, 60000);

  const formulario = () => new Promise((ok) => {
    caja.innerHTML = `<form class="entrar"><h1>Presupuesto 2027</h1>
      <label for="mail">Correo</label><input id="mail" type="email" autocomplete="username" autocapitalize="none" required>
      <label for="pase">Contraseña</label><input id="pase" type="password" autocomplete="current-password" required>
      <p role="alert"></p><button>Entrar</button></form>`;
    const f = caja.firstChild, p = f.querySelector('p'), b = f.querySelector('button');
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); p.textContent = ''; b.disabled = true; b.textContent = 'Entrando…';
      let r; try { r = await sb.auth.signInWithPassword({ email: f.mail.value.trim(), password: f.pase.value }); } catch (x) { r = { error: x }; }
      if (!r.error) return ok(r.data.session);
      p.textContent = r.error.code === 'invalid_credentials' ? 'El correo o la contraseña no coinciden.' : 'No pude entrar. Revisá la conexión y probá de nuevo.';
      b.disabled = false; b.textContent = 'Entrar';
    });
  });

  window.entrar = async () => {
    if (!sb) { caja.innerHTML = '<div class="espera"><p>Falta completar config.js con los datos de Supabase.</p></div>'; return new Promise(() => {}); }
    const { data } = await sb.auth.getSession();
    const s = data.session || await formulario();
    usuario = s.user.id;
    caja.innerHTML = '';
    sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') location.reload(); });
  };
  window.salir = () => sb.auth.signOut({ scope: 'local' });
  window.claude = { use: async () => db };
}
