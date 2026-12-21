# VozLibro

Aplicación de escritorio para Windows que extrae texto de archivos PDF y lo convierte en audiolibros MP3. Incluye selección de libro completo o secciones/capítulos, velocidad variable y seis voces: español latinoamericano (predeterminado), inglés, portugués brasileño, italiano, alemán y francés.

## Desarrollo

Requisitos: Node.js 20.19+ (o 22.12+) y npm.

```powershell
npm install
npm run dev
```

## Crear el instalador de Windows

```powershell
npm run dist:win
```

El instalador NSIS se genera en `release/`. Para probar el build de la interfaz sin abrir Electron:

```powershell
npm run build
```

## Uso y privacidad

Selecciona un PDF o arrástralo a la ventana. El texto se extrae localmente; los encabezados de capítulo habituales se detectan automáticamente y, si no se reconocen, se ofrecen secciones de 20 páginas. Los saltos de línea y párrafo se convierten en espacios para evitar pausas artificiales; se mantienen los signos de puntuación. Los PDF escaneados sin capa de texto necesitan OCR previo. Los MP3 generados se pueden escuchar desde el reproductor integrado; la aplicación recuerda el último audiolibro y guarda automáticamente el avance para retomarlo al volver a abrirla.

La voz se genera mediante el servicio en línea Microsoft Edge Read Aloud, sin una clave API. Se requiere internet durante la conversión y el texto extraído se envía al servicio de voz; el archivo PDF original permanece en el equipo. No se fija un tamaño máximo para el PDF, pero los documentos muy grandes dependen de la memoria disponible y pueden tardar más.

## Instalar en iPhone, iPad y Android sin cuenta de desarrollador

La versión móvil es una PWA: no se publica en App Store ni Play Store y no necesita cuentas de desarrollador. Usa la síntesis de voz disponible en el teléfono, guarda el texto extraído y el avance en el almacenamiento local del navegador, y no genera MP3. Para instalarla desde internet, debe estar publicada en una dirección HTTPS.

Para publicarla gratis en GitHub Pages:

1. Sube estos cambios a la rama `main` del repositorio.
2. En GitHub, abre **Settings → Pages** y elige **GitHub Actions** como fuente de publicación.
3. Abre **Actions → Deploy mobile PWA → Run workflow** y espera a que termine correctamente.
4. Copia la URL de GitHub Pages que aparece en el entorno `github-pages`.
5. En iPhone/iPad, abre esa URL en Safari, toca **Compartir → Añadir a pantalla de inicio**.
6. En Android, abre la URL en Chrome, toca **⋮ → Instalar aplicación** o **Añadir a pantalla de inicio**.

La PWA debe desplegarse sobre HTTPS para que el navegador permita instalarla y activar su caché. La lectura usa voces del dispositivo y puede pausarse si el sistema suspende el navegador en segundo plano.
