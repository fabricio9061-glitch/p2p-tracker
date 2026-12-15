/* ═══════════════════════════════════════════════════════════════════════════
   §23 — MÁS: ANÁLISIS, TUS DATOS Y AJUSTES (v8.0.0)
   ═══════════════════════════════════════════════════════════════════════════
   Resumen del mes, calendario de ganancias, egresos por categoría, la
   verificación de que todo cuadre, copias de seguridad, archivo de meses
   viejos, comisión de Binance, categorías y novedades. */
PANTALLAS.mas={pintar:pintarMas};

function opc(accion,icono,texto,o){
    o=o||{};
    return'<button type="button" class="opc'+(o.peligro?' peligro':'')+'" data-a="'+accion+'"'+(o.datos||'')+'>'+ico(icono)+
        '<span class="t">'+escHtml(texto)+(o.sub?'<small>'+escHtml(o.sub)+'</small>':'')+'</span>'+
        (o.valor!==undefined?'<span class="v">'+o.valor+'</span>':'')+(o.sinFlecha?'':ico('sig','ch'))+'</button>';
}
function pintarMas(){
    const c=$('masCuerpo');if(!c||!AppState.datos||!AppState.currentUser)return;
    const d=AppState.datos;
    const usuario=emailToUser(AppState.currentUser.email||'');
    const g=calcularGananciaDiaria(),mes=getMesActivo();
    let gMes=0;Object.entries(g).forEach(([f,v])=>{if(f.startsWith(mes))gMes=roundMoney(gMes+v)});
    const ver=AppState.ui.verificacion;
    const meses=Object.keys((d._archivoIndex&&d._archivoIndex.meses)||{}).filter(m=>/^\d{4}-\d{2}$/.test(m));
    const verVal=ver?'<span style="display:flex;align-items:center;gap:6px;color:'+(ver.ok?'var(--sube)':'var(--baja)')+';font-weight:600"><span class="punto'+(ver.ok?'':' mal')+'"></span>'+(ver.ok?'Cuadra':'Revisar')+'</span>':undefined;
    c.innerHTML=
        '<div class="bloque usuario"><span class="avatar" aria-hidden="true">'+escHtml((usuario[0]||'U').toUpperCase())+'</span>'+
        '<div><b>'+escHtml(usuario)+'</b><span>Tus datos se guardan en tu cuenta</span></div></div>'+
        '<h2 class="grupo">Análisis</h2><div class="bloque">'+
            opc('resumen','resumen','Resumen del mes',{valor:escHtml(dinero(gMes,'UYU',{signo:true}))})+
            opc('calendario','calendario','Calendario de ganancias')+
            opc('egresos-cat','torta','Egresos por categoría')+
        '</div>'+
        '<h2 class="grupo">Tus datos</h2><div class="bloque">'+
            opc('verificar','escudo','Verificar que todo cuadre',{valor:verVal})+
            opc('exportar','exportar','Exportar una copia')+
            opc('importar','importar','Importar una copia')+
            opc('copias','restaurar','Copias automáticas',{sub:'Las 3 últimas, en este teléfono'})+
            opc('archivar','archivar','Archivar meses anteriores')+
            (meses.length?opc('meses-archivados','caja','Meses archivados',{valor:String(meses.length)}):'')+
        '</div>'+
        '<h2 class="grupo">Ajustes</h2><div class="bloque">'+
            /* v8.1.0 — Con cuentas en dólares se ven las dos comisiones */
            opc('comision','porcentaje','Comisión de Binance',hayBancosUSD()
                ?{sub:'En pesos '+pctTxt(comisionConfigurada('UYU'))+', en dólares '+pctTxt(comisionConfigurada('USD'))}
                :{valor:escHtml(pctTxt(comisionConfigurada('UYU')))})+
            opc('categorias','etiqueta','Categorías',{valor:String(Object.keys(catalogoCategorias()).length)})+
            opc('novedades','campana','Novedades',{valor:'versión '+escHtml(CONFIG.APP_VERSION.split('.').slice(0,2).join('.'))})+
        '</div>'+
        '<div class="bloque" style="margin-top:24px">'+opc('salir','salir','Cerrar sesión',{sinFlecha:true})+'</div>'+
        '<div class="bloque" style="margin-top:12px">'+opc('borrar-todo','papelera','Borrar todos los datos',{sinFlecha:true,peligro:true})+'</div>'+
        '<p class="version">Registro P2P '+escHtml(CONFIG.APP_VERSION)+'</p>';
}

/* ─── Resumen del mes ──────────────────────────────────────────────────── */
/* La ganancia sale de la misma regla que en todas las pantallas
   (aporteAGanancia): ventas, comisiones del banco, egresos y correcciones de
   saldo; lo de dólares, aparte. Así el día, el mes, el calendario y el
   registro dan lo mismo. trs y ajs: transferencias y correcciones (si no se
   pasan, las que hay en memoria). */
