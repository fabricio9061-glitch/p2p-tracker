/* ═══════════════════════════════════════════════════════════════════════════
   SIMULACIONES DE ESCENARIOS (v8.6.1)
   ═══════════════════════════════════════════════════════════════════════════
   Carga el código real de la app (src/js) sin navegador ni Firebase y prueba
   secuencias de uso: ingresos, transferencias entre cuentas, compras con pago
   dividido, ventas, egresos, ediciones, borrados y recuperaciones.

   Después de CADA paso se revisa que:
     · ninguna cuenta haya quedado en negativo en ningún momento del libro;
     · el saldo de cada cuenta sea la suma de sus registros;
     · ninguna venta ni salida de USDT haya usado USDT que no había;
     · el USDT de la billetera sea igual a lo que queda en los lotes;
     · si algo se rechazó, no haya cambiado nada.

   Uso:  node probar-escenarios.mjs            (escenarios + 300 simulaciones)
         node probar-escenarios.mjs 2000       (más simulaciones al azar)
   ═══════════════════════════════════════════════════════════════════════════ */
import fs from 'fs';
import vm from 'vm';
import path from 'path';

const DIR_JS = path.join(process.cwd(), 'src', 'js');
if (!fs.existsSync(DIR_JS)) { console.error('Corré esto desde la raíz del proyecto.'); process.exit(1); }
const archivos = fs.readdirSync(DIR_JS).filter(f => /^\d\d-.*\.js$/.test(f)).sort();
const codigo = archivos.map(f => [f, fs.readFileSync(path.join(DIR_JS, f), 'utf8')]);

/* Un navegador de mentira: alcanza para que el código cargue */
function crearApp() {
    const nada = () => new Proxy(function () {}, {
        get: (t, k) => k === Symbol.toPrimitive ? () => '' : (k === 'value' || k === 'textContent' || k === 'innerHTML') ? '' : nada(),
        apply: () => nada(), set: () => true
    });
    const guardado = {};
    const ctx = {
        console: { log() {}, warn() {}, error() {}, info() {} },
        setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
        performance, MutationObserver: class { observe() {} disconnect() {} },
        document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, createElement: () => nada(), body: nada(), documentElement: nada(), readyState: 'loading' },
        localStorage: { getItem: k => guardado[k] ?? null, setItem: (k, v) => { guardado[k] = String(v); }, removeItem: k => { delete guardado[k]; } },
        navigator: { onLine: true, userAgent: 'node' }, location: { href: '', reload() {} },
        addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), requestAnimationFrame: () => 0
    };
    ctx.window = ctx; ctx.self = ctx;
    vm.createContext(ctx);
    for (const [f, src] of codigo) vm.runInContext(src, ctx, { filename: f });
    vm.runInContext(`
        globalThis.AppState=AppState;
        guardaOptimista=function(){};enqueueSync=function(){};actualizarVista=function(){};
        AppState.datos=crearDatosVacios();inicializarBancos();
        Object.values(AppState.datos.bancos).forEach(b=>{b.saldoApertura=0;b.saldo=0});
    `, ctx);
    return ctx;
}

/* ─── Revisiones independientes (no usan el código que se está probando) ─── */
const r2 = n => Math.round(n * 100) / 100;
const TOL = 0.011;
function marca(ev) { return String(ev.fecha || '') + 'T' + String(ev.hora || '00:00') + '|' + String(Number(ev.id) || 0).padStart(20, '0'); }

function efectoBancos(tipo, ev) {
    const d = {}, s = (c, m) => { if (c && m) d[c] = r2((d[c] || 0) + m); };
    if (tipo === 'ajustesSaldo') s(ev.cuenta, ev.delta || 0);
    else if (tipo === 'operaciones') {
        const total = r2((+ev.monto || 0) + (+ev.comisionBanco || 0));
        if (ev.tipo === 'compra') {
            if (Array.isArray(ev.aportes) && ev.aportes.length) {
                let cub = 0; ev.aportes.forEach(a => { s(a.banco, -a.monto); cub = r2(cub + a.monto); });
                if (total - cub >= 0.005) s(ev.banco, -(total - cub));
            } else s(ev.banco, -total);
        } else s(ev.banco, +ev.monto || 0);
    } else if (tipo === 'movimientos') {
        if (ev.tipoCuenta !== 'usdt') s(ev.banco, ev.tipoMovimiento === 'ingreso' ? ev.monto : -ev.monto);
    } else if (tipo === 'transferencias') { s(ev.origen, -((ev.monto || 0) + (ev.comision || 0))); s(ev.destino, ev.monto || 0); }
    else if (tipo === 'conversiones') { s(ev.origen, -(ev.montoOrigen || 0)); s(ev.destino, ev.montoDestino || 0); }
    return d;
}

