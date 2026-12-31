<div align="center">

<img src="frontend/public/icons/icon-192.png" width="96" alt="Logo de PÍSALO">

# PÍSALO

**La app para vivir el Sevilla FC con tus amigos: partidos en directo, porra con cuotas, ligas privadas y cartas coleccionables en 3D.**

[**Abrir la app →**](https://sfc-tracker.vercel.app)

![Next.js](https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React_19-20232a?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-0ea5e9?logo=tailwindcss&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000?logo=threedotjs)
![Android](https://img.shields.io/badge/Android-34a853?logo=android&logoColor=white)
![Python](https://img.shields.io/badge/Python_3.12-3776ab?logo=python&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-1c1c1c?logo=supabase)

</div>

| Inicio | Porra | Gachapón 3D |
| :---: | :---: | :---: |
| <img src="docs/inicio.webp" width="250" alt="Inicio con la cuenta atrás del próximo partido"> | <img src="docs/porra.webp" width="250" alt="Porra con las cuotas del partido"> | <img src="docs/gachapon.webp" width="250" alt="Máquina de gachapón en 3D"> |
| **Ligas de amigos** | **Logros** | **Calendario** |
| <img src="docs/liga.webp" width="250" alt="Clasificación de una liga privada"> | <img src="docs/logros.webp" width="250" alt="Medallas conseguidas y por conseguir"> | <img src="docs/calendario.webp" width="250" alt="Próximos partidos del Sevilla"> |

El nombre viene de la famosa frase de Carlos Bilardo en el banquillo del Sevilla. En Android tiene su propia app y en iPhone se instala como PWA. En los dos manda avisos. Funciona entera con planes gratuitos.

## Qué hace

- **Partidos en directo.** Marcador, reloj, cronología, VAR, alineación y tanda de penaltis, con la clasificación de LaLiga moviéndose según los resultados del momento.
- **Avisos push.** Convocatoria, alineación, goles, expulsiones, final, fichajes, sorteos y la tirada gratis del día. Cada persona elige cuáles quiere.
- **Porra con cuotas.** Boletos simples y combinados sobre resultado, goles, jugadores, córners o tarjetas. Sin dinero real: se juega con puntos.
- **Ligas privadas.** Se entra con un código y cada 5 partidos se reparten premios.
- **Gachapón y álbum.** Una máquina en 3D que da cartas de momentos históricos, con rarezas, brillos holográficos y páginas que completar.
- **Y además:** plantilla con estadísticas y valor de mercado, cuadros de Copa y Europa, noticias de siete medios clasificadas por tema, minijuegos en el descanso, votación del MVP, 38 logros y resumen de la temporada.

## Cómo funciona

```mermaid
flowchart LR
    subgraph Fuentes
        FD[football-data.org]
        ESPN[ESPN]
        TM[Transfermarkt]
        RSS[RSS de medios]
        ODDS[The Odds API]
    end

    subgraph Actions[GitHub Actions]
        PY[Scripts de Python<br/>datos, puntos, premios]
    end

    subgraph Vercel
        WEB[Next.js<br/>páginas en caché]
        API[Rutas de API<br/>boletos, MVP, avisos]
    end

    DB[(Supabase<br/>PostgreSQL + Auth)]
    CRON[cron-job.org<br/>cada minuto]
    PUSH[OneSignal]
    APP([App de Android<br/>o PWA])

    FD & ESPN & TM & RSS & ODDS --> PY --> DB
    CRON --> API
    ESPN --> API
    API <--> DB
    API & PY --> PUSH --> APP
    DB --> WEB --> APP
    APP <-- "sesión y RLS" --> DB
    ESPN -- "directo" --> APP
```

Los datos que cambian despacio los guardan los scripts de Python. Lo que no puede esperar (el marcador) lo lee el móvil directamente, y de los avisos se encarga una función que se despierta cada minuto.

## Decisiones técnicas

**Las cuotas salen de un modelo propio.** Estima los goles esperados de cada equipo según su ataque y su defensa, y con una distribución de Poisson saca la probabilidad de cada marcador. Las combinadas se calculan sobre los marcadores en los que se cumplen todas las selecciones, así que dos apuestas relacionadas no pagan de más. La cuota se vuelve a calcular en el servidor: la que manda el navegador no cuenta.

**La economía vive en la base de datos.** Tirar del gachapón, cobrar un premio o cerrar una ronda son funciones de PostgreSQL: o se completan enteras o no pasa nada, y el azar no lo decide el cliente. Los premios no se pueden cobrar dos veces aunque un script se repita.

**Una app de Android que no duplica la web.** Android retrasaba los avisos web con el móvil en reposo, así que la app los recibe de forma nativa con prioridad alta. El resto es la misma web a pantalla completa (Trusted Web Activity): los cambios llegan a todos sin publicar otra versión. Se distribuye fuera de Play Store: cuando hay versión nueva, la descarga ella misma y abre el instalador de Android.

**3D que no castiga al móvil.** Three.js se descarga solo cuando hace falta. Si el teléfono pierde la gráfica o no puede con la escena, la tirada continúa con una versión en 2D. A los móviles con poca memoria se les quitan desenfoques y 3D de adorno, con el mismo diseño.

**Preparada para que fallen los demás.** Cada fuente externa se sincroniza por separado: si una se cae, las otras siguen, y la que falló se reintenta. Las notificaciones que no llegan a activarse quedan registradas con su motivo.

**Dentro del plan gratuito.** Páginas en caché, consultas en directo desde el navegador y tareas pesadas en GitHub Actions, para gastar lo mínimo en el servidor.

## Seguridad y privacidad

- *Row Level Security* en las tablas: cada persona solo escribe lo suyo y los boletos ajenos no se ven hasta que toca.
- Las claves privadas solo existen en el servidor y en los secretos de GitHub y Vercel.
- Registro con captcha (Cloudflare Turnstile) y recuperación de contraseña por correo.
- Cada usuario puede [borrar su cuenta](https://sfc-tracker.vercel.app/privacidad) y sus datos desde el perfil.

## Stack

| | |
| --- | --- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, Motion |
| **Android** | Java, Trusted Web Activity y SDK nativo de OneSignal |
| **3D** | Three.js con React Three Fiber |
| **Backend** | Rutas de API de Next.js, Python 3.12, funciones PL/pgSQL |
| **Datos** | PostgreSQL en Supabase, con Auth, Storage y RLS |
| **Avisos** | OneSignal: nativos en Android y Web Push en el resto |
| **Automatización** | GitHub Actions y cron-job.org |
| **Alojamiento** | Vercel |

## Estructura

```
frontend/
  src/app/          páginas y rutas de API
  src/components/   interfaz, por secciones (porra, cartas, gachapón, partido…)
  src/lib/          lógica: cuotas, directo, avisos, logros…
backend/
  sync_*.py         una tarea de sincronización por archivo
  cuotas.py         modelo de goles esperados
  sql/              migraciones de la base de datos, numeradas
android/            app de Android: arranque, avisos y actualizaciones
.github/workflows/  sincronización programada
```

## Ponerla en marcha

Hace falta Node 22.18 o posterior, Python 3.12 y un proyecto de Supabase con las tablas creadas.

```bash
# Web
cd frontend
npm install
npm run dev          # http://localhost:3000

# Sincronización de datos
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
python sync_all.py
```

| Archivo | Variables |
| --- | --- |
| `frontend/.env.local` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `SUPABASE_SECRET_KEY`, `ONESIGNAL_API_KEY`, `CRON_SECRET` |
| `backend/.env` | `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `FOOTBALL_DATA_KEY`, `ONESIGNAL_API_KEY`, `ODDS_API_KEY` |

La app de Android se construye desde `android/` con `./gradlew assembleRelease`. Hacen falta una firma propia y el `google-services.json` de Firebase, que no están en el repositorio.

Comprobaciones:

```bash
cd frontend && npx tsc --noEmit && npm run lint
node src/lib/contrasena.test.ts      # y el resto de *.test.ts
cd ../backend && python test_precio.py   # y el resto de test_*.py
```

---

Hecha por [Nicolás Durán Rodríguez](https://github.com/nicoduraan06). Proyecto de aficionado, sin ánimo de lucro y sin relación con el Sevilla FC. Los escudos, nombres y marcas pertenecen a sus dueños.

© 2026 Nicolás Durán Rodríguez. Todos los derechos reservados. Código publicado solo como portfolio: se puede consultar, pero no reutilizar sin permiso.