function resumenMes(mes,ops,movs,trs,ajs){
    const dias=diasDelMes(mes),porDia=new Array(dias).fill(0),egrDia=new Array(dias).fill(null);
    let comUsdt=0,comPesos=0;
    const compras={n:0,monto:0,usdt:0},ventas={n:0,monto:0,usdt:0};
    const delMes=x=>x&&String(x.fecha||'').startsWith(mes);
    const lista=[];
    (ops||[]).forEach(o=>{if(delMes(o))lista.push({ent:'operaciones',rec:o})});
    (movs||[]).forEach(m=>{if(delMes(m))lista.push({ent:'movimientos',rec:m})});
    (trs||AppState.datos.transferencias||[]).forEach(t=>{if(delMes(t))lista.push({ent:'transferencias',rec:t})});
    (ajs||AppState.datos.ajustesSaldo||[]).forEach(a=>{if(delMes(a))lista.push({ent:'ajustesSaldo',rec:a})});
    const t=sumarGanancia(lista);
    lista.forEach(x=>{
        const a=aporteAGanancia(x.ent,x.rec);
        if(a&&a.parte!=='dolares'){const i=(parseInt(x.rec.fecha.slice(8,10),10)||1)-1;porDia[i]=roundMoney(porDia[i]+a.v)}
    });
    (ops||[]).forEach(o=>{
        if(!delMes(o)||(o.moneda||'UYU')==='USD')return;
        const k=o.tipo==='compra'?compras:ventas;
        k.n++;k.monto=roundMoney(k.monto+(Number(o.monto)||0));k.usdt=roundMoney(k.usdt+(Number(o.usdt)||0));
        const cp=Number(o.comisionPlataforma)||0;
        comUsdt=roundMoney(comUsdt+cp);comPesos=roundMoney(comPesos+cp*(Number(o.tasa)||0));
    });
    const cats={};
    (movs||[]).forEach(m=>{
        if(!delMes(m)||m.tipoMovimiento!=='egreso')return;
        const i=(parseInt(m.fecha.slice(8,10),10)||1)-1;
        const v=gastoDeEgreso(m);if(!(v>=0.005))return; /* v8.8.1 — sin lo compensado */
        const k=m.descripcion?tagKey(m.descripcion):'';
        if(!cats[k])cats[k]={nombre:m.descripcion||'sin categoría',total:0,n:0};
        cats[k].total=roundMoney(cats[k].total+v);cats[k].n++;
        if(!egrDia[i]||v>egrDia[i].v)egrDia[i]={v,nombre:m.descripcion||'un egreso'};
    });
    return{mes,dias,porDia,egrDia,partes:t,ganOps:t.ventas,egresos:roundMoney(-t.egresos),neta:t.neta,ganUSD:t.dolares,comUsdt,comPesos,compras,ventas,
           categorias:Object.values(cats).sort((a,b)=>b.total-a.total)};
}
/* Las partes de la ganancia, como renglones "nombre / cifra" (v8.3.0) */
function htmlPartesGanancia(t,o){
    o=o||{};
    const ks=PARTES_GANANCIA.filter(k=>k==='ventas'||k==='egresos'||Math.abs(t[k])>=0.005);
    let h=ks.map(k=>o.enLinea
        ?'<span>'+NOMBRE_PARTE[k]+' <b class="'+(k==='ventas'||k==='ganados'||k==='reembolsos'||k==='correcciones'?claseSigno(t[k]):'')+'">'+dinero(t[k],'UYU',{signo:k!=='egresos'&&k!=='comisiones'})+'</b></span>'
        :'<span>'+NOMBRE_PARTE[k]+'</span><span class="'+(k==='ventas'||k==='ganados'||k==='reembolsos'||k==='correcciones'?claseSigno(t[k]):'')+'">'+dinero(t[k],'UYU',{signo:k!=='egresos'&&k!=='comisiones'})+'</span>').join('');
    if(t.hayDolares&&Math.abs(t.dolares)>=0.005)h+=o.enLinea
        ?'<span>En dólares <b class="'+claseSigno(t.dolares)+'">'+dinero(t.dolares,'USD',{signo:true})+'</b></span>'
        :'<span>En dólares</span><span class="'+claseSigno(t.dolares)+'">'+dinero(t.dolares,'USD',{signo:true})+'</span>';
    return h;
}
function mesesConDatos(){
    const s=new Set([getMesActivo()]);
    ['operaciones','movimientos'].forEach(e=>(AppState.datos[e]||[]).forEach(x=>{if(x&&x.fecha)s.add(x.fecha.slice(0,7))}));
    Object.keys((AppState.datos._archivoIndex&&AppState.datos._archivoIndex.meses)||{}).forEach(m=>{if(/^\d{4}-\d{2}$/.test(m))s.add(m)});
    return[...s].sort();
}
function mesArchivado(mes){
    const idx=AppState.datos._archivoIndex&&AppState.datos._archivoIndex.meses;
    if(!idx||!idx[mes])return false;
    return!(AppState.datos.operaciones||[]).some(o=>o&&String(o.fecha||'').startsWith(mes));
}
function navMes(mes,accion){
    const ms=mesesConDatos();
    const ant=ms.filter(m=>m<mes).pop(),sig=ms.find(m=>m>mes);
    return'<div class="mes-nav"><button type="button" data-a="'+accion+'" data-mes="'+(ant||'')+'" aria-label="Mes anterior"'+(ant?'':' disabled')+'>'+ico('volver')+'</button>'+
        '<h1>'+escHtml(nombreMesLargo(mes))+'</h1><button type="button" data-a="'+accion+'" data-mes="'+(sig||'')+'" aria-label="Mes siguiente"'+(sig?'':' disabled')+'>'+ico('sig')+'</button></div><span class="espacio-44"></span>';
}
ACC['resumen']=()=>abrirResumen(getMesActivo());
function abrirResumen(mes,o){
    o=o||{};
    abrirCapa({tipo:'vista',etiqueta:'Resumen del mes',clave:'resumen',reemplazar:!!o.reemplazar,
        montar(cont,capa){capa.mes=mes;capa.archivo={};pintarResumen(cont,capa)},
        actualizar(cont,capa){pintarResumen(cont,capa)}});
}
ACC['resumen-mes']=t=>{const c=capaDe(t);if(!c||!t.dataset.mes)return;c.mes=t.dataset.mes;pintarResumen(c.cont,c);c.cont.scrollTop=0};
function pintarResumen(cont,capa){
    const mes=capa.mes,arch=mesArchivado(mes);
    let html=cabVista('',{centro:navMes(mes,'resumen-mes')})+'<div class="vista-cuerpo">';
    let r=null;
    if(arch){
        const cargado=capa.archivo[mes];
        if(cargado)r=resumenMes(mes,cargado.ops,cargado.movimientos,cargado.transferencias);
        else{
            const s=AppState.datos._archivoIndex.meses[mes]||{};
            const tG=dinero(s.ganancia||0,'UYU',{signo:true});
            html+='<section><div class="heroe-rot">Ganancia de las operaciones</div><div class="heroe-cifra cifra '+claseSigno(s.ganancia||0)+' '+tamCifra(tG,10,13)+'" style="font-size:56px">'+tG+'</div></section>'+
                '<div class="bloque datos-linea" style="padding:6px 16px;margin-top:22px">'+
                    dato('Compraste',dinero(s.montoCompras||0,'UYU'))+dato('Vendiste',dinero(s.montoVentas||0,'UYU'))+dato('Operaciones',String(s.ops||0))+'</div>'+
                '<p class="texto-ayuda">Este mes está archivado. Para ver el detalle por día, los egresos y las categorías hay que traerlo de internet.</p>'+
                '<button type="button" class="btn gris" style="margin-top:12px" data-a="resumen-cargar">Ver el detalle</button>';
            cont.innerHTML=html+'</div>';
            return;
        }
    }else r=resumenMes(mes,AppState.datos.operaciones,AppState.datos.movimientos);
    const tN=dinero(r.neta,'UYU',{signo:true});
    const hoy=getUDateStr();
    html+='<section><div class="heroe-rot">Ganancia neta del mes</div><div class="heroe-cifra cifra '+claseSigno(r.neta)+' '+tamCifra(tN,10,13)+'" style="font-size:56px">'+tN+'</div>'+
        '<div class="heroe-desglose">'+htmlPartesGanancia(r.partes)+'</div>';
    /* Barras por día */
    const max=Math.max(1,...r.porDia.map(Math.abs));
    html+='<div class="mes-barras" style="--dias:'+r.dias+'" role="img" aria-label="Ganancia de cada día de '+escHtml(nombreMes(mes))+'">'+r.porDia.map((v,i)=>{
        const f=mes+'-'+String(i+1).padStart(2,'0');
        const h=Math.abs(v)>=0.005?Math.max(2,Math.round(Math.abs(v)/max*40)):0;
        return'<div class="col'+(f===hoy?' hoy':'')+(f>hoy?' futuro':'')+'"><div class="arr">'+(v>0&&h?'<div class="b" style="height:'+h+'px"></div>':'')+'</div><div class="eje"></div>'+
            '<div class="aba">'+(v<0&&h?'<div class="bn" style="height:'+h+'px"></div>':'')+'</div></div>';
    }).join('')+'</div>';
    const marcas=[1,8,15,22,29].filter(x=>x<=r.dias);
    html+='<div class="mes-ejes" style="--dias:'+r.dias+'">'+marcas.map(x=>'<span style="grid-column:'+x+'">'+x+'</span>').join('')+'</div></section>';
    /* Mejor y peor día */
    let mejor=-1,peor=-1;
    r.porDia.forEach((v,i)=>{if(Math.abs(v)<0.005)return;if(mejor<0||v>r.porDia[mejor])mejor=i;if(peor<0||v<r.porDia[peor])peor=i});
    if(mejor>=0){
        const nombreDia=i=>{const dd=fechaObj(mes+'-'+String(i+1).padStart(2,'0'));return DIAS_LARGO[dd.getDay()]+' '+(i+1)};
        html+='<div class="bloque datos-linea" style="padding:6px 16px;margin-top:22px">'+
            dato('Mejor día',dinero(r.porDia[mejor],'UYU',{signo:true}),{clase:claseSigno(r.porDia[mejor]),chico:escHtml(nombreDia(mejor))})+
            (peor!==mejor?dato('Peor día',dinero(r.porDia[peor],'UYU',{signo:true}),{clase:claseSigno(r.porDia[peor]),
                chico:escHtml(nombreDia(peor)+(r.egrDia[peor]?', pagaste '+r.egrDia[peor].nombre:''))}):'')+'</div>';
    }
    /* Operaciones */
    const pc=r.compras.usdt>0?r.compras.monto/r.compras.usdt:0,pv=r.ventas.usdt>0?r.ventas.monto/r.ventas.usdt:0;
    if(r.compras.n||r.ventas.n){
        html+='<h2 class="h3" style="margin-top:24px;font-size:17px">Operaciones</h2><div class="bloque datos-linea" style="padding:6px 16px;margin-top:10px">'+
            dato('Compraste',dinero(r.compras.monto,'UYU'),{chico:r.compras.n?r.compras.n+(r.compras.n===1?' compra':' compras')+' a '+dinero(pc,'UYU')+' promedio':''})+
            dato('Vendiste',dinero(r.ventas.monto,'UYU'),{chico:r.ventas.n?r.ventas.n+(r.ventas.n===1?' venta':' ventas')+' a '+dinero(pv,'UYU')+' promedio':''})+
            (pc&&pv?dato('Diferencia promedio',dinero(pv-pc,'UYU')+' por USDT'):'')+
            dato('Comisiones de Binance',usdtTxt(r.comUsdt),{chico:r.comUsdt?dinero(r.comPesos,'UYU')+' en pesos, ya descontados':''})+'</div>';
    }
    /* Categorías: la dona del mes (v8.0.5) */
    if(r.categorias.length){
        const ec=egresosPorCategoria(mes+'-01',mes+'-31',arch?capa.archivo[mes].movimientos:null);
        const d=htmlDona(ec.lista,ec.total);
        html+='<h2 class="h3" style="margin-top:24px;font-size:17px">En qué gastaste</h2><div class="bloque dona-bloque" style="margin-top:10px">'+d.dona+'</div>'+
            '<div class="bloque cats">'+d.filas+'</div>';
    }
    if(!r.compras.n&&!r.ventas.n&&!r.categorias.length)html+='<div class="bloque vacio" style="margin-top:22px"><b>Sin movimientos este mes</b></div>';
    html+='</div>';
    cont.innerHTML=html;
}
ACC['resumen-cargar']=async t=>{
    const c=capaDe(t);if(!c)return;
    t.disabled=true;t.textContent='Trayendo el mes…';
    try{
        if(!navigator.onLine)throw new Error('Necesitás conexión a internet.');
        const d=await cargarMesArchivado(c.mes);
        c.archivo[c.mes]=d;
        pintarResumen(c.cont,c);
    }catch(e){
        if(t.isConnected){t.disabled=false;t.textContent='Ver el detalle'}
        avisar('No se pudo traer el mes: '+(e&&e.message||e),{error:true});
    }
};

/* ─── Calendario ───────────────────────────────────────────────────────── */
/* v8.0.4 — Tocar un día ya no lleva al registro: el día queda marcado y abajo
   se ve su ganancia, el desglose, el spread, las comisiones y sus movimientos
   (las operaciones por un lado y lo demás por otro). */
ACC['calendario']=()=>abrirCapa({tipo:'vista',etiqueta:'Calendario',clave:'calendario',
    montar(cont,capa){capa.mes=getMesActivo();capa.archivo={};capa.dia=null;pintarCalendario(cont,capa)},
    actualizar(cont,capa){pintarCalendario(cont,capa)}});
