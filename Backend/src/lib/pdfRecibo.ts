import { FORMATO_PESOS } from '../constants/formato.constants.js';
import { numeroDeRecibo } from './recibos.js';

// PDF de un recibo, sin librerías: una hoja A5 con las tipografías que todo lector de PDF ya trae (Helvetica).

export const NOMBRE_DEL_CLUB = 'TMR';
export const LEYENDA_RECIBO = 'Recibo interno, no válido como factura.';

const ANCHO = 420;
const ALTO = 595;
const MARGEN = 36;
const RENGLON = 15;

// Los textos van en Latin-1: alcanza para el español. Lo demás pierde el acento o queda como "?".
function aLatin1(texto: string) {
  return [...texto.replace(/[\u00a0\u202f]/g, ' ')]
    .map((c) => (c.charCodeAt(0) <= 0xff ? c : c.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))
    .map((c) => (/^[\x20-\x7e\xa1-\xff]+$/.test(c) ? c : '?'))
    .join('');
}
const escapar = (texto: string) => aLatin1(texto).replace(/[\\()]/g, '\\$&');

// Ancho aproximado de Helvetica (en milésimas): exacto para los montos, que son lo único alineado a la derecha.
const anchoDe = (texto: string, tamanio: number) =>
  ([...texto].reduce((total, c) => total + (/[.,\s]/.test(c) ? 278 : c === '-' ? 333 : 556), 0) * tamanio) / 1000;

function partirEnRenglones(texto: string, maximo: number) {
  const renglones: string[] = [];
  let actual = '';
  for (const palabra of texto.split(/\s+/).flatMap((p) => p.match(new RegExp(`.{1,${maximo}}`, 'gu')) ?? [])) {
    if (actual && actual.length + palabra.length + 1 > maximo) {
      renglones.push(actual);
      actual = palabra;
    } else actual = actual ? `${actual} ${palabra}` : palabra;
  }
  return actual ? [...renglones, actual] : renglones;
}

export interface DatosDelPdf {
  numero: number;
  fecha: Date;
  nombreAlumno: string;
  medioDePago: string | null;
  total: number;
  anuladoEn: Date | null;
  items: { detalle: string; monto: number }[];
}

export function pdfDeRecibo(recibo: DatosDelPdf): Buffer {
  const paginas: string[][] = [[]];
  const dibujar = (orden: string) => paginas.at(-1)!.push(orden);
  const texto = (t: string, x: number, y: number, tamanio: number, { negrita = false, color = '0.12 0.16 0.22' } = {}) =>
    dibujar(`BT /${negrita ? 'F2' : 'F1'} ${tamanio} Tf ${color} rg ${x.toFixed(2)} ${y.toFixed(2)} Td (${escapar(t)}) Tj ET`);
  const monto = (valor: number, y: number, tamanio: number, negrita = false) => {
    const t = aLatin1(FORMATO_PESOS.format(valor));
    texto(t, ANCHO - MARGEN - anchoDe(t, tamanio), y, tamanio, { negrita });
  };
  const linea = (y: number) => dibujar(`0.85 0.88 0.91 RG 0.7 w ${MARGEN} ${y} m ${ANCHO - MARGEN} ${y} l S`);

  // Encabezado: azul del club con la franja lima.
  dibujar(`0.063 0.110 0.157 rg 0 ${ALTO - 84} ${ANCHO} 84 re f 0.64 0.79 0.32 rg 0 ${ALTO - 87} ${ANCHO} 3 re f`);
  texto(NOMBRE_DEL_CLUB, MARGEN, ALTO - 48, 26, { negrita: true, color: '1 1 1' });
  texto('Comprobante de pago', MARGEN, ALTO - 66, 10, { color: '0.80 0.86 0.91' });
  const numero = numeroDeRecibo(recibo.numero);
  texto(numero, ANCHO - MARGEN - anchoDe(numero, 16), ALTO - 48, 16, { negrita: true, color: '1 1 1' });

  let y = ALTO - 116;
  const dato = (etiqueta: string, valor: string) => {
    texto(etiqueta, MARGEN, y, 10, { color: '0.40 0.45 0.52' });
    for (const renglon of partirEnRenglones(valor, 46)) {
      texto(renglon, MARGEN + 92, y, 11, { negrita: true });
      y -= RENGLON;
    }
    y -= 4;
  };
  if (recibo.anuladoEn) {
    texto('ANULADO', MARGEN, y, 18, { negrita: true, color: '0.75 0.10 0.10' });
    y -= 26;
  }
  dato('Alumno', recibo.nombreAlumno);
  dato('Fecha de pago', recibo.fecha.toISOString().slice(0, 10).split('-').reverse().join('/'));
  if (recibo.medioDePago) dato('Medio de pago', recibo.medioDePago);

  linea(y);
  y -= 20;
  for (const item of recibo.items) {
    const renglones = partirEnRenglones(item.detalle, 48);
    if (y - renglones.length * RENGLON < 90) {
      paginas.push([]);
      y = ALTO - 60;
    }
    monto(item.monto, y, 11);
    for (const renglon of renglones) {
      texto(renglon, MARGEN, y, 11);
      y -= RENGLON;
    }
    y -= 5;
  }
  linea(y + 6);
  y -= 16;
  texto('Total pagado', MARGEN, y, 13, { negrita: true });
  monto(recibo.total, y, 16, true);
  texto(LEYENDA_RECIBO, MARGEN, 40, 9, { color: '0.40 0.45 0.52' });

  const objetos: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  paginas.forEach((ordenes, i) => {
    const contenido = ordenes.join('\n');
    objetos.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
      `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`, // un carácter = un byte (Latin-1)
    );
  });
  let pdf = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const posiciones = objetos.map((objeto, i) => {
    const posicion = pdf.length;
    pdf += `${i + 1} 0 obj\n${objeto}\nendobj\n`;
    return posicion;
  });
  const inicioTabla = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioTabla}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