function revisar(app) {
    const D = app.AppState.datos, fallas = [];
    /* 1 · Libro de cada cuenta: nunca en negativo, y termina en el saldo */
    const lineas = {};
    ['operaciones', 'movimientos', 'transferencias', 'conversiones', 'ajustesSaldo'].forEach(t => (D[t] || []).forEach(ev => {
        const ef = efectoBancos(t, ev);
        for (const c in ef) (lineas[c] = lineas[c] || []).push({ k: marca(ev), v: ef[c], t, ev });
    }));
    for (const c of Object.keys(D.bancos)) {
        const l = (lineas[c] || []).sort((a, b) => a.k < b.k ? -1 : 1);
        let s = Number(D.bancos[c].saldoApertura) || 0;
        for (const x of l) {
            s = r2(s + x.v);
            if (s < -TOL) { fallas.push(`${c} queda en ${s} en ${x.k} (${x.t} ${x.ev.tipo || x.ev.tipoMovimiento || ''})`); break; }
        }
        if (Math.abs(r2(s) - r2(D.bancos[c].saldo)) > TOL) fallas.push(`${c}: el libro suma ${s} y la tarjeta muestra ${D.bancos[c].saldo}`);
    }
    /* 2 · USDT: ninguna venta o salida sin inventario */
    D.operaciones.filter(o => o.tipo === 'venta').forEach(o => {
        const av = r2(o.usdt + (o.comisionPlataforma || 0));
        const usado = r2((o.consumedLots || []).reduce((s, x) => s + x.amount, 0));
        if (usado < av - TOL) fallas.push(`venta ${o.fecha} ${o.hora}: salieron ${av} USDT pero solo había ${usado}`);
    });
    D.movimientos.filter(m => m.tipoCuenta === 'usdt' && m.tipoMovimiento === 'egreso').forEach(m => {
        const usado = r2((m.consumedLots || []).reduce((s, x) => s + x.amount, 0));
        if (usado < m.monto - TOL) fallas.push(`egreso USDT ${m.fecha}: salieron ${m.monto} pero había ${usado}`);
    });
    /* 3 · La billetera es lo que queda en los lotes */
    const enLotes = r2(D.lotes.reduce((s, l) => s + l.disponible, 0));
    if (Math.abs(enLotes - D.saldoUsdt) > TOL) fallas.push(`USDT ${D.saldoUsdt} pero los lotes suman ${enLotes}`);
    D.lotes.forEach(l => { if (l.disponible > l.cantidad + TOL || l.disponible < -TOL) fallas.push(`lote ${l.id} con disponible ${l.disponible} de ${l.cantidad}`); });
    /* 4 · La verificación de la propia app */
    const inf = app.reconciliarTodo();
    if (!inf.ok) fallas.push('reconciliarTodo: ' + JSON.stringify(inf.imposibles.concat(inf.duplicados.map(d => d.motivo))));
    return fallas;
}
const foto = app => JSON.stringify(['operaciones', 'movimientos', 'transferencias', 'conversiones', 'ajustesSaldo'].map(t => app.AppState.datos[t].map(x => x.id + ':' + x.monto + ':' + x.fecha + x.hora).sort()));

/* ─── Escenarios escritos a mano ─── */
let total = 0, malos = 0;
function caso(nombre, fn) {
    total++;
    const app = createSafe();
    try { fn(app, paso(app)); console.log('  ✓ ' + nombre); }
    catch (e) { malos++; console.log('  ✗ ' + nombre + '\n      ' + e.message); }
}
function createSafe() { return crearApp(); }
function paso(app) {
    return (accion, esperado) => {
        const antes = foto(app);
        const r = accion(app);
        if (esperado === true && !r.ok) throw new Error('Se esperaba que se pudiera y dijo: ' + (r.error || r.confirmar));
        if (esperado === false && r.ok) throw new Error('Se esperaba que lo frenara y lo dejó pasar');
        if (!r.ok && foto(app) !== antes) throw new Error('Lo rechazó pero cambió los datos');
        const f = revisar(app);
        if (f.length) throw new Error(f.join(' · '));
        return r;
    };
}
const saldo = (app, c) => app.AppState.datos.bancos[c].saldo;
const ig = (c, monto, fecha, hora, desc) => a => a.guardarMovimiento({ tipoMovimiento: 'ingreso', cuenta: c, monto, descripcion: desc || '', fecha, hora });
const eg = (c, monto, fecha, hora, desc) => a => a.guardarMovimiento({ tipoMovimiento: 'egreso', cuenta: c, monto, descripcion: desc || '', fecha, hora });
const tr = (o, d, monto, fecha, hora) => a => a.guardarTransferencia({ origen: o, destino: d, monto, fecha, hora });
const compra = (aportes, monto, tasa, fecha, hora, cb) => a => a.guardarOperacion({ tipo: 'compra', monto, tasa, comisionPct: 0, comisionBanco: cb || 0, ...(aportes.length > 1 ? { aportes: aportes.map(([banco, m]) => ({ banco, monto: m })) } : { banco: aportes[0][0] }), fecha, hora });
const venta = (banco, monto, tasa, fecha, hora) => a => a.guardarOperacion({ tipo: 'venta', monto, tasa, banco, comisionPct: 0, fecha, hora });
const borrar = (ent, r) => a => a.eliminarRegistro(ent, r.id);
const igual = (a, b, que) => { if (Math.abs(a - b) > TOL) throw new Error(`${que}: dio ${a} y debía ser ${b}`); };

