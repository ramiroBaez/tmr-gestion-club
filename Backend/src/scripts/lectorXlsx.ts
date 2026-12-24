import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

// Lector mínimo de .xlsx para el importador, sin dependencias nuevas: un .xlsx es un zip con XMLs.
// Lee valores (no fórmulas: toma el último resultado que guardó Excel) y las tablas con nombre
// (tblAlumnos, tblPagos, …) como listas de filas { columna: valor }.

type Celdas = Map<string, string | null>; // "B5" → valor

function leerZip(ruta: string): Map<string, Buffer> {
  const zip = readFileSync(ruta);
  // "End of central directory": está al final del archivo (se busca hacia atrás por si hay comentario).
  let fin = zip.length - 22;
  while (fin >= 0 && zip.readUInt32LE(fin) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error(`${ruta} no parece un .xlsx válido`);

  const cantidad = zip.readUInt16LE(fin + 10);
  let posicion = zip.readUInt32LE(fin + 16);
  const archivos = new Map<string, Buffer>();
  for (let i = 0; i < cantidad; i++) {
    const metodo = zip.readUInt16LE(posicion + 10);
    const tamanioComprimido = zip.readUInt32LE(posicion + 20);
    const largoNombre = zip.readUInt16LE(posicion + 28);
    const largoExtra = zip.readUInt16LE(posicion + 30);
    const largoComentario = zip.readUInt16LE(posicion + 32);
    const inicioLocal = zip.readUInt32LE(posicion + 42);
    const nombre = zip.toString('utf8', posicion + 46, posicion + 46 + largoNombre);

    const inicioDatos = inicioLocal + 30 + zip.readUInt16LE(inicioLocal + 26) + zip.readUInt16LE(inicioLocal + 28);
    const datos = zip.subarray(inicioDatos, inicioDatos + tamanioComprimido);
    archivos.set(nombre, metodo === 8 ? inflateRawSync(datos) : Buffer.from(datos));
    posicion += 46 + largoNombre + largoExtra + largoComentario;
  }
  return archivos;
}

const decodificar = (texto: string) =>
  texto
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&');

const atributo = (etiqueta: string, nombre: string) => etiqueta.match(new RegExp(`\\b${nombre}="([^"]*)"`))?.[1];

function columnaANumero(columna: string) {
  return [...columna].reduce((n, letra) => n * 26 + letra.charCodeAt(0) - 64, 0);
}

function numeroAColumna(numero: number) {
  let columna = '';
  while (numero > 0) {
    const resto = (numero - 1) % 26;
    columna = String.fromCharCode(65 + resto) + columna;
    numero = Math.floor((numero - 1) / 26);
  }
  return columna;
}

const rutaRelativa = (base: string, destino: string) => {
  if (destino.startsWith('/')) return destino.slice(1);
  const partes = base.split('/').slice(0, -1);
  for (const parte of destino.split('/')) {
    if (parte === '..') partes.pop();
    else partes.push(parte);
  }
  return partes.join('/');
};

function relaciones(archivos: Map<string, Buffer>, ruta: string) {
  const carpeta = ruta.split('/').slice(0, -1).join('/');
  const archivoRels = `${carpeta}/_rels/${ruta.split('/').pop()}.rels`;
  const xml = archivos.get(archivoRels)?.toString('utf8') ?? '';
  return [...xml.matchAll(/<Relationship\b[^>]*>/g)].map(([etiqueta]) => ({
    id: atributo(etiqueta, 'Id')!,
    tipo: atributo(etiqueta, 'Type')!,
    destino: rutaRelativa(ruta, atributo(etiqueta, 'Target')!),
  }));
}

export interface LibroXlsx {
  celda: (hoja: string, referencia: string) => string | null;
  tabla: (nombre: string) => Record<string, string | null>[];
}

export function leerLibro(ruta: string): LibroXlsx {
  const archivos = leerZip(ruta);
  const texto = (nombre: string) => archivos.get(nombre)?.toString('utf8') ?? '';

  const compartidos = [...texto('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(([, si]) =>
    decodificar([...si.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(([, t]) => t).join('')),
  );

  const relacionesLibro = relaciones(archivos, 'xl/workbook.xml');
  const hojas = new Map<string, { ruta: string; celdas: Celdas }>();
  for (const [etiqueta] of texto('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)) {
    const nombre = decodificar(atributo(etiqueta, 'name')!).trim();
    const rutaHoja = relacionesLibro.find((r) => r.id === atributo(etiqueta, 'r:id'))!.destino;
    const celdas: Celdas = new Map();
    for (const [, atributos, contenido] of texto(rutaHoja).matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const referencia = atributo(atributos, 'r')!;
      const tipo = atributo(atributos, 't');
      const valor = contenido?.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      if (tipo === 's' && valor !== undefined) celdas.set(referencia, compartidos[Number(valor)]);
      else if (tipo === 'inlineStr') celdas.set(referencia, decodificar(contenido?.match(/<t\b[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? ''));
      else celdas.set(referencia, valor === undefined ? null : decodificar(valor));
    }
    hojas.set(nombre, { ruta: rutaHoja, celdas });
  }

  const tablas = new Map<string, Record<string, string | null>[]>();
  for (const { ruta: rutaHoja, celdas } of hojas.values()) {
    for (const relacion of relaciones(archivos, rutaHoja).filter((r) => r.tipo.endsWith('/table'))) {
      const xml = texto(relacion.destino);
      const etiquetaTabla = xml.match(/<table\b[^>]*>/)![0];
      const columnas = [...xml.matchAll(/<tableColumn\b[^>]*>/g)].map(([e]) => decodificar(atributo(e, 'name')!));
      const [desde, hasta] = atributo(etiquetaTabla, 'ref')!.split(':');
      const [, columnaDesde, filaDesde] = desde.match(/([A-Z]+)(\d+)/)!;
      const [, , filaHasta] = hasta.match(/([A-Z]+)(\d+)/)!;
      const filas: Record<string, string | null>[] = [];
      for (let fila = Number(filaDesde) + 1; fila <= Number(filaHasta); fila++) {
        filas.push(
          Object.fromEntries(
            columnas.map((columna, i) => [columna, celdas.get(`${numeroAColumna(columnaANumero(columnaDesde) + i)}${fila}`) ?? null]),
          ),
        );
      }
      tablas.set(atributo(etiquetaTabla, 'name')!, filas);
    }
  }

  return {
    celda: (hoja, referencia) => hojas.get(hoja)?.celdas.get(referencia) ?? null,
    tabla: (nombre) => {
      const filas = tablas.get(nombre);
      if (!filas) throw new Error(`No se encontró la tabla ${nombre} en ${ruta}`);
      return filas;
    },
  };
}

// Fecha de Excel (número de serie de días desde 1899-12-30) → "YYYY-MM-DD".
export function fechaExcelAIso(valor: string | null): string | null {
  if (!valor || Number.isNaN(Number(valor))) return null;
  return new Date(Math.round((Number(valor) - 25569) * 86400000)).toISOString().slice(0, 10);
}