ACC['cal-mes']=t=>{const c=capaDe(t);if(!c||!t.dataset.mes)return;c.mes=t.dataset.mes;c.dia=null;c.cont.scrollTop=0;pintarCalendario(c.cont,c)};
ACC['cal-dia']=t=>{
    const c=capaDe(t);if(!c||!t.dataset.fecha)return;
    c.dia=t.dataset.fecha;
    pintarCalendario(c.cont,c);
    /* Que se vea el resumen del día sin perder de vista el calendario */
    const tarjeta=c.cont.querySelector('.cal-panel .tarjeta-hoy');
    if(tarjeta)setTimeout(()=>{try{tarjeta.scrollIntoView({block:'nearest',behavior:'smooth'})}catch(_){}},20);
};
function htmlDiaCalendario(f){
    const g=roundMoney(calcularGananciaDiaria()[f]||0);
    const st=getDayStats(f)||{partes:sumarGanancia([])};
    const a=actividadEntre(f,f);
    const items=itemsDelRegistro().filter(it=>it.fecha===f);
    const ops=items.filter(esOperacion),otros=items.filter(it=>!esOperacion(it));
    let h='<section class="cal-panel" aria-label="'+escHtml(tituloDia(f))+'">'+
        '<div class="seccion-cab"><h2>'+escHtml(tituloDia(f))+'</h2><button type="button" class="ir" data-a="ir-dia" data-fecha="'+f+'">Ver en el registro</button></div>'+
        '<div class="heroe tarjeta-hoy cal-tarjeta"><div class="heroe-rot">Ganancia del día</div>'+
            '<div class="heroe-cifra cifra '+claseSigno(g)+'">'+dinero(g,'UYU',{signo:true})+'</div>'+
            '<div class="heroe-desglose">'+htmlPartesGanancia(st.partes,{enLinea:true})+'</div>'+
            '<div class="heroe-ops">'+lineaOperaciones(a,'Sin operaciones ese día.')+'</div>'+
            '<div class="hoy-grilla">'+fichasDelDia(a)+'</div></div>';
    /* En qué se gastó ese día */
    const eg=egresosPorCategoria(f,f);
    if(eg.lista.length)h+='<h3 class="h3 cal-sub">En qué gastaste</h3><div class="bloque dona-bloque chica">'+htmlDona(eg.lista,eg.total,{chica:true})+'</div>';
    if(ops.length)h+='<h3 class="h3 cal-sub">Operaciones</h3><div class="bloque lista">'+ops.map(it=>filaRegistroHtml(it)).join('')+'</div>';
    if(otros.length)h+='<h3 class="h3 cal-sub">Otros movimientos</h3><div class="bloque lista">'+otros.map(it=>filaRegistroHtml(it)).join('')+'</div>';
    if(!items.length)h+='<div class="bloque vacio cal-vacio"><b>Ese día no hay movimientos</b></div>';
    return h+'</section>';
}
function pintarCalendario(cont,capa){
    const mes=capa.mes,arch=mesArchivado(mes)&&!capa.archivo[mes];
    const arriba=cont.scrollTop;
    let html=cabVista('',{centro:navMes(mes,'cal-mes')})+'<div class="vista-cuerpo">';
    if(arch){
        html+='<p class="texto-ayuda">Este mes está archivado. Para ver cada día hay que traerlo de internet.</p><button type="button" class="btn gris" style="margin-top:12px" data-a="cal-cargar">Ver los días</button></div>';
        cont.innerHTML=html;return;
    }
    const fuente=capa.archivo[mes];
    const r=fuente?resumenMes(mes,fuente.ops,fuente.movimientos,fuente.transferencias):resumenMes(mes,AppState.datos.operaciones,AppState.datos.movimientos);
    const hoy=getUDateStr();
    /* De entrada, en el mes actual queda marcado hoy */
    if(!capa.dia&&!fuente&&mes===hoy.slice(0,7))capa.dia=hoy;
    html+='<div class="heroe-rot">Ganancia neta</div><div class="cifra '+claseSigno(r.neta)+'" style="font-size:40px;font-weight:760;line-height:1;margin-top:4px">'+dinero(r.neta,'UYU',{signo:true})+'</div>';
    const primero=fechaObj(mes+'-01').getDay();          /* 0 = domingo */
    const corrimiento=(primero+6)%7;                     /* la semana empieza el lunes */
    html+='<div class="calendario">'+['L','M','X','J','V','S','D'].map(x=>'<div class="cab-dia">'+x+'</div>').join('');
    for(let i=0;i<corrimiento;i++)html+='<div class="cal-dia vacio-mes"></div>';
    for(let dnum=1;dnum<=r.dias;dnum++){
        const f=mes+'-'+String(dnum).padStart(2,'0'),v=r.porDia[dnum-1];
        const hay=Math.abs(v)>=0.005;
        const sel=f===capa.dia;
        html+='<button type="button" class="cal-dia'+(f===hoy?' hoy':'')+(sel?' sel':'')+'" data-a="cal-dia" data-fecha="'+f+'" aria-pressed="'+sel+'"'+(f>hoy||fuente?' disabled':'')+
            ' aria-label="'+escHtml(dnum+': '+(hay?dinero(v,'UYU',{signo:true}):'sin ganancia'))+'"><span class="d">'+dnum+'</span>'+
            '<span class="g '+claseSigno(v)+'">'+(hay?(v>0?'+':MENOS)+fmtNum(Math.abs(v),2):'')+'</span></button>';
    }
    html+='</div>';
    html+=capa.dia&&!fuente&&capa.dia.slice(0,7)===mes?htmlDiaCalendario(capa.dia):'<p class="texto-ayuda">Tocá un día para ver su detalle acá abajo.</p>';
    html+='</div>';
    cont.innerHTML=html;
    cont.scrollTop=arriba;
}
ACC['cal-cargar']=async t=>{
    const c=capaDe(t);if(!c)return;
    t.disabled=true;t.textContent='Trayendo el mes…';
    try{c.archivo[c.mes]=await cargarMesArchivado(c.mes);pintarCalendario(c.cont,c)}
    catch(e){if(t.isConnected){t.disabled=false;t.textContent='Ver los días'}avisar('No se pudo traer el mes: '+(e&&e.message||e),{error:true})}
};

/* ─── Donas de egresos (v8.0.5) ────────────────────────────────────────── */
/* En qué se fue la plata: una dona con hasta cinco categorías de color y el
   resto en gris ("Otras"), el total en el centro y, debajo, la lista con el
   porcentaje de cada una. Tocando una porción, el centro muestra esa. Cada
   categoría conserva su color entre períodos siempre que puede: las cinco en
   las que más gastaste desde siempre tienen el suyo fijo. */
const COLORES_CAT=['var(--cat-1)','var(--cat-2)','var(--cat-3)','var(--cat-4)','var(--cat-5)'];
let _rankingCats={clave:'',orden:{}};
function rankingCategorias(){
    const clave=_gananciaCacheKey('_cats');
    if(_rankingCats.clave===clave)return _rankingCats.orden;
    const tot={};
    (AppState.datos.movimientos||[]).forEach(m=>{
        if(!m||m.tipoMovimiento!=='egreso'||!m.descripcion)return;
        const k=tagKey(m.descripcion);tot[k]=(tot[k]||0)+gastoDeEgreso(m);
    });
    const orden={};Object.keys(tot).sort((a,b)=>tot[b]-tot[a]).forEach((k,i)=>{orden[k]=i});
    _rankingCats={clave,orden};
    return orden;
}
/* Los egresos entre dos fechas (incluidas), por categoría y de mayor a menor.
   v8.8.1 — Solo lo que es gasto: lo compensado (Préstamo, Empresa) o devuelto
   con un reembolso no cuenta. Un egreso compensado entero no aparece. */
function egresosPorCategoria(desde,hasta,movs){
    const cats={};let total=0;
    (movs||AppState.datos.movimientos||[]).forEach(m=>{
        if(!m||m.tipoMovimiento!=='egreso')return;
        const f=String(m.fecha||'');if(f<desde||f>hasta)return;
        const v=gastoDeEgreso(m);if(!(v>=0.005))return;
        const k=m.descripcion?tagKey(m.descripcion):'';
        if(!cats[k])cats[k]={k,nombre:m.descripcion||'',total:0,n:0};
        cats[k].total=roundMoney(cats[k].total+v);cats[k].n++;total=roundMoney(total+v);
    });
    return{lista:Object.values(cats).sort((a,b)=>b.total-a.total),total};
}
/* Qué color le toca a cada categoría: primero las que tienen color fijo, después las demás en los que quedan libres */
function coloresDona(lista){
    const rk=rankingCategorias(),con=lista.filter(c=>c.k&&c.total>=0.005).slice(0,5);
    const usados=new Set(),col={};
    con.forEach(c=>{const p=rk[c.k];if(p!==undefined&&p<5&&!usados.has(p)){col[c.k]=p;usados.add(p)}});
    con.forEach(c=>{if(col[c.k]!==undefined)return;for(let i=0;i<5;i++)if(!usados.has(i)){col[c.k]=i;usados.add(i);break}});
    return col;
}
function pctTexto(v,total){
    if(!(total>0))return'0 %';
    const p=v/total*100;
    return(p>0&&p<1?'<1':String(Math.round(p)))+' %';
}
/* o.chica: la dona del día en el calendario, con la lista corta al lado.
   o.accion: lo que hace tocar una fila de la lista completa. */
