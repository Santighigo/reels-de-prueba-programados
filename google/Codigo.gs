/**
 * Reels de prueba programados: une la planilla, la carpeta de Drive y GitHub.
 *
 * 1. Pegá este archivo en la planilla: Extensiones > Apps Script.
 * 2. En Configuración del proyecto > Propiedades de la secuencia de comandos, cargá:
 *    GITHUB_REPO  = tu-usuario/tu-repositorio
 *    GH_TOKEN     = tu clave de GitHub
 * 3. Ejecutá configurar() una sola vez.
 */
const COL = {video: 1, caption: 2, estado: 3, salida: 4, publicado: 5, link: 6, id: 7};
const ENCABEZADOS = ['Video', 'Caption', 'Estado', 'Salir el (día/mes hora)', 'Publicado', 'Link', 'ID'];

function props_() { return PropertiesService.getScriptProperties(); }
function libro_() { return SpreadsheetApp.openById(props_().getProperty('planilla')); }
function hoja_() { return libro_().getSheetByName('Fila'); }
function zona_() { return libro_().getSpreadsheetTimeZone(); }
function filas_() {
  const n = hoja_().getLastRow() - 1;
  return n > 0 ? hoja_().getRange(2, 1, n, ENCABEZADOS.length).getValues() : [];
}
function estado_(fila, texto) { hoja_().getRange(fila, COL.estado).setValue(texto); }

function configurar() {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  props_().setProperty('planilla', libro.getId());
  const hoja = libro.getSheetByName('Fila') || libro.getSheets()[0].setName('Fila');
  if (!props_().getProperty('carpeta')) {
    const c = DriveApp.createFolder('Reels de prueba');
    props_().setProperty('carpeta', c.getId());
    props_().setProperty('publicados', c.createFolder('Publicados').getId());
  }
  hoja.getRange(1, 1, 1, ENCABEZADOS.length).setValues([ENCABEZADOS]).setFontWeight('bold');
  hoja.setFrozenRows(1);
  hoja.setColumnWidth(COL.video, 240).setColumnWidth(COL.caption, 420).setColumnWidth(COL.estado, 200)
    .setColumnWidth(COL.salida, 180).setColumnWidth(COL.link, 280);
  hoja.getRange('B:B').setNumberFormat('@').setWrap(true);
  hoja.getRange('D:D').setNumberFormat('@');
  hoja.hideColumns(COL.id);
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('reloj').timeBased().everyMinutes(5).create();
  sincronizar();
}

/** Convierte "23/12 15:30" en "2026-12-23 15:30". '' si está vacía, null si no se entiende. */
function salida_(v) {
  if (v === '' || v === null || v === undefined) return '';
  if (v instanceof Date) return Utilities.formatDate(v, zona_(), 'yyyy-MM-dd HH:mm');
  const s = String(v).trim();
  if (!s) return '';
  const m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?[ ,]+(\d{1,2})(?::(\d{2}))?\s*(?:h|hs)?$/i);
  if (!m || +m[1] < 1 || +m[1] > 31 || +m[2] < 1 || +m[2] > 12 || +m[4] > 23 || +(m[5] || 0) > 59) return null;
  const p = n => ('0' + n).slice(-2);
  let anio;
  if (m[3]) {
    anio = m[3].length === 2 ? '20' + m[3] : m[3];
  } else {
    // Sin año: el actual, salvo que la fecha haya quedado más de 6 meses atrás (entonces es el que viene).
    const hoy = Utilities.formatDate(new Date(), zona_(), 'yyyy-MM').split('-').map(Number);
    anio = hoy[0] + (hoy[1] - Number(m[2]) > 6 ? 1 : 0);
  }
  return anio + '-' + p(m[2]) + '-' + p(m[1]) + ' ' + p(m[4]) + ':' + p(m[5] || 0);
}

function yaEsHora_(v) {
  const s = salida_(v);
  return !!s && s <= Utilities.formatDate(new Date(), zona_(), 'yyyy-MM-dd HH:mm');
}

/** Agrega los videos nuevos de la carpeta y actualiza el Estado. */
function sincronizar_() {
  const carpeta = DriveApp.getFolderById(props_().getProperty('carpeta'));
  const conocidos = new Set(filas_().map(f => f[COL.id - 1]));
  const nuevos = [];
  const it = carpeta.getFiles();
  while (it.hasNext()) {
    const a = it.next();
    if (a.getMimeType().indexOf('video/') === 0 && !conocidos.has(a.getId())) nuevos.push(a);
  }
  nuevos.sort((a, b) => a.getDateCreated() - b.getDateCreated());
  nuevos.forEach(a => hoja_().appendRow([a.getName(), '', 'Falta el caption', '', '', '', a.getId()]));

  const editables = ['', 'Falta el caption', 'Falta la fecha', 'Fecha no entendida', 'En fila', 'Prueba OK'];
  filas_().forEach((f, i) => {
    const estado = String(f[COL.estado - 1]).trim();
    if (!f[COL.id - 1] || !editables.includes(estado)) return;
    const s = salida_(f[COL.salida - 1]);
    let nuevo = 'En fila';
    if (!String(f[COL.caption - 1]).trim()) nuevo = 'Falta el caption';
    else if (s === '') nuevo = 'Falta la fecha';
    else if (s === null) nuevo = 'Fecha no entendida';
    else if (estado === 'Prueba OK') nuevo = estado;
    if (nuevo !== estado) estado_(i + 2, nuevo);
  });
  SpreadsheetApp.flush();
}