console.log('\nEscenarios:');

/* Base de casi todos: préstamo de 100.000 en Santander, 40.000 pasan a BBVA y
   se compran 2.000 USDT a 40 pagando 50.000 desde Santander y 30.000 desde BBVA */
function base(app, p) {
    const prestamo = p(ig('Santander', 100000, '2026-11-20', '10:00', 'Préstamo'), true);
    const t = p(tr('Santander', 'BBVA', 40000, '2026-11-20', '11:00'), true);
    const c = p(compra([['Santander', 50000], ['BBVA', 30000]], 80000, 40, '2026-11-21', '10:00'), true);
    return { prestamo, t, c };
}

caso('Préstamo, repartir, comprar con pago dividido: saldos correctos', (app, p) => {
    base(app, p);
    igual(saldo(app, 'Santander'), 10000, 'Santander'); igual(saldo(app, 'BBVA'), 10000, 'BBVA');
    igual(app.AppState.datos.saldoUsdt, 2000, 'USDT');
});
caso('Borrar el préstamo con los USDT todavía comprados: se frena', (app, p) => {
    const { prestamo } = base(app, p);
    const r = p(borrar('movimientos', prestamo), false);
    if (!/Santander/.test(r.error)) throw new Error('El aviso no nombra la cuenta: ' + r.error);
});
caso('Borrar la transferencia que pagó la parte de BBVA: se frena', (app, p) => {
    const { t } = base(app, p);
    p(borrar('transferencias', t), false);
});
caso('Comprar, vender, y borrar el préstamo sin plata de sobra: se frena', (app, p) => {
    const { prestamo } = base(app, p);
    p(venta('Santander', 82000, 41, '2026-11-22', '10:00'), true);
    igual(saldo(app, 'Santander'), 92000, 'Santander tras la venta');
    p(borrar('movimientos', prestamo), false);
});
caso('Comprar, vender, más ingresos DESPUÉS, y borrar el préstamo: se frena (la compra se habría pagado sin plata)', (app, p) => {
    const { prestamo } = base(app, p);
    p(venta('Santander', 82000, 41, '2026-11-22', '10:00'), true);
    p(ig('Santander', 50000, '2026-11-23', '10:00', 'Sueldo'), true);
    p(ig('BBVA', 50000, '2026-11-23', '10:00', 'Sueldo'), true);
    /* Al final sobraría plata, pero el 20 y el 21 las cuentas habrían quedado
       en negativo: esa compra se pagó con el préstamo */
    const r = p(borrar('movimientos', prestamo), false);
    if (!/habría quedado/.test(r.error)) throw new Error('El aviso no dice cuándo: ' + r.error);
});
caso('Ingreso nuevo ANTES de todo y después borrar el préstamo: se puede, y nada queda mal', (app, p) => {
    const { prestamo } = base(app, p);
    p(venta('Santander', 82000, 41, '2026-11-22', '10:00'), true);
    p(ig('Santander', 100000, '2026-11-19', '09:00', 'Ahorros'), true);
    p(borrar('movimientos', prestamo), true);
    igual(saldo(app, 'Santander'), 92000, 'Santander');
    const v = app.AppState.datos.operaciones.find(o => o.tipo === 'venta');
    igual(v.ganancia, 2000, 'Ganancia de la venta (no depende del préstamo)');
});
caso('Borrar el préstamo no cambia la ganancia ni los lotes', (app, p) => {
    const { prestamo } = base(app, p);
    p(ig('Santander', 100000, '2026-11-19', '09:00', 'Ahorros'), true);
    const antes = JSON.stringify(app.AppState.datos.lotes);
    p(borrar('movimientos', prestamo), true);
    if (JSON.stringify(app.AppState.datos.lotes) !== antes) throw new Error('Cambiaron los lotes');
});
caso('Borrar la venta y después el préstamo: sigue frenado por la compra', (app, p) => {
    const { prestamo } = base(app, p);
    const v = p(venta('Santander', 82000, 41, '2026-11-22', '10:00'), true);
    p(borrar('operaciones', v), true);
    p(borrar('movimientos', prestamo), false);
});
caso('Borrar la compra con los USDT ya vendidos: se frena', (app, p) => {
    const { c } = base(app, p);
    p(venta('Santander', 82000, 41, '2026-11-22', '10:00'), true);
    p(borrar('operaciones', c), false);
});
caso('Borrar venta, compra y recién ahí el préstamo: se puede y todo vuelve a cero', (app, p) => {
    const { prestamo, t, c } = base(app, p);
    const v = p(venta('Santander', 82000, 41, '2026-11-22', '10:00'), true);
    p(borrar('operaciones', v), true); p(borrar('operaciones', c), true);
    p(borrar('transferencias', t), true); p(borrar('movimientos', prestamo), true);
    igual(saldo(app, 'Santander'), 0, 'Santander'); igual(app.AppState.datos.saldoUsdt, 0, 'USDT');
});
caso('Recuperar el préstamo de Eliminados vuelve todo como estaba', (app, p) => {
    const { prestamo, t, c } = base(app, p);
    p(borrar('operaciones', c), true); p(borrar('transferencias', t), true);
    const r = p(borrar('movimientos', prestamo), true);
    p(a => a.restaurarEliminado(r.clave), true);
    igual(saldo(app, 'Santander'), 100000, 'Santander');
});
caso('Recuperar una compra borrada cuando esa plata ya se gastó: se frena', (app, p) => {
    const { c } = base(app, p);
    const r = p(borrar('operaciones', c), true);
    p(eg('Santander', 60000, '2026-11-25', '10:00', 'Alquiler'), true);
    p(a => a.restaurarEliminado(r.clave), false);
});
caso('Bajar el monto del préstamo por debajo de lo usado: se frena', (app, p) => {
    const { prestamo } = base(app, p);
    p(a => a.guardarMovimiento({ tipoMovimiento: 'ingreso', cuenta: 'Santander', monto: 80000, descripcion: 'Préstamo' }, { id: prestamo.id }), false);
    p(a => a.guardarMovimiento({ tipoMovimiento: 'ingreso', cuenta: 'Santander', monto: 95000, descripcion: 'Préstamo' }, { id: prestamo.id }), true);
    igual(saldo(app, 'Santander'), 5000, 'Santander');
});
caso('Correr el préstamo a una fecha posterior a la compra: se frena', (app, p) => {
    const { prestamo } = base(app, p);
    p(a => a.guardarMovimiento({ tipoMovimiento: 'ingreso', cuenta: 'Santander', monto: 100000, descripcion: 'Préstamo', fecha: '2026-11-22', hora: '10:00' }, { id: prestamo.id }), false);
});
caso('Pasar el préstamo a otra cuenta: se frena', (app, p) => {
    const { prestamo } = base(app, p);
    p(a => a.guardarMovimiento({ tipoMovimiento: 'ingreso', cuenta: 'Itau', monto: 100000, descripcion: 'Préstamo' }, { id: prestamo.id }), false);
});
caso('Compra con fecha anterior al préstamo: se frena', (app, p) => {
    p(ig('Santander', 100000, '2026-11-20', '10:00', 'Préstamo'), true);
    p(compra([['Santander', 50000]], 50000, 40, '2026-11-19', '10:00'), false);
});
caso('Préstamo y compra en el mismo minuto: el orden de carga manda', (app, p) => {
    p(ig('Santander', 100000, '2026-11-20', '10:00', 'Préstamo'), true);
    p(compra([['Santander', 30000], ['Santander', 20000]], 50000, 40, '2026-11-20', '10:00'), true);
});
caso('Pago dividido con comisión del banco: se cobra una sola vez', (app, p) => {
    base(app, p);
    p(compra([['Santander', 5050], ['BBVA', 5000]], 10000, 40, '2026-11-21', '12:00', 50), true);
    igual(saldo(app, 'Santander'), 4950, 'Santander'); igual(saldo(app, 'BBVA'), 5000, 'BBVA');
});
caso('Pago dividido que no cubre el total: se frena', (app, p) => {
    base(app, p);
    p(compra([['Santander', 5000], ['BBVA', 4000]], 10000, 40, '2026-11-21', '12:00'), false);
});
caso('Pago dividido entre pesos y dólares: se frena', (app, p) => {
    base(app, p);
    p(a => a.guardarMovimiento({ tipoMovimiento: 'ingreso', cuenta: 'Zelle', monto: 500, fecha: '2026-11-20', hora: '09:00' }), true);
    p(compra([['Santander', 5000], ['Zelle', 100]], 5100, 40, '2026-11-21', '12:00'), false);
});
caso('Editar una compra dividida para pagarla de una sola cuenta sin plata: se frena', (app, p) => {
    const { c } = base(app, p);
    p(a => a.guardarOperacion({ tipo: 'compra', monto: 80000, tasa: 40, comisionPct: 0, banco: 'BBVA' }, { id: c.id }), false);
});
caso('Editar una compra dividida a otro reparto válido', (app, p) => {
    const { c } = base(app, p);
    p(a => a.guardarOperacion({ tipo: 'compra', monto: 80000, tasa: 40, comisionPct: 0, aportes: [{ banco: 'Santander', monto: 55000 }, { banco: 'BBVA', monto: 25000 }] }, { id: c.id }), true);
    igual(saldo(app, 'Santander'), 5000, 'Santander'); igual(saldo(app, 'BBVA'), 15000, 'BBVA');
});
caso('Préstamo (categoría compensada) y su devolución: borrar el préstamo deja la devolución como gasto', (app, p) => {
    const { prestamo } = base(app, p);
    p(ig('Santander', 100000, '2026-11-19', '09:00', 'Ahorros'), true);
    const dev = p(eg('Santander', 5000, '2026-11-25', '10:00', 'Préstamo'), true);
    const m = () => app.AppState.datos.movimientos.find(x => x.id === dev.id);
    igual(m().compensado || 0, 5000, 'Devolución compensada con el préstamo');
    p(borrar('movimientos', prestamo), true);
    igual(m().compensado || 0, 0, 'Sin préstamo, la devolución ya no se compensa');
});
caso('Reembolso: un egreso de Hotel y después entra más con Hotel, el resto es ganancia', (app, p) => {
    base(app, p);
    const e = p(eg('Santander', 2000, '2026-11-22', '02:25', 'Hotel'), true);
    const i = p(ig('Santander', 2169, '2026-11-24', '11:28', 'Hotel'), true);
    const m = id => app.AppState.datos.movimientos.find(x => x.id === id);
    igual(m(e.id).compensado || 0, 2000, 'El egreso queda devuelto');
    igual(m(i.id).reembolso || 0, 2000, 'El ingreso devuelve el egreso');
    const g = app.sumarGanancia(app.registrosParaGanancia().filter(x => x.ent === 'movimientos'));
    igual(g.egresos, 0, 'El hotel ya no es gasto'); igual(g.reembolsos, 169, 'Lo de más es ganancia'); igual(g.neta, 169, 'Neta');
    p(borrar('movimientos', i), true);
    igual(m(e.id).compensado || 0, 0, 'Sin el reembolso vuelve a ser gasto');
});
caso('Después del reembolso sale otra vez con Hotel: primero se usa lo de más', (app, p) => {
    base(app, p);
    p(eg('Santander', 2000, '2026-11-22', '02:25', 'Hotel'), true);
    const i = p(ig('Santander', 2169, '2026-11-24', '11:28', 'Hotel'), true);
    const e2 = p(eg('Santander', 888, '2026-11-25', '10:00', 'Hotel'), true);
    const m = id => app.AppState.datos.movimientos.find(x => x.id === id);
    igual(m(e2.id).compensado || 0, 169, 'El egreso nuevo usa los 169 a favor');
    igual(m(i.id).sobrante || 0, 0, 'Ya no queda sobrante');
    const g = app.sumarGanancia(app.registrosParaGanancia().filter(x => x.ent === 'movimientos'));
    igual(g.reembolsos, 0, 'Sin ganancia por reembolso'); igual(g.egresos, -719, 'Gasto neto de Hotel'); igual(g.neta, -719, 'Neta');
    const ec = app.egresosPorCategoria('2026-11-01', '2026-11-30');
    igual(ec.total, 719, 'Egresos por categoría sin lo devuelto');
    p(borrar('movimientos', e2), true);
    igual(m(i.id).sobrante || 0, 169, 'Sin el egreso nuevo vuelve el sobrante');
});
caso('Egresos por categoría no cuenta lo compensado de Préstamo', (app, p) => {
    base(app, p);
    p(eg('Santander', 5000, '2026-11-25', '10:00', 'Préstamo'), true);
    const ec = app.egresosPorCategoria('2026-11-01', '2026-11-30');
    igual(ec.total, 0, 'La devolución del préstamo no es gasto');
});
caso('Reembolso parcial y sin egresos previos no es ganancia', (app, p) => {
    base(app, p);
    p(ig('Santander', 500, '2026-11-21', '09:00', 'Taxi'), true);
    const e = p(eg('Santander', 1000, '2026-11-22', '10:00', 'Taxi'), true);
    p(ig('Santander', 300, '2026-11-23', '10:00', 'Taxi'), true);
    const g = app.sumarGanancia(app.registrosParaGanancia().filter(x => x.ent === 'movimientos'));
    igual(g.egresos, -700, 'Solo se devolvió 300'); igual(g.reembolsos, 0, 'Nada de más');
});
caso('Categoría compensada al revés: primero sale y después entra', (app, p) => {
    base(app, p);
    const e = p(eg('Santander', 3000, '2026-11-22', '10:00', 'Empresa'), true);
    p(ig('Santander', 5000, '2026-11-23', '10:00', 'Empresa'), true);
    const e2 = p(eg('Santander', 1500, '2026-11-24', '10:00', 'Empresa'), true);
    const m = id => app.AppState.datos.movimientos.find(x => x.id === id);
    igual(m(e.id).compensado || 0, 3000, 'El primer egreso se compensa con lo que entró después');
    igual(m(e2.id).compensado || 0, 1500, 'El resto sigue pendiente para el siguiente');
    const g = app.sumarGanancia(app.registrosParaGanancia().filter(x => x.ent === 'movimientos'));
    igual(g.reembolsos, 0, 'En una compensada lo de más no es ganancia'); igual(g.egresos, 0, 'Sin gasto');
});
caso('Corrección de saldo y después borrar el préstamo: se frena', (app, p) => {
    const { prestamo } = base(app, p);
    p(venta('Santander', 82000, 41, '2026-11-22', '10:00'), true);
    p(a => a.corregirSaldo('Santander', 92000 + 300, 'Interés'), true);
    p(borrar('movimientos', prestamo), false);
});
caso('Egreso de USDT y luego borrar la compra que los dio: se frena', (app, p) => {
    const { c } = base(app, p);
    p(a => a.guardarMovimiento({ tipoMovimiento: 'egreso', cuenta: 'USDT', monto: 100, descripcion: 'Pago', fecha: '2026-11-22', hora: '10:00' }), true);
    p(borrar('operaciones', c), false);
});

