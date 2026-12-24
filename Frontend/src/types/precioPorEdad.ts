export interface PrecioPorEdad {
  id: string;
  torneoId: string;
  categoriaEdad: string; // lista abierta; ver ConfiguracionGeneral.categoriasEdadTorneo
  precio: number;
  precioDosCategorias: number | null; // precio total si se anota en 2 categorías; va en la fila de su 1ª categoría
}

export interface PrecioPorEdadConTorneo extends PrecioPorEdad {
  torneo: { id: string; nombre: string };
}
