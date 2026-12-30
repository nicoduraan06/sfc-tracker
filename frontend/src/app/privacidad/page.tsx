import Link from "next/link";

export const metadata = { title: "Privacidad · PÍSALO" };

const CORREO = "app.pisalo@gmail.com";

const APARTADOS: { titulo: string; texto: string }[] = [
  {
    titulo: "Qué es PÍSALO",
    texto:
      "Un proyecto personal hecho por un aficionado, gratis y sin publicidad. No es una app oficial ni tiene relación con el Sevilla FC, LaLiga o la RFEF. Los escudos, nombres y fotos son de sus dueños.",
  },
  {
    titulo: "No se juega con dinero",
    texto:
      "Los puntos de la porra y los Bilardines son solo un juego: no se compran, no se venden y no se pueden cambiar por dinero ni por premios.",
  },
  {
    titulo: "Qué guardamos",
    texto:
      "Tu email, tu nombre y tu contraseña (cifrada: nadie puede leerla). También tu foto si la pones, y lo que haces en la app: porras, ligas, cartas, logros, votos y avisos que quieres recibir. Si activas las notificaciones, a qué hora te llega cada una (se borra a los 30 días) y, si algo falla, los datos técnicos del móvil para poder arreglarlo.",
  },
  {
    titulo: "Para qué",
    texto:
      "Para que la app funcione: entrar en tu cuenta, jugar, mandarte los avisos que elijas y el correo para cambiar la contraseña. No vendemos tus datos ni los usamos para publicidad.",
  },
  {
    titulo: "Quién ve qué",
    texto:
      "Los demás usuarios pueden ver tu nombre, tu foto y tus puntos; en tus ligas, también tu colección de cartas. Tu email no lo ve ningún otro usuario.",
  },
  {
    titulo: "Con qué servicios",
    texto:
      "Los datos se guardan en Supabase (servidores en Irlanda). La web está en Vercel, las notificaciones las manda OneSignal, el correo sale por Gmail y Cloudflare comprueba que no eres un robot al entrar. Los marcadores se leen de ESPN.",
  },
  {
    titulo: "Borrar tus datos",
    texto:
      "Desde tu perfil, abajo del todo, puedes borrar tu cuenta y todo lo que hay en ella. Para ver o corregir tus datos, o para cualquier duda, escríbenos.",
  },
];

export default function PrivacidadPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-6">
      <Link href="/" className="toque self-start px-1 text-sm font-medium text-acento">
        ← Inicio
      </Link>
      <h1 className="px-1 text-3xl font-black tracking-tight">Privacidad</h1>
      <div className="tarjeta flex flex-col gap-5 p-6">
        {APARTADOS.map((a) => (
          <section key={a.titulo}>
            <h2 className="font-bold">{a.titulo}</h2>
            <p className="mt-1 text-sm leading-relaxed text-texto-2">{a.texto}</p>
          </section>
        ))}
        <a href={`mailto:${CORREO}`} className="toque self-start text-sm font-bold text-acento">
          {CORREO}
        </a>
      </div>
    </main>
  );
}
