const LADO_MAXIMO = 1400;
const PESO_MAXIMO = 650_000; // el servidor acepta hasta 700 KB

export const ERROR_FOTO = 'No se pudo leer la foto. Probá con una captura de pantalla.';

// Achica la foto y la pasa a JPEG antes de mandarla: pesa poco y se pierden los datos ocultos (lugar, celular).
// Devuelve el contenido en base64, sin el encabezado "data:".
export async function achicarFoto(archivo: File): Promise<string> {
  let imagen: ImageBitmap;
  try {
    imagen = await createImageBitmap(archivo);
  } catch {
    throw new Error(ERROR_FOTO);
  }
  const lienzo = document.createElement('canvas');
  const pincel = lienzo.getContext('2d');
  if (!pincel) throw new Error(ERROR_FOTO);
  for (let lado = LADO_MAXIMO, calidad = 0.8; lado >= 500; lado *= 0.75, calidad -= 0.05) {
    const escala = Math.min(1, lado / Math.max(imagen.width, imagen.height));
    lienzo.width = Math.max(1, Math.round(imagen.width * escala));
    lienzo.height = Math.max(1, Math.round(imagen.height * escala));
    pincel.fillStyle = '#fff'; // las capturas con transparencia quedarían en negro
    pincel.fillRect(0, 0, lienzo.width, lienzo.height);
    pincel.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    const base64 = lienzo.toDataURL('image/jpeg', calidad).split(',')[1] ?? '';
    if (base64 && base64.length * 0.75 <= PESO_MAXIMO) {
      imagen.close();
      return base64;
    }
  }
  imagen.close();
  throw new Error(ERROR_FOTO);
}