caso('El aviso dice con qué se usó la plata del préstamo', (app, p) => {
    const { prestamo } = base(app, p);
    p(venta('Santander', 82000, 41, '2026-11-22', '10:00'), true);
    p(ig('Santander', 100000, '2026-11-23', '10:00', 'Sueldo'), true);
    const r = p(borrar('movimientos', prestamo), false);
    if (!/con la transferencia a BBVA/.test(r.error)) throw new Error('No dice en qué se usó: ' + r.error);
});
caso('Ingreso de USDT con un costo fuera de lugar: pregunta, se marca y se corrige', (app, p) => {
    base(app, p);
    const d = { tipoMovimiento: 'ingreso', cuenta: 'USDT', monto: 69.99, tasaRef: 69.99, fecha: '2026-11-22', hora: '22:52' };
    const antes = foto(app);
    if (!app.guardarMovimiento(d, {}).confirmar) throw new Error('No preguntó por el costo');
    if (foto(app) !== antes) throw new Error('Preguntó, pero cambió los datos');
    const r = app.guardarMovimiento(d, { forzar: true });
    const lote = () => app.AppState.datos.lotes.find(l => String(l.id) === String(r.id));
    if (!r.ok || !(app.loteCostoRaro(lote()) > 0)) throw new Error('El lote guardado no queda marcado');
    const ref = app.loteCostoRaro(lote());
    p(a => a.guardarMovimiento({ ...d, tasaRef: ref }, { id: r.id }), true);
    igual(lote().precioCompra, ref, 'Costo del lote corregido');
    igual(app.loteCostoRaro(lote()), 0, 'Marca después de corregir');
});
caso('Cuenta nueva con saldo inicial: se pueden cargar compras de días anteriores', (app, p) => {
    const c = p(a => a.crearCuenta({ banco: 'Prex', nombre: 'Prex ahorro', saldo: 50000 }), true);
    igual(saldo(app, c.clave), 50000, 'Saldo inicial');
    p(compra([[c.clave, 30000], ['Santander', 0]].filter(x => x[1]), 30000, 40, '2026-11-15', '10:00'), true);
    igual(saldo(app, c.clave), 20000, 'Después de la compra');
    p(compra([[c.clave, 30000]], 30000, 40, '2026-11-16', '10:00'), false);
});