function sincronizar() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { sincronizar_(); } finally { lock.releaseLock(); }
}

/** Cada 5 minutos: si a una fila le llegó la hora, le avisa a GitHub. De a una por vez. */
function reloj() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    sincronizar_();
    const filas = filas_();
    if (filas.some(f => ['En camino', 'Publicando'].includes(f[COL.estado - 1]))) return;
    // La fila con la fecha más vieja que ya venció
    let elegida = -1;
    filas.forEach((f, i) => {
      if (!['En fila', 'Prueba OK'].includes(f[COL.estado - 1]) || !yaEsHora_(f[COL.salida - 1])) return;
      if (elegida < 0 || salida_(f[COL.salida - 1]) < salida_(filas[elegida][COL.salida - 1])) elegida = i;
    });
    if (elegida < 0) return;
    estado_(elegida + 2, 'En camino');
    SpreadsheetApp.flush();
    let codigo = 0;
    try {
      codigo = avisarGitHub_();
    } finally {
      if (codigo < 200 || codigo > 299) estado_(elegida + 2, 'En fila'); // reintenta en 5 minutos
    }
    if (codigo < 200 || codigo > 299) throw new Error('GitHub respondió ' + codigo);
  } finally {
    lock.releaseLock();
  }
}

function avisarGitHub_() {
  const repo = (props_().getProperty('GITHUB_REPO') || '').trim();
  const token = (props_().getProperty('GH_TOKEN') || '').trim();
  if (!repo || !token) throw new Error('Falta GITHUB_REPO o GH_TOKEN en las Propiedades');
  return UrlFetchApp.fetch('https://api.github.com/repos/' + repo + '/actions/workflows/publicar.yml/dispatches', {
    method: 'post',
    contentType: 'application/json',
    headers: {Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json'},
    payload: JSON.stringify({ref: 'main', inputs: {modo: 'publicar'}}),
    muteHttpExceptions: true,
  }).getResponseCode();
}

/** GitHub llama acá para pedir el video y para contar cómo salió. */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let res;
  try {
    const d = JSON.parse(e.postData.contents);
    res = d.accion === 'siguiente' ? siguiente_(d.prueba) : d.accion === 'resultado' ? resultado_(d) : {error: 'accion desconocida'};
  } catch (err) {
    res = {error: String(err)};
  } finally {
    lock.releaseLock();
  }
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}

function siguiente_(prueba) {
  sincronizar_();
  const filas = filas_();
  // En una prueba alcanza con que la fila esté completa; para publicar tiene que haberla elegido el reloj.
  const validos = prueba ? ['En fila', 'Prueba OK'] : ['En camino'];
  for (let i = 0; i < filas.length; i++) {
    if (!filas[i][COL.id - 1] || !validos.includes(filas[i][COL.estado - 1])) continue;
    const a = DriveApp.getFileById(filas[i][COL.id - 1]);
    if (a.isTrashed()) { estado_(i + 2, 'Borrado de Drive'); continue; }
    a.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    estado_(i + 2, 'Publicando');
    const caption = String(filas[i][COL.caption - 1]).trim();
    return {fila: i + 2, id: a.getId(), nombre: a.getName(), bytes: a.getSize(), caption: caption === '-' ? '' : caption};
  }
  return {vacia: true};
}

function resultado_(d) {
  const i = filas_().findIndex(f => f[COL.id - 1] === d.id);
  if (i < 0) return {error: 'no encuentro el video en la planilla'};
  const a = DriveApp.getFileById(d.id);
  const textos = {publicado: 'Publicado', prueba: 'Prueba OK', revisar: 'Revisar en Instagram: ', error: 'Error: '};
  estado_(i + 2, (textos[d.estado] || 'Error: ') + (d.detalle || ''));
  a.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.EDIT); // cierra el link
  if (d.estado === 'publicado') {
    hoja_().getRange(i + 2, COL.publicado, 1, 2).setValues([[new Date(), d.link || '']]);
    a.moveTo(DriveApp.getFolderById(props_().getProperty('publicados')));
  }
  return {ok: true};
}
