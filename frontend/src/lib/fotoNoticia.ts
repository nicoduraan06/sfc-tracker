// Los medios mandan la foto a tamaño grande (hasta 1 MB) aunque aquí se vea en
// pequeño. Casi todos la tienen también en otros tamaños, cambiando un trozo de
// la dirección; los que no, pasan por el optimizador de Vercel. Si ese tamaño no
// existe (o se acaba el cupo gratis), FotoNoticia vuelve a la original.
// shortcut: 5.000 fotos optimizadas al mes en el plan gratis y se gastan unas
// 800; si se añaden medios sin tamaños propios, volver a hacer la cuenta.
const optimizada = (url: string, grande: boolean) =>
  `/_next/image?url=${encodeURIComponent(url)}&w=${grande ? 828 : 384}&q=75`;

export function fotoNoticia(url: string, grande: boolean): string {
  // WordPress: foto-1024x512.png (guarda siempre copias de 300 y 768 de ancho)
  const wp = /-1024x(\d+)(\.\w+)$/.exec(url);
  if (wp && url.includes("/wp-content/")) {
    // En grande, sus PNG siguen pesando 350 KB
    if (grande && url.startsWith("https://www.vamosmisevillafc.com/")) return optimizada(url, true);
    const ancho = grande ? 768 : 300;
    return url.replace(wp[0], `-${ancho}x${Math.round((+wp[1] * ancho) / 1024)}${wp[2]}`);
  }
  // Estadio Deportivo: foto_1280x720.jpeg
  if (url.includes("images.estadiodeportivo.com/"))
    return url.replace(/_1280x720(\.\w+)$/, grande ? "_800x450$1" : "_400x225$1");
  // Blogger: .../s72-w640-h426-c/foto.jpg (la del RSS es de 72 px: borrosa)
  if (url.includes("blogger.googleusercontent.com/"))
    return url.replace(/\/[swh]\d+(-[^/]*)?(\/[^/]+)$/, grande ? "/w800$2" : "/w400$2");
  // Marca y Muchodeporte solo tienen la original
  if (/^https:\/\/(objetos\.estaticos-marca|d3ikwi7vygxzy7\.cloudfront)\.(com|net)\//.test(url))
    return optimizada(url, grande);
  return url;
}
