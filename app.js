/* Acceso y carga de datos cifrados del tablero de la Gasolinera Paso Carretas. */
(function () {
  const LS = 'pc-gas-acceso-v1';
  const $ = (s) => document.querySelector(s);
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const store = {
    get() { try { return localStorage.getItem(LS); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(LS, v); } catch (e) {} },
    del() { try { localStorage.removeItem(LS); } catch (e) {} },
  };

  async function bajarDatos() {
    const r = await fetch('datos.enc.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('No se pudieron bajar los datos');
    return r.json();
  }

  async function llaveUsuario(usuario, clave, enc) {
    const sal = new Uint8Array([...b64(enc.salt), ...new TextEncoder().encode(usuario.trim().toLowerCase())]);
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sal, iterations: enc.it, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  }

  async function abrir(usuario, clave, enc) {
    const ku = await llaveUsuario(usuario, clave, enc);
    let crudo = null;
    for (const w of enc.accesos) {
      try { crudo = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(w.iv) }, ku, b64(w.ct)); break; } catch (e) {}
    }
    if (!crudo) { const x = new Error('Usuario o contraseña incorrectos'); x.malaClave = true; throw x; }
    const kd = await crypto.subtle.importKey('raw', crudo, { name: 'AES-GCM' }, false, ['decrypt']);
    const zip = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(enc.iv) }, kd, b64(enc.ct));
    const txt = await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return JSON.parse(txt);
  }

  function mostrarApp(p) {
    $('#login').hidden = true;
    $('#app').hidden = false;
    const g = new Date(p.generado);
    $('#actualizado').textContent = 'Actualizado ' + g.toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    window.dash.cargar({ datasets: { facturas: d3.csvParse(p.facturas), nomina: d3.csvParse(p.nomina) } });
  }

  async function guardarSesion(usuario, clave) {
    const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify({ usuario, clave })));
    const jwk = await crypto.subtle.exportKey('jwk', k);
    const enc = (u) => btoa(String.fromCharCode(...new Uint8Array(u)));
    store.set(JSON.stringify({ jwk, iv: enc(iv), ct: enc(ct) }));
  }

  async function leerSesion() {
    const s = store.get();
    if (!s) return null;
    try {
      const o = JSON.parse(s);
      const k = await crypto.subtle.importKey('jwk', o.jwk, { name: 'AES-GCM' }, false, ['decrypt']);
      const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(o.iv) }, k, b64(o.ct));
      return JSON.parse(new TextDecoder().decode(p));
    } catch (e) { store.del(); return null; }
  }

  async function entrar(usuario, clave, recordar) {
    const enc = await bajarDatos();
    const p = await abrir(usuario, clave, enc);
    if (recordar) await guardarSesion(usuario, clave);
    mostrarApp(p);
  }

  $('#form-login').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = $('#btn-entrar'), err = $('#login-error');
    err.hidden = true; btn.disabled = true; btn.textContent = 'Entrando…';
    try { await entrar($('#usuario').value, $('#clave').value, $('#recordar').checked); $('#clave').value = ''; }
    catch (e) { err.textContent = e.message; err.hidden = false; }
    finally { btn.disabled = false; btn.textContent = 'Entrar'; }
  });

  $('#btn-salir').addEventListener('click', () => {
    store.del(); window.dash.vaciar();
    $('#app').hidden = true; $('#login').hidden = false;
  });

  async function arranque() {
    const s = await leerSesion();
    if (!s) { $('#login').hidden = false; return; }
    for (let i = 0; i < 4; i++) {
      try { await entrar(s.usuario, s.clave, false); return; }
      catch (e) { if (e.malaClave) { store.del(); break; } await new Promise((r) => setTimeout(r, 4000 * (i + 1))); }
    }
    $('#login').hidden = false;
  }

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || $('#app').hidden) return;
    const s = await leerSesion();
    if (s) { try { await entrar(s.usuario, s.clave, false); } catch (e) {} }
  });

  arranque();
})();
