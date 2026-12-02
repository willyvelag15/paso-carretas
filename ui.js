/* Tablero Paso Carretas: estado, periodos, cálculos y pantallas. */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const M = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const MF = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const FUEL = 'Combustible para venta';
  const fmt0 = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });
  const fmt2 = new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (x) => '$' + fmt0.format(Math.round(x || 0));
  const money2 = (x) => '$' + fmt2.format(x || 0);
  const short = (x) => { const a = Math.abs(x || 0); const s = x < 0 ? '−' : ''; if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2) + ' M'; if (a >= 1e4) return s + '$' + fmt0.format(a / 1e3) + ' mil'; return s + '$' + fmt0.format(a); };
  const pct = (a, b) => (b ? (a - b) / Math.abs(b) * 100 : null);

  /* ---------- fechas ---------- */
  const D = (s) => new Date(s + 'T00:00:00Z');
  const iso = (d) => d.toISOString().slice(0, 10);
  const add = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const lunes = (s) => add(s, -((D(s).getUTCDay() + 6) % 7));
  const inicio = (s, v) => v === 'dia' ? s : v === 'semana' ? lunes(s) : v === 'mes' ? s.slice(0, 7) + '-01' : s.slice(0, 4) + '-01-01';
  const sig = (cs, v) => { if (v === 'dia') return add(cs, 1); if (v === 'semana') return add(cs, 7); if (v === 'mes') { const d = D(cs); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))); } return (+cs.slice(0, 4) + 1) + '-01-01'; };
  const ant = (cs, v) => { if (v === 'dia') return add(cs, -1); if (v === 'semana') return add(cs, -7); if (v === 'mes') { const d = D(cs); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1))); } return (+cs.slice(0, 4) - 1) + '-01-01'; };
  const dias = (a, b) => Math.round((D(b) - D(a)) / 864e5);
  function etiqueta(cs, v, corta) {
    const y = cs.slice(0, 4), m = +cs.slice(5, 7) - 1, d = +cs.slice(8, 10);
    if (v === 'anio') return y;
    if (v === 'mes') return corta ? M[m] + (m === 0 ? ' ' + y.slice(2) : '') : MF[m] + ' ' + y;
    if (v === 'semana') { const e = add(cs, 6); return corta ? d + '/' + (m + 1) : d + ' ' + M[m] + ' – ' + (+e.slice(8, 10)) + ' ' + M[+e.slice(5, 7) - 1] + ' ' + e.slice(0, 4); }
    return corta ? d + '/' + (m + 1) : DIAS[D(cs).getUTCDay()] + ' ' + d + ' ' + M[m] + ' ' + y;
  }
  const fechaCorta = (s) => (+s.slice(8, 10)) + ' ' + M[+s.slice(5, 7) - 1] + ' ' + s.slice(0, 4);

  /* ---------- estado ---------- */
  const S = { v: 'mes', sel: null, tab: 'resumen', q: '', cat: '', sen: false, fac: [], nom: [], max: '', min: '', nmax: '' };

  function periodos(v) {
    const out = []; let c = inicio(S.min, v); const fin = inicio(S.max, v);
    while (c <= fin) { out.push(c); c = sig(c, v); }
    return out.reverse();
  }
  // Rango del periodo elegido y del anterior (si el elegido va en curso, se compara el mismo número de días).
  function rango(cs, v, max) {
    const finP = add(sig(cs, v), -1);
    const ce = finP < max ? finP : max;
    const ps = ant(cs, v);
    const parcial = ce < finP;
    const pe = parcial ? add(ps, dias(cs, ce)) : add(cs, -1);
    const ys = (+cs.slice(0, 4) - 1) + cs.slice(4), ye = parcial ? (+ce.slice(0, 4) - 1) + ce.slice(4) : add(sig(ys, v), -1);
    return { cs, ce, ps, pe, ys, ye, parcial };
  }
  const R = () => rango(S.sel, S.v, S.max);
  const en = (r, a, b) => r.fecha >= a && r.fecha <= b;
  const sum = (arr, f) => arr.reduce((s, r) => s + (f ? f(r) : r.monto), 0);

  function filtrar(rows) {
    const q = S.q.trim().toLowerCase();
    return rows.filter((r) => (!S.cat || r.categoria === S.cat) && (!S.sen || r.senalada === 'Sí') && (!q || r.proveedor.toLowerCase().includes(q) || r.rfc.toLowerCase().includes(q)));
  }
  function serie(rows, val, v, hasta, n) {
    const m = new Map();
    rows.forEach((r) => { const k = inicio(r.fecha, v); m.set(k, (m.get(k) || 0) + val(r)); });
    const out = []; let c = inicio(hasta, v);
    for (let i = 0; i < n; i++) { out.unshift({ k: c, y: m.get(c) || 0 }); c = ant(c, v); }
    return out;
  }
  const N = { dia: 30, semana: 16, mes: 13, anio: 6 };
  // Nómina: los recibos se timbran en bloque al cierre del mes. Por día/semana se reparte cada recibo
  // entre los días del mes en que se timbró (estimado) para ver cuánto corresponde a cada semana.
  const prorr = () => S.v === 'dia' || S.v === 'semana';
  function amtN(x, a, b) {
    if (!prorr()) return en(x, a, b) ? x.neto : 0;
    const m0 = x.fecha.slice(0, 7) + '-01', m1 = add(sig(m0, 'mes'), -1);
    const lo = a > m0 ? a : m0, hi = b < m1 ? b : m1;
    if (lo > hi) return 0;
    return x.neto * (dias(lo, hi) + 1) / (dias(m0, m1) + 1);
  }
  function serieN(rows, v, hasta, n) {
    const out = []; let c = inicio(hasta, v);
    for (let i = 0; i < n; i++) { const e = add(sig(c, v), -1); out.unshift({ k: c, y: rows.reduce((s, x) => s + amtN(x, c, e), 0) }); c = ant(c, v); }
    return out;
  }

  /* ---------- gráficas (SVG) ---------- */
  function spark(pts, color) {
    const W = 120, H = 36; if (!pts.length) return '';
    const mx = Math.max(...pts.map((p) => p.y), 1);
    const xs = (i) => (pts.length === 1 ? W / 2 : i * (W - 4) / (pts.length - 1) + 2);
    const ys = (y) => H - 3 - (y / mx) * (H - 8);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + xs(i).toFixed(1) + ' ' + ys(p.y).toFixed(1)).join(' ');
    const last = pts[pts.length - 1];
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${xs(pts.length - 1)}" cy="${ys(last.y)}" r="3" fill="${color}"/></svg>`;
  }
  // Barras apiladas con selección al tocar; la barra elegida (periodo seleccionado) se resalta.
  function barras(el, pts, capas, v, onPick) {
    const W = el.clientWidth || 340, H = 190, top = 22, bot = 22;
    const tot = (p) => capas.reduce((s, c) => s + Math.max(0, p[c.k] || 0), 0);
    const mx = Math.max(...pts.map(tot), 1);
    const bw = (W - 8) / pts.length, gap = Math.min(6, bw * 0.25);
    const every = Math.max(1, Math.ceil(pts.length / Math.floor(W / 44)));
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Barras por periodo"><line x1="4" x2="${W - 4}" y1="${H - bot}" y2="${H - bot}" class="eje"/>`;
    pts.forEach((p, i) => {
      const x = 4 + i * bw + gap / 2, w = Math.max(2, bw - gap); let acc = 0;
      const elegido = p.k === S.sel;
      capas.forEach((c) => {
        const val = Math.max(0, p[c.k] || 0); const h = (val / mx) * (H - top - bot);
        s += `<rect x="${x.toFixed(1)}" y="${(H - bot - acc - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${c.color}" opacity="${elegido || !S.sel ? 1 : 0.35}"/>`;
        acc += h;
      });
      if ((pts.length - 1 - i) % every === 0) s += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="tk${elegido ? ' on' : ''}">${esc(etiqueta(p.k, v, true))}</text>`;
      s += `<rect class="hit" data-k="${p.k}" x="${(4 + i * bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" fill="transparent"/>`;
    });
    const sel = pts.find((p) => p.k === S.sel) || pts[pts.length - 1];
    if (sel) { const i = pts.indexOf(sel); const x = 4 + i * bw + bw / 2; s += `<text x="${Math.min(W - 34, Math.max(34, x))}" y="${Math.max(12, H - bot - (tot(sel) / mx) * (H - top - bot) - 6)}" text-anchor="middle" class="val">${esc(short(tot(sel)))}</text>`; }
    s += '</svg>';
    el.innerHTML = s;
    $$('.hit', el).forEach((h) => h.addEventListener('click', () => onPick(h.getAttribute('data-k'))));
  }
  const delta = (p, bueno) => {
    if (p == null || !isFinite(p)) return '<span class="dl flat">sin comparación</span>';
    const up = p > 0.5, dn = p < -0.5; const cls = !up && !dn ? 'flat' : (up === (bueno === 'sube') ? 'good' : 'bad');
    return `<span class="dl ${cls}">${up ? '▲' : dn ? '▼' : '•'} ${Math.abs(p).toFixed(1)}%</span>`;
  };

  /* ---------- pantallas ---------- */
  function pintarControles() {
    $$('.seg button').forEach((b) => { const on = b.dataset.v === S.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    const sel = $('#periodo'); const ps = periodos(S.v);
    sel.innerHTML = ps.map((k) => `<option value="${k}"${k === S.sel ? ' selected' : ''}>${esc(etiqueta(k, S.v))}</option>`).join('');
    $('#periodo-txt').innerHTML = esc(etiqueta(S.sel, S.v)) + (R().parcial ? '<small>en curso</small>' : '');
    const i = ps.indexOf(S.sel);
    $('#prev').disabled = i >= ps.length - 1; $('#next').disabled = i <= 0;
    $$('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
    $$('.pantalla').forEach((p) => { p.hidden = p.id !== 'p-' + S.tab; });
    const chips = [];
    if (S.cat) chips.push(`<button class="chip" data-quitar="cat">${esc(S.cat)} ✕</button>`);
    if (S.sen) chips.push('<button class="chip" data-quitar="sen">Solo señaladas ✕</button>');
    if (S.q) chips.push(`<button class="chip" data-quitar="q">“${esc(S.q)}” ✕</button>`);
    $('#chips').innerHTML = chips.join(''); $('#chips').hidden = !chips.length;
    $$('#chips .chip').forEach((c) => c.addEventListener('click', () => { const k = c.dataset.quitar; if (k === 'q') { S.q = ''; $('#buscar').value = ''; } else S[k] = k === 'sen' ? false : ''; render(); }));
    $('#sen').checked = S.sen; $('#cat').value = S.cat;
  }

  function resumen() {
    const r = R(); const v = S.v;
    const gas = filtrar(S.fac).filter((x) => S.cat === FUEL || x.categoria !== FUEL);
    const fuel = S.fac.filter((x) => x.categoria === FUEL);
    const nom = S.nom; const rn = rango(S.sel, v, S.nmax > S.max ? S.nmax : S.max);
    const tarjetas = [
      { id: 'gasto', t: 'Gasto sin combustible', a: sum(gas.filter((x) => en(x, r.cs, r.ce))), b: sum(gas.filter((x) => en(x, r.ps, r.pe))), s: serie(gas, (x) => x.monto, v, r.ce, 12), c: '#0A84FF', bueno: 'baja', tab: 'gastos' },
      { id: 'comb', t: 'Compras de combustible', a: sum(fuel.filter((x) => en(x, r.cs, r.ce))), b: sum(fuel.filter((x) => en(x, r.ps, r.pe))), s: serie(fuel, (x) => x.monto, v, r.ce, 12), c: '#FF9F0A', bueno: 'sube', tab: 'combustible' },
      { id: 'nom', t: prorr() ? 'Nómina (estimada)' : 'Nómina pagada', a: sum(nom, (x) => amtN(x, rn.cs, rn.ce)), b: sum(nom, (x) => amtN(x, rn.ps, rn.pe)), s: serieN(nom, v, rn.ce, 12), c: '#5E5CE6', bueno: 'baja', tab: 'nomina' },
      { id: 'sen', t: 'Gastos señalados', a: sum(gas.filter((x) => x.senalada === 'Sí' && en(x, r.cs, r.ce))), b: sum(gas.filter((x) => x.senalada === 'Sí' && en(x, r.ps, r.pe))), s: serie(gas.filter((x) => x.senalada === 'Sí'), (x) => x.monto, v, r.ce, 12), c: '#FF3B30', bueno: 'baja', tab: 'gastos', sen: true },
      { id: 'cash', t: 'Pagado en efectivo', a: sum(gas.filter((x) => x.forma_pago === 'Efectivo' && en(x, r.cs, r.ce))), b: sum(gas.filter((x) => x.forma_pago === 'Efectivo' && en(x, r.ps, r.pe))), s: serie(gas.filter((x) => x.forma_pago === 'Efectivo'), (x) => x.monto, v, r.ce, 12), c: '#FF9500', bueno: 'baja', tab: 'facturas' },
    ];
    const cmp = r.parcial ? 'vs. mismos días del periodo anterior' : 'vs. periodo anterior';
    $('#p-resumen').innerHTML = `
      <p class="nota">${esc(etiqueta(r.cs, v))}${r.parcial ? ' (en curso, hasta el ' + esc(fechaCorta(r.ce)) + ')' : ''}. Flechas: ${esc(cmp)}. Verde = bueno, rojo = malo.</p>
      <div class="tarjetas">${tarjetas.map((k) => `
        <button class="kpi" data-ir="${k.tab}"${k.sen ? ' data-sen="1"' : ''}>
          <span class="kt">${esc(k.t)}</span>
          <span class="kv">${esc(short(k.a))}</span>
          <span class="kf">${delta(pct(k.a, k.b), k.bueno)}<span class="ka">antes ${esc(short(k.b))}</span></span>
          ${spark(k.s, k.c)}
        </button>`).join('')}</div>
      <div class="card"><div class="card-h"><h2>Gasto sin combustible</h2><span class="sub">Toca una barra para cambiar de periodo</span></div>
        <div class="leyenda"><i style="background:#0A84FF"></i>Normal <i style="background:#FF3B30"></i>Señalado</div>
        <div class="chart" id="ch-gasto"></div></div>`;
    const pts = serie(gas, (x) => x.monto, v, S.max, N[v]).map((p, i, a) => p);
    const sen = new Map(serie(gas.filter((x) => x.senalada === 'Sí'), (x) => x.monto, v, S.max, N[v]).map((p) => [p.k, p.y]));
    barras($('#ch-gasto'), pts.map((p) => ({ k: p.k, normal: p.y - (sen.get(p.k) || 0), sen: sen.get(p.k) || 0 })), [{ k: 'normal', color: '#0A84FF' }, { k: 'sen', color: '#FF3B30' }], v, elegir);
    $$('#p-resumen .kpi').forEach((b) => b.addEventListener('click', () => { if (b.dataset.sen) S.sen = true; S.tab = b.dataset.ir; render(); window.scrollTo({ top: 0 }); }));
  }

  function gastos() {
    const r = R(); const v = S.v;
    const base = filtrar(S.fac).filter((x) => x.categoria !== FUEL || S.cat === FUEL);
    const cats = new Map();
    base.forEach((x) => { if (!cats.has(x.categoria)) cats.set(x.categoria, []); cats.get(x.categoria).push(x); });
    const lista = Array.from(cats, ([c, rows]) => {
      const a = sum(rows.filter((x) => en(x, r.cs, r.ce))), b = sum(rows.filter((x) => en(x, r.ps, r.pe)));
      return { c, rows, a, b, p: pct(a, b), s: serie(rows, (x) => x.monto, v, r.ce, 12) };
    }).filter((x) => x.a || x.b).sort((x, y) => y.a - x.a);
    const total = sum(lista, (x) => x.a);
    $('#p-gastos').innerHTML = `
      <div class="card resumen-total"><span class="kt">Total ${esc(etiqueta(r.cs, v))}</span><span class="kv grande">${esc(money(total))}</span>
        <span class="kf">${delta(pct(total, sum(lista, (x) => x.b)), 'baja')}<span class="ka">sin combustible para venta</span></span></div>
      <p class="nota">Cada gasto con su tendencia de los últimos 12 periodos. Toca uno para ver sus proveedores y facturas.</p>
      <div class="lista-cats">${lista.map((x, i) => `
        <div class="cat" data-i="${i}">
          <button class="cat-h" aria-expanded="false">
            <span class="cat-n">${esc(x.c.replace('Señalado: ', ''))}${x.c.startsWith('Señalado') ? '<em class="tag r">señalado</em>' : ''}</span>
            <span class="cat-v">${esc(short(x.a))}</span>
            <span class="cat-d">${delta(x.p, 'baja')}</span>
            ${spark(x.s, x.c.startsWith('Señalado') ? '#FF3B30' : '#0A84FF')}
          </button>
          <div class="cat-b" hidden></div>
        </div>`).join('') || '<p class="vacio">Sin gastos en este periodo con estos filtros.</p>'}</div>`;
    $$('#p-gastos .cat').forEach((el) => {
      const x = lista[+el.dataset.i]; const head = $('.cat-h', el), body = $('.cat-b', el);
      head.addEventListener('click', () => {
        const abierto = !body.hidden; body.hidden = abierto; head.setAttribute('aria-expanded', !abierto);
        if (abierto) return;
        const provs = new Map(); x.rows.filter((f) => en(f, r.cs, r.ce)).forEach((f) => provs.set(f.proveedor, (provs.get(f.proveedor) || 0) + f.monto));
        const top = Array.from(provs).sort((a, b) => b[1] - a[1]).slice(0, 8);
        body.innerHTML = `<div class="chart" data-c></div>
          <div class="mini-h">Proveedores en ${esc(etiqueta(r.cs, v))}</div>
          ${top.map(([p, m]) => `<div class="fila"><span>${esc(p)}</span><b>${esc(money(m))}</b></div>`).join('') || '<p class="vacio">Sin facturas en este periodo.</p>'}
          <button class="btn-sec" data-ver>Ver facturas de este gasto</button>`;
        barras($('[data-c]', body), serie(x.rows, (f) => f.monto, v, S.max, N[v]).map((p) => ({ k: p.k, y: p.y })), [{ k: 'y', color: x.c.startsWith('Señalado') ? '#FF3B30' : '#0A84FF' }], v, elegir);
        $('[data-ver]', body).addEventListener('click', () => { S.cat = x.c; S.tab = 'facturas'; render(); window.scrollTo({ top: 0 }); });
      });
    });
  }

  function combustible() {
    const r = R(); const v = S.v;
    const f = S.fac.filter((x) => x.categoria === FUEL);
    const a = sum(f.filter((x) => en(x, r.cs, r.ce))), b = sum(f.filter((x) => en(x, r.ps, r.pe))), y = sum(f.filter((x) => en(x, r.ys, r.ye)));
    const pa = pct(a, y);
    $('#p-combustible').innerHTML = `
      <div class="card resumen-total"><span class="kt">Compras de combustible · ${esc(etiqueta(r.cs, v))}</span><span class="kv grande">${esc(money(a))}</span>
        <div class="dos"><div><span class="ka">Contra el periodo anterior</span>${delta(pct(a, b), 'sube')}</div><div><span class="ka">Contra hace un año</span>${delta(pa, 'sube')}</div></div>
        <p class="frase">${pa == null ? 'No hay datos del mismo periodo de hace un año.' : pa >= 0 ? 'Vas creciendo contra el mismo periodo del año pasado.' : 'Vas cayendo contra el mismo periodo del año pasado.'}${r.parcial ? ' Se comparan los mismos días porque el periodo va en curso.' : ''}</p></div>
      <div class="card"><div class="card-h"><h2>Por ${esc({ dia: 'día', semana: 'semana', mes: 'mes', anio: 'año' }[v])}</h2><span class="sub">Distribuidora Hamse y Pemex</span></div><div class="chart" id="ch-comb"></div></div>`;
    barras($('#ch-comb'), serie(f, (x) => x.monto, v, S.max, N[v]).map((p) => ({ k: p.k, y: p.y })), [{ k: 'y', color: '#FF9F0A' }], v, elegir);
  }

  function nomina() {
    const v = S.v; const r = rango(S.sel, v, S.nmax > S.max ? S.nmax : S.max);
    const q = S.q.trim().toLowerCase();
    const rows = S.nom.filter((x) => !q || x.trabajador.toLowerCase().includes(q) || x.rfc.toLowerCase().includes(q));
    const A = (x) => amtN(x, r.cs, r.ce);
    const cur = rows.filter((x) => A(x) > 0);
    const t = sum(cur, A), tp = sum(rows, (x) => amtN(x, r.ps, r.pe));
    const sem = sum(cur.filter((x) => x.periodicidad === 'Semanal'), A), qui = sum(cur.filter((x) => x.periodicidad === 'Quincenal'), A);
    const fam = sum(cur.filter((x) => x.grupo !== 'Resto del personal'), A);
    const per = new Map(); cur.forEach((x) => { const o = per.get(x.rfc) || { n: x.trabajador, g: x.grupo, p: x.periodicidad, t: 0, c: 0, rec: [] }; o.t += A(x); o.c++; o.rec.push(x); per.set(x.rfc, o); });
    const lista = Array.from(per.values()).sort((a, b) => b.t - a.t);
    const pf = t ? fam / t * 100 : 0;
    $('#p-nomina').innerHTML = `
      ${prorr() ? '<p class="nota aviso">Monto estimado: la gasolinera timbra los recibos en bloque al cierre del mes, así que cada recibo se reparte entre los días del mes en que se timbró. Mes y Año muestran los montos exactos.</p>' : ''}
      <div class="card resumen-total"><span class="kt">Nómina${prorr() ? ' estimada' : ''} · ${esc(etiqueta(r.cs, v))}</span><span class="kv grande">${esc(money(t))}</span>
        <span class="kf">${delta(pct(t, tp), 'baja')}<span class="ka">antes ${esc(short(tp))}</span></span>
        <div class="dos"><div><span class="ka">Semanal</span><b>${esc(short(sem))}</b></div><div><span class="ka">Quincenal</span><b>${esc(short(qui))}</b></div></div>
        <div class="barra-fam"><i style="width:${pf.toFixed(1)}%"></i></div><span class="ka">A familiares: <b>${pf.toFixed(0)}%</b> (${esc(short(fam))}) · ${lista.length} personas con recibo</span></div>
      <div class="card"><div class="card-h"><h2>Nómina por periodo</h2><span class="sub">Fecha de timbrado del recibo</span></div>
        <div class="leyenda"><i style="background:#5E5CE6"></i>Semanal <i style="background:#64D2FF"></i>Quincenal <i style="background:#C7C7CC"></i>Otra</div><div class="chart" id="ch-nom"></div></div>
      <div class="card"><div class="card-h"><h2>Trabajadores</h2><span class="sub">Toca uno para ver sus recibos</span></div>
        ${lista.map((o, i) => `<div class="per" data-i="${i}"><button class="per-h"><span class="av${o.g !== 'Resto del personal' ? ' fam' : ''}">${esc(o.n.split(' ').slice(0, 2).map((w) => w[0]).join(''))}</span>
          <span class="per-n">${esc(o.n)}<small>${esc(o.p)} · ${o.c} recibo${o.c === 1 ? '' : 's'}${prorr() ? ' del mes' : ''}${o.g !== 'Resto del personal' ? ' · familia' : ''}</small></span><b>${esc(money(o.t))}</b></button><div class="per-b" hidden></div></div>`).join('') || '<p class="vacio">Sin recibos en este periodo.</p>'}
      </div>`;
    const s1 = new Map(serieN(rows.filter((x) => x.periodicidad === 'Semanal'), v, r.ce, N[v]).map((p) => [p.k, p.y]));
    const s2 = new Map(serieN(rows.filter((x) => x.periodicidad === 'Quincenal'), v, r.ce, N[v]).map((p) => [p.k, p.y]));
    barras($('#ch-nom'), serieN(rows, v, r.ce, N[v]).map((p) => ({ k: p.k, a: s1.get(p.k) || 0, b: s2.get(p.k) || 0, c: p.y - (s1.get(p.k) || 0) - (s2.get(p.k) || 0) })), [{ k: 'a', color: '#5E5CE6' }, { k: 'b', color: '#64D2FF' }, { k: 'c', color: '#C7C7CC' }], v, elegir);
    $$('#p-nomina .per').forEach((el) => { const o = lista[+el.dataset.i]; $('.per-h', el).addEventListener('click', () => { const b = $('.per-b', el); b.hidden = !b.hidden; if (!b.hidden) b.innerHTML = o.rec.sort((a, c) => (a.fecha < c.fecha ? 1 : -1)).map((x) => `<div class="fila"><span>${esc(fechaCorta(x.fecha))}</span><b>${esc(money2(x.neto))}</b></div>`).join(''); }); });
  }

  function facturas() {
    const r = R();
    const rows = filtrar(S.fac).filter((x) => en(x, r.cs, r.ce)).sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.monto - a.monto));
    const tot = sum(rows);
    $('#p-facturas').innerHTML = `
      <div class="card resumen-total"><span class="kt">Facturas · ${esc(etiqueta(r.cs, S.v))}</span><span class="kv grande">${rows.length}</span><span class="ka">por ${esc(money(tot))}${S.cat ? ' en ' + esc(S.cat) : ''}</span></div>
      <div class="card lista-fac">${rows.slice(0, 300).map((x, i) => `
        <div class="fac" data-i="${i}"><button class="fac-h"><span class="fac-f">${esc(fechaCorta(x.fecha))}</span>
          <span class="fac-n">${esc(x.proveedor)}<small>${esc(x.categoria)}${x.senalada === 'Sí' ? ' · <em class="tag r">señalada</em>' : ''}${x.forma_pago === 'Efectivo' ? ' · <em class="tag c">efectivo</em>' : ''}</small></span>
          <b>${esc(money2(x.monto))}</b></button><div class="fac-b" hidden></div></div>`).join('') || '<p class="vacio">Sin facturas en este periodo con estos filtros.</p>'}
        ${rows.length > 300 ? '<p class="nota">Se muestran las 300 más recientes. Usa el buscador o una categoría para ver el resto.</p>' : ''}</div>`;
    $$('#p-facturas .fac').forEach((el) => { const x = rows[+el.dataset.i]; $('.fac-h', el).addEventListener('click', () => {
      const b = $('.fac-b', el); b.hidden = !b.hidden;
      if (!b.hidden) b.innerHTML = [['Proveedor', x.proveedor], ['RFC', x.rfc], ['Fecha', fechaCorta(x.fecha)], ['Monto', money2(x.monto)], ['Categoría', x.categoria], ['Forma de pago', x.forma_pago], ['Concepto', x.concepto || 'Sin XML todavía'], ['Señalada en la auditoría', x.senalada], ['Folio fiscal', x.uuid]].map(([k, val]) => `<div class="det"><span>${esc(k)}</span><span>${esc(val)}</span></div>`).join('');
    }); });
  }

  function elegir(k) { S.sel = k; render(); }

  function render() {
    if (!S.sel) return;
    pintarControles();
    ({ resumen, gastos, combustible, nomina, facturas })[S.tab]();
  }

  function cambiarVista(v) {
    const ref = S.sel ? (S.sel > S.max ? S.max : S.sel) : S.max;
    S.v = v; S.sel = inicio(v === 'dia' && S.v !== 'dia' ? S.max : ref, v);
    if (S.sel > inicio(S.max, v)) S.sel = inicio(S.max, v);
  }

  function enlazar() {
    $$('.seg button').forEach((b) => b.addEventListener('click', () => { const actual = S.sel === inicio(S.max, S.v); const ref = actual ? S.max : (S.v === 'dia' ? S.sel : add(sig(S.sel, S.v), -1)); S.v = b.dataset.v; S.sel = inicio(ref > S.max ? S.max : ref, S.v); render(); }));
    $('#prev').addEventListener('click', () => { const ps = periodos(S.v); const i = ps.indexOf(S.sel); if (i < ps.length - 1) { S.sel = ps[i + 1]; render(); } });
    $('#next').addEventListener('click', () => { const ps = periodos(S.v); const i = ps.indexOf(S.sel); if (i > 0) { S.sel = ps[i - 1]; render(); } });
    $('#hoy').addEventListener('click', () => { S.sel = inicio(S.max, S.v); render(); });
    $('#periodo').addEventListener('change', (e) => { S.sel = e.target.value; render(); });
    let t; $('#buscar').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { S.q = e.target.value; render(); }, 250); });
    $('#sen').addEventListener('change', (e) => { S.sen = e.target.checked; render(); });
    $('#cat').addEventListener('change', (e) => { S.cat = e.target.value; render(); });
    $$('.tabbar button').forEach((b) => b.addEventListener('click', () => { S.tab = b.dataset.tab; render(); window.scrollTo({ top: 0 }); }));
    let w = window.innerWidth; window.addEventListener('resize', () => { if (Math.abs(window.innerWidth - w) > 40) { w = window.innerWidth; render(); } });
  }

  window.PCApp = {
    cargar(p) {
      S.fac = d3.csvParse(p.facturas).filter((r) => r.estado === 'Vigente').map((r) => ({ ...r, monto: +r.monto }));
      S.nom = d3.csvParse(p.nomina).map((r) => ({ ...r, neto: +r.neto }));
      S.max = S.fac.reduce((a, r) => (r.fecha > a ? r.fecha : a), '');
      S.min = S.fac.reduce((a, r) => (r.fecha < a ? r.fecha : a), '9999');
      S.nmax = S.nom.reduce((a, r) => (r.fecha > a ? r.fecha : a), '');
      const cats = Array.from(new Set(S.fac.map((r) => r.categoria))).sort();
      $('#cat').innerHTML = '<option value="">Todas las categorías</option>' + cats.map((c) => `<option>${esc(c)}</option>`).join('');
      if (!S.sel) S.sel = inicio(S.max, S.v);
      if (!this._ok) { enlazar(); this._ok = true; }
      render();
    },
  };
})();