/* ─── Simulaciones al azar ─── */
const N = Number(process.argv[2]) || 300;
console.log(`\nSimulaciones al azar (${N}):`);
let semilla = 12345;
const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
const uno = l => l[Math.floor(azar() * l.length)];
const CUENTAS = ['Santander', 'BBVA', 'Itau', 'BROU'];
const montoR = (a, b) => Math.round(a + azar() * (b - a));
/* El reloj avanza como en la vida real, y a veces se carga algo de días atrás */
let reloj = 0;
const cuando = () => {
    let t = reloj;
    if (azar() < 0.2) t = Math.max(0, reloj - Math.floor(azar() * 4000));
    else reloj = t = reloj + 15 + Math.floor(azar() * 300);
    const d = new Date(Date.UTC(2026, 10, 1, 8, 0) + t * 60000);
    return { fecha: d.toISOString().slice(0, 10), hora: d.toISOString().slice(11, 16) };
};
const resumen = {};
const anotar = (k, ok) => { const x = resumen[k] = resumen[k] || [0, 0]; x[ok ? 0 : 1]++; };
let fallasAzar = 0, falsos = 0;
for (let s = 0; s < N; s++) {
    const app = crearApp(), D = app.AppState.datos, log = [];
    const sal = c => D.bancos[c].saldo, conPlata = () => CUENTAS.filter(c => sal(c) > 1000);
    reloj = 0;
    let error = null;
    for (let i = 0; i < 50 && !error; i++) {
        const q = azar(), { fecha: f, hora: h } = cuando();
        let nombre, fn;
        if (q < 0.15) { nombre = 'ingreso'; fn = ig(uno(CUENTAS), montoR(5000, 120000), f, h, uno(['Préstamo', 'Empresa', 'Sueldo', ''])); }
        else if (q < 0.25) {
            nombre = 'transferencia'; const cp = conPlata(); if (!cp.length) continue;
            const o = uno(cp); fn = tr(o, uno(CUENTAS.filter(c => c !== o)), Math.round(sal(o) * (0.2 + azar() * 0.9)), f, h);
        }
        else if (q < 0.42) {
            nombre = 'compra dividida'; const cp = conPlata().sort(() => azar() - .5).slice(0, 1 + Math.floor(azar() * 3)); if (!cp.length) continue;
            const ap = cp.map(c => [c, Math.round(sal(c) * (0.3 + azar() * 0.8))]), m = ap.reduce((x, y) => x + y[1], 0);
            const cb = azar() < 0.2 ? 20 : 0; if (cb) ap[0][1] += cb;
            const tasa = 39 + Math.round(azar() * 300) / 100, cpct = uno([0, 0.14]);
            fn = a => a.guardarOperacion({ tipo: 'compra', monto: m, tasa, comisionPct: cpct, comisionBanco: cb, ...(ap.length > 1 ? { aportes: ap.map(([banco, x]) => ({ banco, monto: x })) } : { banco: ap[0][0] }), fecha: f, hora: h });
        }
        else if (q < 0.57) {
            nombre = 'venta'; if (D.saldoUsdt < 10) continue;
            const tasa = 40 + Math.round(azar() * 300) / 100, cpct = uno([0, 0.14]);
            const monto = Math.round(D.saldoUsdt * (0.3 + azar() * 0.8) * tasa), banco = uno(CUENTAS);
            fn = a => a.guardarOperacion({ tipo: 'venta', monto, tasa, banco, comisionPct: cpct, fecha: f, hora: h });
        }
        else if (q < 0.64) {
            nombre = 'egreso'; const cp = conPlata(); if (!cp.length) continue;
            const c = uno(cp); fn = eg(c, Math.round(sal(c) * (0.1 + azar() * 0.6)), f, h, uno(['Préstamo', 'Empresa', 'Alquiler']));
        }
        else if (q < 0.68) {
            nombre = 'USDT'; const sale = azar() < 0.5 && D.saldoUsdt > 10;
            const monto = sale ? Math.round(D.saldoUsdt * azar() * 1.1) + 1 : montoR(5, 200), ganado = !sale && azar() < 0.5;
            fn = a => a.guardarMovimiento({ tipoMovimiento: sale ? 'egreso' : 'ingreso', cuenta: 'USDT', monto, ganado, tasaRef: 40, descripcion: 'Binance', fecha: f, hora: h });
        }
        else if (q < 0.80) {
            nombre = 'borrar'; const ent = uno(['movimientos', 'movimientos', 'operaciones', 'transferencias']);
            const l = D[ent]; if (!l.length) continue;
            const r = uno(l); nombre = 'borrar ' + (r.tipo || r.tipoMovimiento || 'transferencia');
            fn = a => a.eliminarRegistro(ent, r.id);
        }
        else if (q < 0.85) {
            nombre = 'recuperar'; const l = D.eliminados || []; if (!l.length) continue;
            const k = uno(l).k; fn = a => a.restaurarEliminado(k);
        }
        else if (q < 0.93) {
            /* Dólares: conversión de pesos a Zelle, compra y venta en Zelle */
            const z = sal('Zelle'), k = azar();
            if (k < 0.4 || z < 50) {
                nombre = 'conversión'; const cp = conPlata(); if (!cp.length) continue;
                const o = uno(cp), monto = Math.round(sal(o) * (0.2 + azar() * 0.9));
                fn = a => a.guardarTransferencia({ origen: o, destino: 'Zelle', monto, tasa: 40, fecha: f, hora: h });
            } else if (k < 0.7) {
                nombre = 'compra en dólares'; const monto = Math.round(z * (0.3 + azar() * 0.8));
                fn = a => a.guardarOperacion({ tipo: 'compra', monto, tasa: 1.02, comisionPct: 0, banco: 'Zelle', fecha: f, hora: h });
            } else {
                nombre = 'venta en dólares'; const u = a0 => a0.usdtDisponibleEn('USD'); const monto = Math.round(u(app) * (0.3 + azar() * 0.8) * 1.04);
                if (!(monto > 0)) continue;
                fn = a => a.guardarOperacion({ tipo: 'venta', monto, tasa: 1.04, comisionPct: 0, banco: 'Zelle', fecha: f, hora: h });
            }
        }
        else if (q < 0.95) {
            nombre = 'borrar'; const ent = uno(['ajustesSaldo', 'conversiones']);
            const l = D[ent]; if (!l.length) continue;
            const r = uno(l); nombre = 'borrar ' + (ent === 'ajustesSaldo' ? 'corrección' : 'conversión');
            fn = a => a.eliminarRegistro(ent, r.id);
        }
        else if (q < 0.97) {
            nombre = 'corregir saldo'; const c = uno(CUENTAS);
            const real = Math.round(sal(c) * (0.9 + azar() * 0.2));
            fn = a => a.corregirSaldo(c, real, 'Ajuste');
        }
        else {
            const l = D.movimientos.concat(D.operaciones); if (!l.length) continue;
            const r = uno(l), cambiaFecha = azar() < 0.5, monto = cambiaFecha ? r.monto : Math.round(r.monto * (0.5 + azar()));
            const fh = cambiaFecha ? { fecha: f, hora: h } : {};
            nombre = cambiaFecha ? 'editar fecha' : 'editar monto';
            fn = r.tipoMovimiento
                ? a => a.guardarMovimiento({ tipoMovimiento: r.tipoMovimiento, cuenta: r.tipoCuenta === 'usdt' ? 'USDT' : r.banco, monto, ganado: r.ganado, tasaRef: r.tasaRef, descripcion: r.descripcion, ...fh }, { id: r.id })
                : a => a.guardarOperacion({ tipo: r.tipo, monto, tasa: r.tasa, banco: r.banco, aportes: r.aportes, comisionPct: r.comisionPct, comisionBanco: r.comisionBanco, ...fh }, { id: r.id });
        }
        const antes = foto(app);
        let r;
        try { r = fn(app); } catch (e) { error = `${nombre}: se rompió (${e.message})`; break; }
        anotar(nombre, r.ok);
        log.push(`${nombre} → ${r.ok ? 'ok' : 'frenado: ' + (r.error || r.confirmar || '').split('\n')[0]}`);
        if (!r.ok && foto(app) !== antes) error = `${nombre}: lo rechazó pero cambió los datos`;
        /* Si lo frenó por saldo, ¿de verdad habría quedado algo en negativo?
           Se prueba lo mismo en una copia sin la revisión previa. */
        if (!r.ok && r.negativo && !error) {
            const copia = crearApp();
            copia.AppState.datos = JSON.parse(JSON.stringify(D));
            copia.revisarNegativos = () => [];
            const r2_ = fn(copia);
            if (r2_.ok && !revisar(copia).length) {
                falsos++;
                if (falsos <= 5) console.log(`  ✗ simulación ${s + 1}: frenó «${nombre}» sin motivo: ${r.error.split('\n')[0]}\n      últimos pasos: ${log.slice(-4).join(' | ')}`);
            }
        }
        const fallas = revisar(app);
        if (fallas.length) error = `${nombre}: ${fallas.join(' · ')}`;
    }
    if (error) {
        fallasAzar++;
        if (fallasAzar <= 5) console.log(`  ✗ simulación ${s + 1}: ${error}\n      últimos pasos: ${log.slice(-4).join(' | ')}`);
    }
}
console.log('  Acciones (hechas / frenadas): ' + Object.entries(resumen).map(([k, [a, b]]) => `${k} ${a}/${b}`).join(', '));
if (falsos) console.log(`  ✗ ${falsos} veces frenó algo que no dejaba nada en negativo`);
if (!fallasAzar) console.log(`  ✓ ${N} simulaciones sin ningún problema`);
else console.log(`  ✗ ${fallasAzar} de ${N} simulaciones encontraron un problema`);

console.log(`\nEscenarios: ${total - malos} de ${total} bien.`);
process.exit(malos || fallasAzar || falsos ? 1 : 0);