function htmlDona(lista,total,o){
    o=o||{};
    const col=coloresDona(lista);
    const segs=[],resto=[];
    lista.forEach(c=>{
        if(col[c.k]!==undefined)segs.push({nombre:c.nombre,total:c.total,color:COLORES_CAT[col[c.k]]});
        else if(c.total>=0.005)resto.push(c);
    });
    /* Lo que no tiene color va junto, en gris; si es una sola, con su nombre */
    if(resto.length)segs.push({nombre:resto.length===1?resto[0].nombre:'Otras',
        total:roundMoney(resto.reduce((s,c)=>s+c.total,0)),color:'var(--cat-otras)',otras:true});
    const R=48,CIRC=2*Math.PI*R,HUECO=segs.length>1?1.6:0;
    let off=0,arcos='';
    segs.forEach((s,i)=>{
        const largo=total>0?s.total/total*CIRC:0;
        const trazo=Math.max(0.01,largo-HUECO);
        arcos+='<circle class="dona-seg" data-a="dona-seg" data-n="'+escHtml(nombreCat(s.nombre))+'" data-v="'+escHtml(dinero(s.total,'UYU'))+'" data-p="'+escHtml(pctTexto(s.total,total))+'"'+
            ' cx="60" cy="60" r="'+R+'" style="stroke:'+s.color+'" stroke-dasharray="'+trazo.toFixed(2)+' '+(CIRC-trazo).toFixed(2)+'" stroke-dashoffset="'+(-off).toFixed(2)+'"/>';
        off+=largo;
    });
    const resumen=segs.map(s=>nombreCat(s.nombre)+' '+pctTexto(s.total,total)).join(', ');
    const dona='<div class="dona'+(o.chica?' chica':'')+'" role="img" aria-label="'+escHtml('Egresos: '+dinero(total,'UYU')+'. '+resumen)+'">'+
        '<svg viewBox="0 0 120 120" aria-hidden="true"><g transform="rotate(-90 60 60)">'+arcos+'</g></svg>'+
        '<div class="dona-centro"><b class="cifra" data-r="dona-v">'+escHtml(dinero(total,'UYU'))+'</b><span data-r="dona-t">'+(o.chica?'egresos':'en egresos')+'</span></div></div>';
    const punto=c=>'<span class="punto" style="background:'+(col[c.k]!==undefined?COLORES_CAT[col[c.k]]:'var(--cat-otras)')+'"></span>';
    if(o.chica){
        const filas=segs.map(s=>'<div class="dona-ley"><span class="punto" style="background:'+s.color+'"></span><span class="n">'+escHtml(nombreCat(s.nombre))+'</span>'+
            '<b>'+escHtml(dinero(s.total,'UYU'))+'<small>'+escHtml(pctTexto(s.total,total))+'</small></b></div>').join('');
        return'<div class="dona-fila">'+dona+'<div class="dona-leyenda">'+filas+'</div></div>';
    }
    const mx=lista.length?lista[0].total||1:1;
    const filas=lista.map(c=>{
        const color=col[c.k]!==undefined?COLORES_CAT[col[c.k]]:'var(--cat-otras)';
        const abre=o.accion?'<button type="button" class="cat" data-a="'+o.accion+'" data-cat="'+escHtml(c.nombre)+'">':'<div class="cat">';
        return abre+'<span class="cat-n">'+punto(c)+'<span>'+escHtml(nombreCat(c.nombre))+'</span></span>'+
            '<i style="width:'+Math.max(2,Math.round(c.total/mx*100))+'%;background:'+color+'"></i>'+
            '<b>'+dinero(c.total,'UYU')+'<small>'+escHtml(pctTexto(c.total,total))+' · '+c.n+(c.n===1?' vez':' veces')+'</small></b>'+(o.accion?'</button>':'</div>');
    }).join('');
    return{dona,filas};
}
/* Tocar una porción: el centro muestra esa categoría; tocarla de nuevo vuelve al total */
ACC['dona-seg']=t=>{
    const box=t.closest('.dona');if(!box)return;
    const v=box.querySelector('[data-r="dona-v"]'),tx=box.querySelector('[data-r="dona-t"]');
    if(!box.dataset.total){box.dataset.total=v.textContent;box.dataset.texto=tx.textContent}
    const yaEstaba=t.classList.contains('activo');
    box.querySelectorAll('.dona-seg').forEach(s=>s.classList.remove('activo'));
    if(yaEstaba){box.classList.remove('foco');v.textContent=box.dataset.total;tx.textContent=box.dataset.texto;return}
    t.classList.add('activo');box.classList.add('foco');
    v.textContent=t.getAttribute('data-v');tx.textContent=t.getAttribute('data-n')+' · '+t.getAttribute('data-p');
};

/* ─── Egresos por categoría ────────────────────────────────────────────── */
const PERIODOS_CAT=[['hoy','Hoy'],['semana','7 días'],['mes','Este mes'],['mespasado','Mes pasado'],['tres','Últimos 3 meses'],['todo','Todo']];
ACC['egresos-cat']=t=>{
    if(t&&t.dataset&&t.dataset.p)AppState.ui.tagPeriodo=t.dataset.p;
    abrirCapa({tipo:'vista',etiqueta:'Egresos por categoría',clave:'egresos-cat',montar:pintarEgresosCat,actualizar:pintarEgresosCat});
};
/* El rango de cada período y el anterior, para comparar */
function rangoCat(p){
    const hoy=getUDateStr(),mes=hoy.slice(0,7),dia=parseInt(hoy.slice(8,10),10);
    const finMes=m=>m+'-'+String(diasDelMes(m)).padStart(2,'0');
    switch(p){
        case'hoy':return{desde:hoy,hasta:hoy,antes:[sumarDias(hoy,-1),sumarDias(hoy,-1)],contra:'que ayer'};
        case'semana':return{desde:sumarDias(hoy,-6),hasta:hoy,antes:[sumarDias(hoy,-13),sumarDias(hoy,-7)],contra:'que los 7 días anteriores'};
        case'mes':{const ma=sumarMeses(mes,-1);const tope=Math.min(dia,diasDelMes(ma));
            return{desde:mes+'-01',hasta:finMes(mes),antes:[ma+'-01',ma+'-'+String(tope).padStart(2,'0')],contra:'que a esta altura del mes pasado'}}
        case'mespasado':{const ma=sumarMeses(mes,-1),mb=sumarMeses(mes,-2);
            return{desde:ma+'-01',hasta:finMes(ma),antes:[mb+'-01',finMes(mb)],contra:'que el mes anterior'}}
        case'tres':return{desde:sumarMeses(mes,-2)+'-01',hasta:finMes(mes)};
        default:return{desde:'',hasta:'9999-99-99'};
    }
}
function pintarEgresosCat(cont){
    const p=AppState.ui.tagPeriodo||'mes';
    const r=rangoCat(p),{lista,total}=egresosPorCategoria(r.desde,r.hasta);
    const arriba=cont.scrollTop;
    const chips=cont.querySelector('.chips'),sl=chips?chips.scrollLeft:0;
    let html=cabVista('Egresos por categoría')+'<div class="vista-cuerpo">'+
        '<div class="chips" role="group" aria-label="Período">'+PERIODOS_CAT.map(([k,t])=>'<button type="button" class="chip" data-a="cat-periodo" data-p="'+k+'" aria-pressed="'+(p===k)+'">'+t+'</button>').join('')+'</div>';
    if(!lista.length){
        html+='<div class="bloque vacio" style="margin-top:16px"><b>'+(p==='hoy'?'Hoy no hay egresos':'No hay egresos en este período')+'</b></div></div>';
        cont.innerHTML=html;
    }else{
        const d=htmlDona(lista,total,{accion:'cat-ver'});
        /* Cuánto de lo ganado se fue en egresos, y contra el período anterior */
        let notas='';
        const gan=(AppState.datos.operaciones||[]).reduce((s,o)=>o&&(o.moneda||'UYU')!=='USD'&&o.fecha>=r.desde&&o.fecha<=r.hasta?s+(Number(o.ganancia)||0):s,0);
        if(gan>=0.005)notas+=total<=gan
            ?'<p>Es el <b>'+escHtml(pctTexto(total,gan))+'</b> de lo que ganaste con las operaciones.</p>'
            :'<p>Gastaste <b>'+escHtml(dinero(roundMoney(total-gan),'UYU'))+' más</b> de lo que ganaste con las operaciones.</p>';
        if(r.antes){
            const ant=egresosPorCategoria(r.antes[0],r.antes[1]).total,dif=roundMoney(total-ant);
            if(ant>=0.005&&Math.abs(dif)>=0.005)notas+='<p>'+escHtml(dinero(Math.abs(dif),'UYU'))+(dif>0?' más ':' menos ')+escHtml(r.contra)+'.</p>';
        }
        const masVeces=lista.filter(c=>c.k).sort((a,b)=>b.n-a.n)[0];
        if(masVeces&&masVeces.n>1&&masVeces.k!==(lista[0]&&lista[0].k))notas+='<p>Lo más seguido: '+escHtml(nombreCat(masVeces.nombre))+' ('+masVeces.n+' veces).</p>';
        html+='<div class="bloque dona-bloque">'+d.dona+(notas?'<div class="dona-notas">'+notas+'</div>':'')+'</div>'+
            '<div class="bloque cats">'+d.filas+'</div>'+
            '<p class="texto-ayuda">Tocá una porción de la dona para ver cuánto es, o una categoría para ver sus egresos.</p></div>';
        cont.innerHTML=html;
    }
    const ch=cont.querySelector('.chips');if(ch)ch.scrollLeft=sl;
    cont.scrollTop=arriba;
}
ACC['cat-periodo']=t=>{
    AppState.ui.tagPeriodo=t.dataset.p;const c=capaDe(t);if(!c)return;
    pintarEgresosCat(c.cont);
    /* Que el período elegido quede a la vista en la fila, sin mover la pantalla */
    const ch=c.cont.querySelector('.chips'),b=ch&&ch.querySelector('[aria-pressed="true"]');
    if(b){const izq=b.offsetLeft-ch.offsetLeft;if(izq<ch.scrollLeft||izq+b.offsetWidth>ch.scrollLeft+ch.clientWidth)ch.scrollLeft=Math.max(0,izq-20)}
};
ACC['cat-ver']=t=>{
    const p=AppState.ui.tagPeriodo||'mes';
    verCategoriaEnRegistro(tagKey(t.dataset.cat||''),'egreso',p==='tres'?'todo':p);
};

