import { crc32, deflateRawSync } from 'node:zlib';

// Escritor mínimo de .xlsx, sin dependencias nuevas (la contraparte de scripts/lectorXlsx.ts): un .xlsx
// es un zip con XMLs. Cada hoja lleva los encabezados fijos arriba, con filtros y el ancho de cada columna.

type Valor = string | number | boolean | null | undefined;
export type FormatoColumna = 'texto' | 'numero' | 'pesos' | 'fecha' | 'porcentaje'; // fecha: "YYYY-MM-DD"

export interface ColumnaXlsx<T> {
  encabezado: string;
  valor: (fila: T) => Valor;
  formato?: FormatoColumna;
  ancho?: number;
}

export interface HojaXlsx {
  nombre: string;
  columnas: { encabezado: string; formato: FormatoColumna; ancho: number }[];
  filas: Valor[][];
  filaTotal: boolean; // la última fila es un total: va en negrita y queda fuera de los filtros
}

export function crearHoja<T>(nombre: string, columnas: ColumnaXlsx<T>[], filas: T[], opciones: { filaTotal?: boolean } = {}): HojaXlsx {
  return {
    nombre,
    columnas: columnas.map(({ encabezado, formato = 'texto', ancho = 14 }) => ({ encabezado, formato, ancho })),
    filas: filas.map((fila) => columnas.map((c) => c.valor(fila))),
    filaTotal: opciones.filaTotal ?? false,
  };
}

// Escapa el XML y saca los caracteres de control, que Excel rechaza ("el archivo está dañado").
const escapar = (texto: string) =>
  texto
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function letraDeColumna(indice: number) {
  let letras = '';
  for (let n = indice + 1; n > 0; n = Math.floor((n - 1) / 26)) letras = String.fromCharCode(65 + ((n - 1) % 26)) + letras;
  return letras;
}

// Posición de cada estilo en <cellXfs>: 0 normal, 1 encabezado, y después cada formato común y en negrita.
const FORMATOS: { formato: FormatoColumna; numFmtId: number }[] = [
  { formato: 'texto', numFmtId: 0 },
  { formato: 'numero', numFmtId: 0 },
  { formato: 'pesos', numFmtId: 164 },
  { formato: 'fecha', numFmtId: 165 },
  { formato: 'porcentaje', numFmtId: 9 },
];
const estiloDe = (formato: FormatoColumna, negrita: boolean) =>
  2 + FORMATOS.findIndex((f) => f.formato === formato) * 2 + (negrita ? 1 : 0);

const CABECERA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PAQUETE = 'http://schemas.openxmlformats.org/package/2006';

const ESTILOS =
  `${CABECERA}<styleSheet xmlns="${NS}">` +
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$&quot;\\ #,##0"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>' +
  '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font>' +
  '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
  '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FF1F3A54"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  `<cellXfs count="${2 + FORMATOS.length * 2}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
  FORMATOS.flatMap(({ numFmtId }) =>
    [0, 2].map((fuente) => `<xf numFmtId="${numFmtId}" fontId="${fuente}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>`),
  ).join('') +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

function celda(referencia: string, valor: Valor, formato: FormatoColumna, estilo: number) {
  if (valor === null || valor === undefined || valor === '') return '';
  if (typeof valor === 'boolean') valor = valor ? 'Sí' : 'No';
  if (formato === 'fecha' && typeof valor === 'string') valor = Date.parse(`${valor}T00:00:00Z`) / 86400000 + 25569; // número de serie de Excel
  if (typeof valor === 'number') return Number.isFinite(valor) ? `<c r="${referencia}" s="${estilo}"><v>${valor}</v></c>` : '';
  // Texto literal: aunque empiece con "=" Excel no lo toma como fórmula.
  return `<c r="${referencia}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${escapar(valor)}</t></is></c>`;
}

const rangoConFiltros = (hoja: HojaXlsx, fijo = '') => {
  const ultimaFila = 1 + hoja.filas.length - (hoja.filaTotal ? 1 : 0);
  return `${fijo}A${fijo}1:${fijo}${letraDeColumna(hoja.columnas.length - 1)}${fijo}${ultimaFila}`;
};

