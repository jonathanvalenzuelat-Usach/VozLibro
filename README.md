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

Selecciona un PDF o arrástralo a la ventana. El texto se extrae localmente; los encabezados de capítulo habituales se detectan automáticamente y, si no se reconocen, se ofrecen secciones de 20 páginas. Los saltos de línea y párrafo se convierten en espacios para evitar pausas artificiales; se mantienen los signos de puntuación. Los PDF escaneados sin capa de texto necesitan OCR previo.

La voz se genera mediante el servicio en línea Microsoft Edge Read Aloud, sin una clave API. Se requiere internet durante la conversión y el texto extraído se envía al servicio de voz; el archivo PDF original permanece en el equipo. No se fija un tamaño máximo para el PDF, pero los documentos muy grandes dependen de la memoria disponible y pueden tardar más.
