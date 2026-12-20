/** La página que pide la dirección (`?page=3`); la primera si falta o no es un número válido. */
export function leerPagina(params: URLSearchParams): number {
  const pagina = Number(params.get('page'))
  return Number.isInteger(pagina) && pagina > 1 ? pagina : 1
}