/* ─── Categorías (v8.0.6) ──────────────────────────────────────────────── */
/* Egresos e ingresos por separado, de la que más se usó este mes a la que
   menos, con cuánto se gastó (o entró) este mes. Tocando una se ve todo lo
   que se puede hacer con ella: ver sus movimientos, cambiarle el nombre,
   pasar sus movimientos a otra o borrarla de verdad. */
ACC['categorias']=()=>abrirCapa({tipo:'vista',etiqueta:'Categorías',clave:'categorias',
    montar:pintarCategorias,actualizar:pintarCategorias});
/* Los movimientos sin categoría de un tipo: cuántos, cuánto este mes y cuándo fue el último */
function sinCategoria(tipo){
    const mes=getUDateStr().slice(0,7),r={k:'',nombre:'',total:0,mes:0,nMes:0,ultima:''};
    (AppState.datos.movimientos||[]).forEach(m=>{
        if(!m||m.descripcion||m.tipoMovimiento!==tipo)return;
        const f=String(m.fecha||'');r.total++;
        if(f.startsWith(mes)){r.mes=roundMoney(r.mes+movimientoValorUYU(m));r.nMes++}
        if(f>r.ultima)r.ultima=f;
    });
    return r;
}
function pintarCategorias(cont){
    const ing=AppState.ui.catTipo==='ingreso',tipo=ing?'ingreso':'egreso';
    const cat=Object.values(catalogoCategorias());
    const mesDe=c=>ing?c.mesIng:c.mesEg,nMesDe=c=>ing?c.nMesIng:c.nMesEg;
    const deTipo=cat.filter(c=>ing?c.ingresos>0:c.egresos>0)
        .sort((a,b)=>(mesDe(b)-mesDe(a))||b.ultima.localeCompare(a.ultima)||a.nombre.localeCompare(b.nombre,'es'));
    const sinUsar=cat.filter(c=>!c.egresos&&!c.ingresos).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
    const sin=sinCategoria(tipo);
    /* El punto tiene el mismo color que esa categoría en la dona de este mes */
    const col=ing?null:coloresDona(deTipo.map(c=>({k:c.k,total:c.mesEg})));
    const punto=c=>col?'<span class="punto" style="background:'+(col[c.k]!==undefined?COLORES_CAT[col[c.k]]:'var(--cat-otras)')+'"></span>':'';
    const subDe=(n,ultima)=>n?n+(n===1?' vez':' veces')+' este mes':'La última vez fue el '+fmtFechaCorta(ultima);
    const fila=c=>{
        const usada=c.egresos||c.ingresos;
        return'<button type="button" class="cat-fila" data-a="cat-editar" data-k="'+escHtml(c.k)+'">'+(usada?punto(c):'')+
            '<span class="cf-t"><b>'+escHtml(nombreCat(c.nombre))+'</b>'+(usada?'<small>'+escHtml(subDe(nMesDe(c),c.ultima))+'</small>':'')+'</span>'+
            '<span class="cf-v">'+(mesDe(c)>=0.005?escHtml(dinero(mesDe(c),'UYU')):'')+'</span>'+ico('sig','ch')+'</button>';
    };
    const total=roundMoney(deTipo.reduce((s,c)=>s+mesDe(c),0)+sin.mes);
    let html=cabVista('Categorías',{derecha:'<button type="button" class="vista-accion" data-a="cat-nueva">'+ico('sumar')+'<span>Nueva</span></button>'})+
        '<div class="vista-cuerpo"><div class="segmento ancho" role="tablist" aria-label="Qué categorías ver">'+
            '<button type="button" role="tab" data-a="cat-tipo" data-tipo="egreso" aria-selected="'+!ing+'">Egresos</button>'+
            '<button type="button" role="tab" data-a="cat-tipo" data-tipo="ingreso" aria-selected="'+ing+'">Ingresos</button></div>';
    if(deTipo.length||sin.total){
        if(total>=0.005)html+='<p class="cat-total">'+(ing?'Este mes tuviste <b>'+escHtml(dinero(total,'UYU'))+'</b> de ingresos.':'Este mes gastaste <b>'+escHtml(dinero(total,'UYU'))+'</b>.')+'</p>';
        html+='<div class="bloque cat-lista">'+deTipo.map(fila).join('')+
            /* Los que no tienen categoría, al final: tocándolos se ven para ponerles una */
            (sin.total?'<button type="button" class="cat-fila sin-cat" data-a="cat-sin" data-tipo="'+tipo+'">'+(col?'<span class="punto"></span>':'')+
                '<span class="cf-t"><b>Sin categoría</b><small>'+escHtml(subDe(sin.nMes,sin.ultima))+'</small></span>'+
                '<span class="cf-v">'+(sin.mes>=0.005?escHtml(dinero(sin.mes,'UYU')):'')+'</span>'+ico('sig','ch')+'</button>':'')+'</div>';
    }else{
        html+='<div class="bloque vacio cat-vacio"><b>'+(ing?'Todavía no cargaste ingresos':'Todavía no cargaste egresos')+'</b>'+
            '<p>La categoría que elijas al cargar '+(ing?'un ingreso':'un egreso')+' va a aparecer acá.</p></div>';
    }
    if(sinUsar.length)html+='<h2 class="h3 cat-sub">Sin usar</h2><div class="bloque cat-lista">'+sinUsar.map(fila).join('')+'</div>';
    html+='<p class="texto-ayuda">Tocá una categoría para ver sus movimientos, cambiarle el nombre, pasar sus movimientos a otra o borrarla.</p></div>';
    cont.innerHTML=html;
}
ACC['cat-tipo']=t=>{
    AppState.ui.catTipo=t.dataset.tipo;
    const c=capaDe(t);if(!c)return;
    pintarCategorias(c.cont);c.cont.scrollTop=0;
};

