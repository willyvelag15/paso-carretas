/* Motor del tablero de la gasolinera: misma API que usa la página (dash.data, dash.calc, dash.draw, dash.params). */
(function () {
  const datasets = {};
  const calcs = {};
  const draws = {};
  const onDatas = [];
  const defaults = { vista: 'mes', cat: '', sen: false, q: '' };
  let params = Object.assign({}, defaults);
  let listo = false;
  let pendiente = false;

  function data(id) {
    if (!listo) return { status: 'loading', data: [] };
    if (datasets[id]) return { status: 'ok', data: datasets[id] };
    const c = calcs[id];
    if (c) {
      if (c.cache === undefined) {
        try { c.cache = c.fn(...c.inputs.map((i) => data(i).data)); }
        catch (e) { console.error('calc', id, e); c.cache = []; }
      }
      return { status: 'ok', data: c.cache };
    }
    return { status: 'missing', data: [] };
  }

  function runDraw(name) {
    const fn = draws[name];
    if (!fn) return;
    document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
      if (el.closest('[hidden]')) return;
      if (!listo) { el.textContent = '—'; return; }
      try { fn(el); } catch (e) { console.error('draw', name, e); }
    });
  }

  function render() {
    pendiente = false;
    Object.values(calcs).forEach((c) => { c.cache = undefined; });
    onDatas.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    Object.keys(draws).forEach(runDraw);
  }
  function pedir() { if (!pendiente) { pendiente = true; requestAnimationFrame(render); } }

  window.dash = {
    data,
    calc(id, o) { calcs[id] = { fn: o.fn, inputs: o.inputs || [] }; },
    draw(name, fn) { if (typeof fn === 'function') draws[name] = fn; runDraw(name); },
    onData(fn) { onDatas.push(fn); try { fn(); } catch (e) { console.error(e); } },
    setLink() {},
    refresh() {},
    colors: ['#0A84FF', '#FF9F0A', '#5E5CE6', '#30D158', '#FF375F', '#64D2FF'],
    params() { return params; },
    setParams(o) { params = Object.assign({}, params, o); Object.keys(params).forEach((k) => { if (params[k] === null) params[k] = defaults[k] === undefined ? '' : defaults[k]; }); pedir(); },
    resetParams() { params = Object.assign({}, defaults); pedir(); },
    cargar(paquete) {
      Object.keys(datasets).forEach((k) => delete datasets[k]);
      Object.assign(datasets, paquete.datasets || {});
      listo = true;
      render();
    },
    vaciar() { listo = false; Object.keys(datasets).forEach((k) => delete datasets[k]); render(); },
  };

  let t;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(pedir, 150); });
})();