function xmlDeHoja(hoja: HojaXlsx) {
  const encabezados = hoja.columnas.map((c, i) => celda(`${letraDeColumna(i)}1`, c.encabezado, 'texto', 1)).join('');
  const filas = hoja.filas
    .map((fila, f) => {
      const negrita = hoja.filaTotal && f === hoja.filas.length - 1;
      const celdas = fila.map((valor, i) => {
        const { formato } = hoja.columnas[i];
        return celda(`${letraDeColumna(i)}${f + 2}`, valor, formato, estiloDe(formato, negrita));
      });
      return `<row r="${f + 2}">${celdas.join('')}</row>`;
    })
    .join('');
  return (
    `${CABECERA}<worksheet xmlns="${NS}">` +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<cols>${hoja.columnas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.ancho}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData><row r="1">${encabezados}</row>${filas}</sheetData><autoFilter ref="${rangoConFiltros(hoja)}"/></worksheet>`
  );
}

function armarZip(archivos: [string, string][]) {
  const locales: Buffer[] = [];
  const centrales: Buffer[] = [];
  let posicion = 0;
  for (const [nombre, texto] of archivos) {
    const nombreBytes = Buffer.from(nombre, 'utf8');
    const datos = Buffer.from(texto, 'utf8');
    const comprimido = deflateRawSync(datos);
    // Parte común de las dos cabeceras: versión, opciones (nombres en UTF-8), método, hora, fecha, CRC y tamaños.
    const comun = Buffer.alloc(26);
    comun.writeUInt16LE(20, 0);
    comun.writeUInt16LE(0x0800, 2);
    comun.writeUInt16LE(8, 4);
    comun.writeUInt16LE(0x21, 8); // 1/1/1980, la fecha mínima del formato
    comun.writeUInt32LE(crc32(datos), 10);
    comun.writeUInt32LE(comprimido.length, 14);
    comun.writeUInt32LE(datos.length, 18);
    comun.writeUInt16LE(nombreBytes.length, 22);

    const local = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), comun, nombreBytes, comprimido]);
    const final = Buffer.alloc(14); // comentario, disco y atributos en 0
    final.writeUInt32LE(posicion, 10);
    centrales.push(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), comun, final, nombreBytes]));
    locales.push(local);
    posicion += local.length;
  }
  const central = Buffer.concat(centrales);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(archivos.length, 8);
  fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(central.length, 12);
  fin.writeUInt32LE(posicion, 16);
  return Buffer.concat([...locales, central, fin]);
}

export function escribirLibro(hojas: HojaXlsx[]): Buffer {
  const tipo = (parte: string, contenido: string) =>
    `<Override PartName="${parte}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${contenido}+xml"/>`;
  const relacion = (id: string, clase: string, destino: string) => `<Relationship Id="${id}" Type="${NS_REL}/${clase}" Target="${destino}"/>`;
  const relaciones = (contenido: string) => `${CABECERA}<Relationships xmlns="${NS_PAQUETE}/relationships">${contenido}</Relationships>`;

  return armarZip([
    [
      '[Content_Types].xml',
      `${CABECERA}<Types xmlns="${NS_PAQUETE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>${tipo('/xl/workbook.xml', 'sheet.main')}${tipo('/xl/styles.xml', 'styles')}` +
        `${hojas.map((_, i) => tipo(`/xl/worksheets/sheet${i + 1}.xml`, 'worksheet')).join('')}</Types>`,
    ],
    ['_rels/.rels', relaciones(relacion('rId1', 'officeDocument', 'xl/workbook.xml'))],
    [
      'xl/workbook.xml',
      `${CABECERA}<workbook xmlns="${NS}" xmlns:r="${NS_REL}"><sheets>` +
        hojas.map((h, i) => `<sheet name="${escapar(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
        '</sheets><definedNames>' +
        // Nombre interno que Excel usa para reconocer los filtros de cada hoja.
        hojas.map((h, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${escapar(h.nombre)}'!${rangoConFiltros(h, '$')}</definedName>`).join('') +
        '</definedNames></workbook>',
    ],
    [
      'xl/_rels/workbook.xml.rels',
      relaciones(
        hojas.map((_, i) => relacion(`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`)).join('') +
          relacion(`rId${hojas.length + 1}`, 'styles', 'styles.xml'),
      ),
    ],
    ['xl/styles.xml', ESTILOS],
    ...hojas.map((h, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, xmlDeHoja(h)]),
  ]);
}