/* Una categoría: todo lo que se puede hacer con ella */
ACC['cat-editar']=t=>{
    const k=t.dataset.k;
    abrirCapa({tipo:'hoja',etiqueta:'Categoría',clave:'categoria',
        montar(cont,capa){capa.k=k;pintarCategoria(cont,capa)},
        /* Si llega algo de otro dispositivo mientras se escribe o se elige, no se pisa */
        actualizar(cont,capa){if(!_catEditando(cont))pintarCategoria(cont,capa)}});
};
function _catEditando(cont){
    const a=document.activeElement,nom=cont.querySelector('[data-r="nombre"]'),pas=cont.querySelector('[data-r="pasar"]');
    return!!(a&&cont.contains(a)&&(a.tagName==='INPUT'||a.tagName==='SELECT'))||
        !!(nom&&nom.value!==nom.defaultValue)||!!(pas&&pas.value);
}
function pintarCategoria(cont,capa){
    const todas=catalogoCategorias(),c=todas[capa.k];
    if(!c){cont.innerHTML=cabHoja('Categoría',{chico:true})+'<div class="hoja-cuerpo"><div class="vacio"><b>Esta categoría ya no existe</b><p>Se borró o se pasó a otra desde otro dispositivo.</p></div></div>';return}
    const usos=c.egresos+c.ingresos,nom=nombreCat(c.nombre);
    const partes=[];
    if(c.egresos)partes.push(c.egresos+(c.egresos===1?' egreso':' egresos'));
    if(c.ingresos)partes.push(c.ingresos+(c.ingresos===1?' ingreso':' ingresos'));
    const resumen=usos?(usos===1?'La usa ':'La usan ')+unirConY(partes)+'.'+(c.ultima?' La última vez fue '+cuandoTexto(c.ultima,'')+'.':''):'Todavía no la usa ningún movimiento.';
    /* A dónde se pueden pasar: v8.5.2 — a cualquier otra (antes, solo a las del
       mismo tipo, y "Préstamos" con egresos no podía juntarse con "Préstamo",
       que solo tenía ingresos) */
    const otras=Object.values(todas).filter(x=>x.k!==c.k)
        .sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
    const sus=usos===1?'su movimiento':'sus '+usos+' movimientos';
    let h=cabHoja(nom,{chico:true})+'<div class="hoja-cuerpo">'+
        '<p class="cat-resumen">'+escHtml(resumen)+'</p>'+
        (usos?'<button type="button" class="btn claro chico cat-ver-movs" data-a="cat-movs">'+ico('registro')+'Ver sus movimientos</button>':'')+
        '<section class="cat-seccion"><label class="rotulo" for="ctNombre">Nombre</label>'+
            '<div class="cat-accion"><input class="campo" id="ctNombre" data-r="nombre" maxlength="'+TAG_MAX_LEN+'" autocomplete="off" autocapitalize="sentences" value="'+escHtml(nom)+'" data-in="cat-nombre">'+
            '<button type="button" class="btn chico" data-a="cat-renombrar" data-r="guardar" data-primario disabled>Guardar</button></div>'+
            '<p class="nota-campo">'+(usos?'También cambia en '+escHtml(sus)+'. ':'')+'Podés usar mayúsculas y tildes.</p></section>';
    /* v8.5.0 — Que se compensen sus ingresos y egresos */
    const comp=esCompensada(c.nombre);
    let pendTxt='';
    if(comp){
        const p=recalcularCompensaciones()[raizCategoria(c.nombre)]||{};
        const ps=Object.keys(p).filter(m=>p[m]>=0.005).map(m=>m==='USDT'?usdtTxt(p[m]):dinero(p[m],m));
        pendTxt=ps.length?' Pendiente: '+unirConY(ps)+'.':' No queda nada pendiente.';
    }
    h+='<section class="cat-seccion"><button type="button" class="opc" style="padding:0" role="switch" aria-checked="'+comp+'" data-a="cat-compensar">'+
        '<span class="t">Se compensa<small>Préstamos, la plata de la empresa: lo que entra con esta categoría no es ganancia, y lo que sale con ella no es gasto hasta cubrir lo que entró.</small></span><span class="interruptor"></span></button>'+
        (comp?'<p class="nota-campo">'+escHtml(pendTxt.trim())+'</p>':'')+'</section>';
    if(usos&&otras.length){
        h+='<section class="cat-seccion"><label class="rotulo" for="ctPasar">Pasar sus movimientos a otra</label>'+
            '<div class="cat-accion"><div class="campo-elegir"><select class="campo" id="ctPasar" data-r="pasar" data-ch="cat-pasar-elegir" required>'+
                '<option value="" selected disabled>Elegí una categoría</option>'+
                otras.map(x=>'<option value="'+escHtml(x.k)+'">'+escHtml(nombreCat(x.nombre))+'</option>').join('')+'</select>'+ico('abajo')+'</div>'+
            '<button type="button" class="btn chico" data-a="cat-pasar" data-r="pasar-btn" disabled>Pasar</button></div>'+
            '<p class="nota-campo">Sirve para juntar dos categorías: '+escHtml(nom)+' deja de existir y '+(usos===1?'su movimiento queda':'sus movimientos quedan')+' en la que elijas.</p></section>';
    }
    h+='<section class="cat-seccion"><button type="button" class="btn peligro chico" data-a="cat-borrar">'+ico('borrar')+'Borrar categoría</button>'+
        (usos?'<p class="nota-campo">'+(usos===1?'El movimiento no se borra: solo queda sin categoría.':'Los movimientos no se borran: solo quedan sin categoría.')+'</p>':'')+'</section></div>';
    cont.innerHTML=h;
}
/* La categoría de la hoja donde se tocó; si ya no existe, se avisa y se cierra */
function _catDe(t){
    const capa=capaDe(t);if(!capa)return{};
    const cat=catalogoCategorias()[capa.k];
    if(!cat){avisar('Esta categoría ya no existe.',{error:true});cerrarCapa(capa);return{}}
    return{capa,cat};
}
function _trasCambioCategorias(capa,texto){invalidarItems();invalidarGananciaCache();cerrarCapa(capa);actualizarVista();avisar(texto)}
ENT['cat-nombre']=el=>{
    const c=capaDe(el),cat=c&&catalogoCategorias()[c.k];if(!cat)return;
    const v=nombreDeCategoria(el.value);
    q(c.cont,'guardar').disabled=v.length<2||v===cat.nombre;
};
ENT['cat-pasar-elegir']=el=>{const c=capaDe(el);if(c)q(c.cont,'pasar-btn').disabled=!el.value};
ACC['cat-renombrar']=async t=>{
    const {capa,cat}=_catDe(t);if(!cat)return;
    const r=renombrarCategoria(cat.nombre,q(capa.cont,'nombre').value);
    /* v8.5.2 — Si ya existe una con ese nombre, se ofrece juntarlas */
    if(!r.ok&&r.existe){
        const a=nombreCat(cat.nombre),b=nombreCat(r.existe),usos=cat.egresos+cat.ingresos;
        const si=await preguntar({titulo:'¿Juntar '+a+' con '+b+'?',
            texto:'Ya existe '+b+'. '+(usos===1?'El movimiento de '+a+' pasa':'Los '+usos+' movimientos de '+a+' pasan')+' a '+b+' y '+a+' deja de existir.',si:'Juntar'});
        if(!si||!capa.el.isConnected)return;
        const p=pasarCategoria(cat.nombre,r.existe);
        if(!p.ok){avisar(p.error,{error:true});return}
        _trasCambioCategorias(capa,'Listo: ahora todo está en '+b+'.');
        return;
    }
    if(!r.ok){avisar(r.error,{error:true});return}
    _trasCambioCategorias(capa,'Ahora se llama '+r.nombre+'.');
};
ACC['cat-pasar']=async t=>{
    const {capa,cat}=_catDe(t);if(!cat)return;
    const dest=catalogoCategorias()[q(capa.cont,'pasar').value];if(!dest)return;
    const usos=cat.egresos+cat.ingresos,a=nombreCat(cat.nombre),b=nombreCat(dest.nombre);
    const si=await preguntar({titulo:'¿Pasar '+(usos===1?'su movimiento':'sus '+usos+' movimientos')+' a '+b+'?',
        texto:a+' deja de existir y '+(usos===1?'su movimiento queda':'sus movimientos quedan')+' en '+b+'.',si:'Pasar'});
    if(!si||!capa.el.isConnected)return;
    const r=pasarCategoria(cat.nombre,dest.nombre);
    if(!r.ok){avisar(r.error,{error:true});return}
    _trasCambioCategorias(capa,r.n===1?'Listo: el movimiento ahora es de '+b+'.':'Listo: los '+r.n+' movimientos ahora son de '+b+'.');
};
ACC['cat-compensar']=t=>{
    const {capa,cat}=_catDe(t);if(!cat)return;
    const si=!esCompensada(cat.nombre);
    marcarCompensada(cat.nombre,si);
    invalidarItems();invalidarGananciaCache();actualizarVista();
    pintarCategoria(capa.cont,capa);
    avisar(si?nombreCat(cat.nombre)+' ahora se compensa.':nombreCat(cat.nombre)+' ya no se compensa.');
};
ACC['cat-borrar']=async t=>{
    const {capa,cat}=_catDe(t);if(!cat)return;
    const usos=cat.egresos+cat.ingresos,a=nombreCat(cat.nombre);
    if(usos){
        const si=await preguntar({titulo:'¿Borrar '+a+'?',texto:(usos===1?'Su movimiento queda':'Sus '+usos+' movimientos quedan')+' sin categoría. No se borra ningún movimiento.',si:'Borrar',peligro:true});
        if(!si||!capa.el.isConnected)return;
    }
    borrarCategoria(cat.nombre);
    _trasCambioCategorias(capa,'Se borró '+a+'.');
};
/* Al registro, solo con los movimientos de esa categoría (de todas las fechas) */
function verCategoriaEnRegistro(k,tipo,periodo){
    Object.assign(AppState.ui.registro,{tipo:tipo||'todo',categoria:k,buscar:'',cuenta:'',dia:'',periodo:periodo||'todo',limite:REG_PAGINA});
    const inp=$('regBuscar');if(inp)inp.value='';
    cerrarTodasLasCapas();irATab('registro');
}
ACC['cat-movs']=t=>{
    const {cat}=_catDe(t);if(!cat)return;
    verCategoriaEnRegistro(cat.k,cat.egresos&&!cat.ingresos?'egreso':cat.ingresos&&!cat.egresos?'ingreso':'todo');
};
ACC['cat-sin']=t=>verCategoriaEnRegistro('',t.dataset.tipo);
ACC['cat-nueva']=()=>abrirCapa({tipo:'hoja',etiqueta:'Nueva categoría',clave:'cat-nueva',
    html:cabHoja('Nueva categoría',{chico:true})+'<div class="hoja-cuerpo"><label class="rotulo" for="ctNueva">Nombre</label>'+
        '<div class="cat-accion"><input class="campo" id="ctNueva" data-r="nueva" maxlength="'+TAG_MAX_LEN+'" autocomplete="off" autocapitalize="sentences" placeholder="Por ejemplo, Barbería">'+
        '<button type="button" class="btn chico" data-a="cat-agregar" data-primario>Agregar</button></div>'+
        '<p class="nota-campo">También se crean solas cuando cargás un egreso o un ingreso con una categoría nueva.</p></div>'});
ACC['cat-agregar']=t=>{
    const c=capaDe(t);if(!c)return;
    const v=nombreDeCategoria(q(c.cont,'nueva').value);
    if(v.length<2){avisar('Escribí un nombre de al menos 2 letras.',{error:true});return}
    if(_existeCategoria(tagKey(v))){avisar('Ya hay una categoría con ese nombre.',{error:true});return}
    agregarTag(v);
    _trasCambioCategorias(c,'Se agregó '+v+'.');
};

