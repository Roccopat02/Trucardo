# Anotador de Truco

Web app para anotar los puntos del truco argentino desde el celular.
Sin publicidad, sin login, sin backend y sin trackers: todo queda guardado
en el navegador (localStorage).

## Qué hace

- Dos equipos en columnas ("Nosotros" y "Ellos"). Para cambiar el nombre, tocalo.
- Partida a 15 o a 30 puntos (a 30 por defecto).
- Los puntos se dibujan como palitos, en grupos de 5, con el separador de **BUENAS**.
- Botones +1, +2, +3, +4 y −1 por equipo. Tocar los palitos también suma 1.
- **Deshacer** revierte el último movimiento, sea del equipo que sea.
- Cuando un equipo gana, aparece un aviso con "Deshacer" y "Otra partida".
- Historial "Partidas de hoy" (hasta 30) con el contador de partidas ganadas.
- La pantalla no se apaga mientras la página está abierta (en los navegadores
  que soportan Screen Wake Lock).
- Modo oscuro automático según la configuración del teléfono.

## Archivos

```
Trucardo/
├── index.html   estructura de la página
├── styles.css   estilos (mobile-first, claro/oscuro)
├── app.js       lógica: estado, render(), localStorage, wake lock
└── README.md    este archivo
```

No hay dependencias ni paso de build. Las tipografías (Rye y Figtree) se cargan
desde Google Fonts.

## Probarla en local

### Opción 1: abrir el archivo

Hacé doble clic en `index.html` y se abre en el navegador. Así ya funciona todo,
salvo el bloqueo de pantalla (Wake Lock), que solo funciona en `https://`
o en `http://localhost`.

### Opción 2: Live Server (VS Code)

1. Instalá la extensión **Live Server** (de Ritwick Dey) en VS Code.
2. Abrí la carpeta del proyecto en VS Code.
3. Hacé clic derecho en `index.html` y elegí **Open with Live Server**.
4. Se abre en `http://127.0.0.1:5500/` y la página se recarga sola cada vez que guardás.

Si tenés Python instalado, también podés usar un servidor local:

```bash
python -m http.server 8000
```

y abrir `http://localhost:8000`.

### Verla en el celular

Para probar el diseño, lo más cómodo es el modo dispositivo del navegador
(F12 y después el ícono del celular en Chrome o Edge) con un ancho de 360 px.
Para probarla en un teléfono de verdad, lo más simple es publicarla en
GitHub Pages (ver abajo): así ya tiene HTTPS y funciona todo, incluido el Wake Lock.

## Publicarla en GitHub Pages

El repositorio ya existe: [Roccopat02/Trucardo](https://github.com/Roccopat02/Trucardo).

### 1. Subir los archivos

```bash
cd Trucardo
git add .
git commit -m "Anotador de truco"
git push
```

(También se pueden arrastrar los archivos en la web del repo: **Add file → Upload files** y **Commit changes**.)

### 2. Activar GitHub Pages (una sola vez)

1. En el repo, andá a **Settings** y después a **Pages** (menú de la izquierda).
2. En **Build and deployment**, en **Source**, elegí **Deploy from a branch**.
3. En **Branch**, elegí `main` y la carpeta `/ (root)`, y tocá **Save**.
4. Esperá uno o dos minutos y recargá Settings → Pages. La app queda en:
   `https://roccopat02.github.io/Trucardo/`

> GitHub Pages gratis necesita que el repo sea **público**.

### Actualizarla

Cada vez que subís cambios a `main` (por la web o con `git push`), GitHub Pages
vuelve a publicar la página en uno o dos minutos. Si en el celular seguís viendo
la versión vieja, recargá la página.

### Tip: agregarla a la pantalla de inicio

En el celular, abrí la dirección y, desde el menú del navegador, elegí
**Agregar a la pantalla de inicio**. Queda como un ícono más, a mano para la próxima partida.

## Privacidad

- No hay cuentas, servidor, analytics ni cookies.
- Los nombres, los puntos y el historial quedan solo en ese navegador. Si borrás
  los datos del sitio, se pierden.
- Lo único externo es Google Fonts, para las tipografías. Si no querés hacer
  ninguna petición a terceros, descargá las fuentes, ponelas en la carpeta del
  proyecto y reemplazá el `<link>` de Google Fonts en `index.html` por reglas
  `@font-face` en `styles.css`.
