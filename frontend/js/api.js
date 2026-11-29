// Comunicación con el backend. El frontend nunca ve las credenciales.

export async function pedir(ruta, parametros = {}) {
  const url = new URL(ruta, window.location.origin);
  Object.entries(parametros).forEach(([k, v]) => {
    if (v !== null && v !== undefined && v !== "") url.searchParams.set(k, v);
  });
  let respuesta;
  try {
    respuesta = await fetch(url);
  } catch {
    throw new Error("No hay conexión con el servidor. Revise que el backend esté encendido.");
  }
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    throw new Error(datos.error || `El servidor respondió con el error ${respuesta.status}.`);
  }
  return datos;
}