/* ─── Verificar que todo cuadre ────────────────────────────────────────── */
ACC['verificar']=()=>abrirCapa({tipo:'vista',etiqueta:'Verificar',clave:'verificar',
    montar(cont,capa){capa.informe=reconciliarTodo();capa.servidor=null;guardarResultadoVerificacion(capa.informe);pintarVerificar(cont,capa);pintarTab()},
    actualizar(cont,capa){pintarVerificar(cont,capa)}});
function guardarResultadoVerificacion(inf){if(inf)AppState.ui.verificacion={ok:!!inf.ok,t:Date.now()}}
/* Cada problema del informe, en palabras: título, qué hacer, y cómo se
   muestra su valor (pesos de la cuenta o USDT) */
const _QUE_IMPOSIBLE=[
    [/sin saldo de apertura/,'Falta fijar el saldo inicial','Corregí el saldo de esta cuenta una vez para fijarlo.','saldo'],
    [/USDT de más/,'Hay más USDT que lo que indican tus operaciones','Alguna venta no encontró USDT para descontar: suele pasar al borrar una compra vieja.','usdt'],
    [/USDT de menos/,'Hay menos USDT que lo que indican tus operaciones','Revisá los lotes cargados a mano y los de meses archivados.','usdt'],
    [/Saldo negativo en/,'Una cuenta quedó en negativo','Revisá su libro: puede faltar un ingreso o sobrar un egreso.','saldo'],
    [/Saldo USDT negativo/,'El USDT quedó en negativo','Vendiste más USDT de los que tenías cargados.','usdt'],
    [/Lote con más disponible/,'Un lote tiene más USDT de los comprados','Usá Reparar lotes de meses archivados.','usdt']
];
function pintarVerificar(cont,capa){
    const inf=capa.informe||{ok:true,duplicados:[],imposibles:[]};
    const total=ENTIDADES_REGISTRO.reduce((n,e)=>n+listaDe(e).length,0);
    let html=cabVista('Verificar que todo cuadre')+'<div class="vista-cuerpo">';
    html+='<div class="bloque estado-grande"><span class="circulo'+(inf.ok?'':' mal')+'">'+ico(inf.ok?'ok':'alerta')+'</span><div><b>'+(inf.ok?'Todo cuadra':'Hay cosas para revisar')+'</b>'+
        '<span>'+(inf.ok?'Revisé '+total+' movimientos: no hay repetidos ni saldos imposibles, y el USDT coincide con tus compras y ventas.':'Revisé '+total+' movimientos y encontré lo de abajo.')+'</span></div></div>';
    if(!inf.ok){
        html+='<div class="bloque" style="margin-top:12px">';
        (inf.imposibles||[]).forEach(p=>{
            const m=_QUE_IMPOSIBLE.find(x=>x[0].test(p.que));
            const cuenta=(p.que.match(/^(\w[\w ]*): sin saldo/)||p.que.match(/Saldo negativo en (.+)$/)||[])[1];
            const valor=!isFinite(p.valor)?'':m&&m[3]==='usdt'?' ('+usdtTxt(p.valor)+')':cuenta?' Saldo: '+dinero(p.valor,monedaDeCuenta(cuenta))+'.':'';
            const cab='<b>'+escHtml(m?m[1]:p.que)+(cuenta?': '+escHtml(nombreCuenta(cuenta)):'')+'</b><span>'+escHtml((m?m[2]:'')+valor)+'</span>';
            html+=cuenta&&AppState.datos.bancos[cuenta]
                ?'<button type="button" class="problema" data-a="libro" data-cuenta="'+escHtml(cuenta)+'">'+cab+'</button>'
                :'<div class="problema">'+cab+'</div>';
        });
        (inf.duplicados||[]).forEach(dd=>{
            html+='<div class="problema"><b>Un registro aparece dos veces</b><span>'+escHtml(tituloDetalle(itemRegistro(dd.tipo,dd.ev))+' del '+fmtFechaCorta(dd.ev.fecha||''))+'</span></div>';
        });
        html+='</div>';
    }
    if(inf.usdt&&Math.abs(inf.usdt.cambio||0)>=0.005)html+='<p class="texto-ayuda">El USDT se recalculó: '+escHtml(usdtTxt(inf.usdt.antes))+' pasó a '+escHtml(usdtTxt(inf.usdt.despues))+'.</p>';
    /* Comparación con internet */
    const sv=capa.servidor;
    html+='<h2 class="grupo">Más controles</h2><div class="bloque">'+
        opc('verificar-servidor','wifi','Comparar con lo guardado en internet',{sub:'Revisa que la nube tenga lo mismo que este teléfono'})+
        ((AppState.datos._archivoCarryover||[]).length?opc('reparar-arrastre','caja','Reparar lotes de meses archivados'):'')+
        opc('reiniciar-conexion','restaurar','Reiniciar la conexión',{sub:'Si no se guarda nada aunque haya internet'})+
    '</div>';
    if(sv){
        if(sv.cargando)html+='<p class="texto-ayuda">Comparando…</p>';
        else if(sv.error)html+='<div class="bloque problema" style="margin-top:12px"><b>No se pudo comparar</b><span>'+escHtml(sv.error)+'</span></div>';
        else{
            html+='<div class="bloque" style="margin-top:12px"><div class="estado-grande"><span class="circulo'+(sv.ok?'':' mal')+'">'+ico(sv.ok?'ok':'alerta')+'</span><div><b>'+(sv.ok?'Internet tiene lo mismo':'Hay diferencias con internet')+'</b>'+
                '<span>'+escHtml((sv.eventosServidor||0)+' movimientos guardados en internet.')+'</span></div></div>'+
                (sv.problemas||[]).map(p=>'<div class="problema"><span style="color:var(--tinta);margin:0">'+escHtml(p)+'</span></div>').join('')+
                (sv.avisos||[]).map(p=>'<div class="problema"><span style="margin:0">'+escHtml(p)+'</span></div>').join('')+'</div>';
        }
    }
    html+='<p class="texto-ayuda">Esta revisión no cambia nada por su cuenta.</p></div>';
    cont.innerHTML=html;
}
ACC['verificar-servidor']=async t=>{
    const c=capaDe(t);if(!c)return;
    c.servidor={cargando:true};pintarVerificar(c.cont,c);
    const r=await verificarIntegridad({silencioso:true});
    if(!c.el.isConnected)return;
    c.servidor=r&&r.error?{error:r.error}:(r||{error:'No se pudo comparar.'});
    pintarVerificar(c.cont,c);
};
ACC['reparar-arrastre']=()=>repararCarryover();
ACC['reiniciar-conexion']=()=>_archivoResetConexion();

/* ─── Copias de seguridad ──────────────────────────────────────────────── */
ACC['exportar']=()=>exportarDatos();
ACC['importar']=()=>importarDatos();

/* ─── Copias automáticas (v8.0.1) ──────────────────────────────────────── */
/* Lista las 3 copias guardadas en el teléfono, dice si a la app le falta algo
   de cada una y permite recuperarlo (solo agrega, nunca borra). */
ACC['copias']=()=>{
    cerrarTodasLasCapas();
    abrirCapa({tipo:'vista',etiqueta:'Copias automáticas',clave:'copias',
        montar(cont,capa){capa.info={};pintarCopias(cont,capa);revisarCopias(capa)},
        actualizar(cont,capa){revisarCopias(capa)}});
};
async function revisarCopias(capa){
    const lista=listaCopias(),info={};
    for(const c of lista){
        try{const cont=await leerCopia(c);info[c.id]=cont?{faltan:faltantesDe(cont)}:{error:true}}
        catch(_){info[c.id]={error:true}}
    }
    capa.info=info;
    if(capa.el.isConnected)pintarCopias(capa.cont,capa);
}
function _cuandoCopia(ts){const x=isoAUY(new Date(ts).toISOString());return x?mayus(cuandoTexto(x.fecha,x.hora)):''}
function _movimientosTxt(n){return n+(n===1?' movimiento':' movimientos')}
function pintarCopias(cont,capa){
    const lista=listaCopias();
    let html=cabVista('Copias automáticas')+'<div class="vista-cuerpo">'+
        '<p class="texto-ayuda" style="padding-top:0">La app guarda en este teléfono una copia de todos tus movimientos cada 30 minutos, y se quedan las 3 últimas. '+
        'Recuperar agrega lo que falte: no borra ni cambia nada de lo que ya tenés.</p>';
    if(!lista.length){
        html+='<div class="bloque vacio" style="margin-top:14px"><b>Todavía no hay copias</b><p>La primera se hace sola en un minuto, o tocá el botón de abajo.</p></div>';
    }else{
        html+='<div class="copias">'+lista.map(c=>{
            const inf=capa.info&&capa.info[c.id];
            let estado,boton='';
            if(!inf)estado='<span class="tenue">Revisando…</span>';
            else if(inf.error)estado='<span class="baja">No se pudo leer esta copia</span>';
            else if(inf.faltan.length){
                estado='<span class="baja">A la app le '+(inf.faltan.length===1?'falta ':'faltan ')+_movimientosTxt(inf.faltan.length)+'</span>';
                boton='<button type="button" class="btn chico" data-a="copia-recuperar" data-id="'+escHtml(c.id)+'">'+ico('restaurar')+'Recuperar '+_movimientosTxt(inf.faltan.length)+'</button>';
            }else estado='<span class="sube">Tenés todo lo de esta copia</span>';
            return'<div class="copia"><div class="copia-cab"><b>'+escHtml(_cuandoCopia(c.ts))+'</b><span>'+((c.n&&c.n.total)||0)+' registros</span></div>'+
                '<div class="copia-estado">'+estado+'</div>'+
                (c.protegida?'<div class="copia-nota">Se guarda hasta el '+escHtml(fmtFechaCorta((isoAUY(new Date(c.protegida).toISOString())||{}).fecha||''))+' porque tenía cosas que después faltaron.</div>':'')+
                boton+'</div>';
        }).join('')+'</div>';
    }
    html+='<button type="button" class="btn claro" style="margin-top:16px" data-a="copia-ahora">'+ico('caja')+'Hacer una copia ahora</button></div>';
    cont.innerHTML=html;
}
ACC['copia-recuperar']=async t=>{
    const capa=capaDe(t),id=t.dataset.id;
    const inf=capa&&capa.info&&capa.info[id];
    const n=inf&&inf.faltan?inf.faltan.length:0;
    const si=await preguntar({titulo:'¿Recuperar '+_movimientosTxt(n)+'?',
        texto:'Vuelven a la app tal como estaban en la copia, y se suben a tu cuenta. No se borra ni se cambia nada de lo que ya tenés.',si:'Recuperar'});
    if(!si)return;
    const r=await recuperarDeCopia(id);
    if(r.ok)avisar(!r.n?'No faltaba nada.':r.n===1?'Se recuperó 1 movimiento.':'Se recuperaron '+_movimientosTxt(r.n)+'.');
    else avisar(r.error||'No se pudo recuperar.',{error:true});
    if(capa&&capa.el.isConnected)revisarCopias(capa);
};
ACC['copia-ahora']=async t=>{
    const capa=capaDe(t);
    t.disabled=true;
    const m=await copiaAutomatica('a mano',{nueva:true});
    t.disabled=false;
    avisar(m?'Copia hecha.':'No se pudo hacer la copia.',m?{}:{error:true});
    if(capa&&capa.el.isConnected){capa.info={};pintarCopias(capa.cont,capa);revisarCopias(capa)}
};

/* ─── Archivar meses anteriores ────────────────────────────────────────── */
ACC['archivar']=()=>{
    const inf=infoArchivar();
    const mesCorte=nombreMes(inf.corte);
    abrirCapa({tipo:'hoja',etiqueta:'Archivar meses anteriores',
        html:cabHoja('Archivar meses anteriores',{chico:true})+'<div class="hoja-cuerpo">'+
            (inf.viejos?'<p style="font-size:15px;color:var(--tinta-2)">Los '+inf.viejos+' movimientos anteriores a '+escHtml(mesCorte)+' se guardan aparte. La app queda más liviana y rápida.</p>'+
                '<p class="texto-ayuda" style="padding-left:0">Los saldos, los lotes y las ganancias no cambian. Los meses archivados se ven desde Más, en Meses archivados, y ya no se pueden editar.</p>'
               :'<p style="font-size:15px;color:var(--tinta-2)">No hay movimientos anteriores a '+escHtml(mesCorte)+' para archivar.</p>')+
            '</div>'+(inf.viejos?'<div class="hoja-pie"><div data-r="error"></div><button type="button" class="btn" data-a="archivar-si">Archivar</button></div>':'')});
};
ACC['archivar-si']=t=>{
    const c=capaDe(t);
    if(!navigator.onLine){mostrarError(c,'Necesitás conexión a internet para archivar.');return}
    cerrarCapa(c);
    archivarHistorial({trigger:'menu'});
};
ACC['meses-archivados']=()=>abrirCapa({tipo:'vista',etiqueta:'Meses archivados',clave:'meses',
    montar:pintarMesesArchivados,actualizar:pintarMesesArchivados});
function pintarMesesArchivados(cont){
    const idx=(AppState.datos._archivoIndex&&AppState.datos._archivoIndex.meses)||{};
    const meses=Object.keys(idx).filter(m=>/^\d{4}-\d{2}$/.test(m)).sort().reverse();
    cont.innerHTML=cabVista('Meses archivados')+'<div class="vista-cuerpo">'+
        (meses.length?'<div class="bloque">'+meses.map(m=>{
            const s=idx[m]||{};
            return'<button type="button" class="opc" data-a="mes-archivado" data-mes="'+m+'">'+ico('caja')+'<span class="t">'+escHtml(nombreMesLargo(m))+
                '<small>'+(s.ops||0)+' operaciones</small></span><span class="v '+claseSigno(s.ganancia||0)+'">'+dinero(s.ganancia||0,'UYU',{signo:true})+'</span>'+ico('sig','ch')+'</button>';
        }).join('')+'</div>':'<div class="bloque vacio"><b>No hay meses archivados</b></div>')+
        '<button type="button" class="btn-texto" style="margin-top:8px" data-a="buscar-meses">Buscar meses que falten</button></div>';
}
ACC['mes-archivado']=t=>abrirResumen(t.dataset.mes);
ACC['buscar-meses']=async()=>{
    if(!navigator.onLine){avisar('Necesitás conexión a internet.',{error:true});return}
    const n=await _archivoSincronizarIndice();
    avisar(n?'Se encontraron '+n+(n===1?' mes que faltaba.':' meses que faltaban.'):'No falta ningún mes.');
    actualizarVista();
};

/* ─── Comisión de Binance ──────────────────────────────────────────────── */
ACC['comision']=()=>{
    const usd=hayBancosUSD();
    abrirCapa({tipo:'hoja',etiqueta:'Comisión de Binance',
        html:cabHoja('Comisión de Binance',{chico:true})+'<div class="hoja-cuerpo"><div class="grupo-campos">'+
            '<div data-campo="pesos"><label class="rotulo" for="cmPesos">En pesos</label><div class="campo-sufijo"><input class="campo" id="cmPesos" data-r="pesos" inputmode="decimal" autocomplete="off"><span>%</span></div></div>'+
            (usd?'<div><label class="rotulo" for="cmDol">En dólares</label><div class="campo-sufijo"><input class="campo" id="cmDol" data-r="dolares" inputmode="decimal" autocomplete="off"><span>%</span></div></div>':'')+
            '<p class="nota-campo" style="margin-top:-6px">Se usa en las operaciones nuevas. Cada operación guarda la comisión con la que se cerró, y la podés cambiar al editarla.</p>'+
        '</div></div><div class="hoja-pie"><div data-r="error"></div><button type="button" class="btn" data-a="comision-guardar" data-primario>Guardar</button></div>',
        montar(cont){
            q(cont,'pesos').value=pctCampo(comisionConfigurada('UYU'));
            const d=q(cont,'dolares');if(d)d.value=pctCampo(comisionConfigurada('USD'));
        }});
};
ACC['comision-guardar']=t=>{
    const c=capaDe(t),cont=c.cont;
    const a=parsearComisionPct(q(cont,'pesos').value);
    const dEl=q(cont,'dolares'),b=dEl?parsearComisionPct(dEl.value):comisionConfigurada('USD');
    if(a===null||b===null){mostrarError(c,'Escribí un porcentaje entre 0 y 5.');return}
    const r=guardarComisionBinance(a,b);
    if(r.ok){cerrarCapa(c);actualizarVista();avisar('Comisión guardada.')}else mostrarError(c,r.error);
};

/* ─── Novedades ────────────────────────────────────────────────────────── */
ACC['novedades']=()=>{
    abrirCapa({tipo:'vista',etiqueta:'Novedades',clave:'novedades',
        html:cabVista('Novedades')+'<div class="vista-cuerpo">'+normalizarChangelog().map(e=>
            '<article class="bloque nov"><div class="nov-cab"><b>Versión '+escHtml(e.version)+'</b><span>'+escHtml(e.date?fmtFechaCorta(e.date)+'/'+e.date.slice(0,4):'')+'</span></div>'+
            (e.headline?'<p>'+escHtml(e.headline)+'</p>':'')+
            '<ul>'+(e.changes||[]).map(ch=>'<li><span class="tipo">'+escHtml(TYPE_LABELS[ch.type]||'Cambio')+'</span><b>'+escHtml(ch.title)+'</b>'+(ch.desc?'<p>'+escHtml(ch.desc)+'</p>':'')+'</li>').join('')+'</ul></article>').join('')+'</div>',
        montar(){marcarVersionVista();AppState.ui.hayNovedad=false;pintarTab()}});
};

/* ─── Sesión y borrado ─────────────────────────────────────────────────── */
ACC['salir']=async()=>{
    const si=await preguntar({titulo:'¿Cerrar sesión?',texto:'Tus datos quedan guardados en tu cuenta.',si:'Cerrar sesión'});
    if(si)cerrarSesion();
};
ACC['borrar-todo']=async()=>{
    const uno=await preguntar({titulo:'¿Borrar todos los datos?',texto:'Se borran todas tus operaciones, movimientos, cuentas y meses archivados, en este teléfono y en internet. No se puede deshacer.\n\nAntes, conviene exportar una copia.',si:'Seguir',peligro:true});
    if(!uno)return;
    const dos=await preguntar({titulo:'Última confirmación',texto:'Vas a borrar todo. ¿Estás seguro?',si:'Borrar todo',no:'No, volver',peligro:true});
    if(!dos)return;
    const ok=await borrarTodo();
    if(ok){cerrarTodasLasCapas();irATab('inicio');avisar('Se borraron todos los datos.')}
};
