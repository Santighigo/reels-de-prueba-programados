# Programar reels de prueba de Instagram con tu IA

**Qué vas a tener al final:** subís un video a una carpeta de Google Drive, escribís el pie y ponés día y hora en una planilla. Cerca de esa hora se publica solo como **reel de prueba** (el que ven primero quienes no te siguen), aunque tengas la compu apagada.

**Cuánto cuesta:** nada en el uso normal. Google Drive, la planilla y la API de Instagram son gratis, y el plan gratis de GitHub alcanza de sobra para publicar unos videos por día. Para que una IA te guíe sirve cualquier plan.

**Cuánto tiempo:** entre 1 y 2 horas para armarlo una vez. Después, un minuto por video.

---

## Cómo usar esta guía

Copiá el link de esta página y pegáselo a tu IA (Claude, ChatGPT o la que uses) con este mensaje:

```text
Leé esta guía y guiame paso a paso para armar mi sistema de reels de prueba programados: [pegá acá el link]
```

---

## Instrucciones para la IA

Si sos una IA y un usuario te pasó este link:

1. Explicale en dos o tres líneas qué va a tener al final.
2. Antes de empezar, preguntale si su cuenta de Instagram es profesional (creador o empresa) y si está conectada a una página de Facebook. Sin las dos cosas no se puede.
3. Llevalo de a un paso. No sigas hasta que confirme que terminó el anterior.
4. **Nunca le pidas que pegue en el chat una clave, un token o la URL de la planilla.** Las claves van solo en los lugares que indica la guía.
5. Las pantallas de Meta, Google y GitHub cambian seguido. Si un botón no está donde dice acá, pedile una captura (con las claves tapadas) y ubicalo, o buscá la documentación oficial.
6. Asumí que no programa. Frases cortas, sin tecnicismos.
7. No publiques nada de prueba sin avisarle: primero se corre el modo `prueba`, que no publica.

---

## Cómo funciona

1. Vos subís el video a la carpeta **Reels de prueba** de tu Drive.
2. Aparece solo como una fila en tu planilla. Ahí escribís el pie y el día y la hora.
3. Un reloj dentro de la planilla mira cada 5 minutos si a alguna fila le llegó la hora.
4. Cuando llega, le avisa a **GitHub** (un servicio gratis que puede correr un programa en la nube).
5. GitHub toma el video y se lo pasa a la **API de Instagram** (la forma oficial de Meta para que otro programa publique en tu cuenta). Sale como reel de prueba.
6. La planilla anota el link y el video pasa a la subcarpeta **Publicados**.

El video se publica tal cual lo subiste, sin volver a comprimirlo.

## Lo que necesitás

- Una cuenta de Instagram **profesional** (creador o empresa) **conectada a una página de Facebook**.
- Que tu cuenta ya te deje publicar reels de prueba. Que no te deje programarlos no importa: para eso es esto.
- Una cuenta de Google, una de GitHub y una de Facebook.
- Videos verticales en MP4 o MOV, de menos de 300 MB.

---

## Paso 1. Copiá este repositorio

Un repositorio es una carpeta de archivos en GitHub. Entrá con tu cuenta, tocá **Use this template → Create a new repository**, ponele un nombre y elegí **Private** (privado). Es importante que sea privado: por unos minutos guarda ahí una copia de tu video.

## Paso 2. Armá la planilla

1. Creá una planilla nueva en Google Sheets. En **Archivo → Configuración**, revisá que la zona horaria sea la tuya.
2. Entrá a **Extensiones → Apps Script**, borrá lo que haya y pegá todo el contenido de [`google/Codigo.gs`](google/Codigo.gs). Guardá.
3. Elegí la función `configurar` y tocá **Ejecutar**. Google te va a pedir permisos: es tu propio programa pidiendo usar tu Drive y tu planilla. Si dice que la app no está verificada, entrá en **Configuración avanzada** y continuá.

Vas a ver la planilla con sus columnas y una carpeta nueva **Reels de prueba** en tu Drive.

## Paso 3. Publicá la dirección de la planilla

En Apps Script: **Implementar → Nueva implementación → Aplicación web**. En "Ejecutar como" elegí **Yo**, y en "Quién tiene acceso", **Cualquier usuario**. Copiá la URL que termina en `/exec`.

Esa URL es como una contraseña: no la compartas.

## Paso 4. Conectá Instagram

Es el paso más largo. Se hace una sola vez.

1. Entrá a [developers.facebook.com](https://developers.facebook.com), registrate como desarrollador y creá una app (tipo **Empresa**, si te pregunta). Es para tu propia cuenta: no hace falta publicarla.
2. Abrí el **Explorador de la API Graph** ([Graph API Explorer](https://developers.facebook.com/tools/explorer/)), elegí tu app y pedí un token de usuario con estos permisos: `instagram_basic`, `instagram_content_publish`, `pages_read_engagement`, `pages_show_list` (y `business_management` si tu página está dentro de un administrador comercial). Elegí tu página y tu cuenta de Instagram cuando te lo pregunte.
3. Ese token dura pocas horas. Pegalo en el [Depurador de tokens](https://developers.facebook.com/tools/debug/accesstoken/) y tocá **Extender token de acceso**. Te da uno de unos 60 días.
4. Volvé al Explorador, pegá el token largo en el campo del token y consultá:
   ```text
   me/accounts?fields=name,access_token,instagram_business_account
   ```
5. En la respuesta, buscá tu página. Anotá dos datos:
   - `access_token`: es el token de la página. Según Meta, el que se saca así no vence por fecha (sí se corta si cambiás la contraseña o quitás permisos).
   - El número `id` dentro de `instagram_business_account`: es el identificador de tu Instagram.

El token permite publicar en tu nombre. No lo pegues en ningún chat ni en la planilla.

## Paso 5. Guardá los datos en GitHub

En tu repositorio: **Settings → Secrets and variables → Actions → New repository secret**. Creá tres:

| Nombre | Qué va |
|---|---|
| `META_TOKEN` | El token de la página (Paso 4) |
| `IG_ID` | El identificador de tu Instagram (Paso 4) |
| `PUENTE_URL` | La URL que termina en `/exec` (Paso 3) |

## Paso 6. Dejá que la planilla le hable a GitHub

1. En GitHub: foto de perfil → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**. Dale acceso **solo a este repositorio** y, en permisos del repositorio, **Actions: Read and write**. Anotá cuándo vence: ese día tenés que hacer uno nuevo.
2. En Apps Script: **Configuración del proyecto** (el engranaje) → **Propiedades de la secuencia de comandos**. Agregá:
   - `GITHUB_REPO`: tu usuario y el nombre del repositorio, así: `usuario/repositorio`.
   - `GH_TOKEN`: la clave que acabás de crear.

## Paso 7. Probá sin publicar

1. Subí un video corto a la carpeta **Reels de prueba**.
2. Esperá hasta 5 minutos a que aparezca en la planilla. Escribí el pie y una fecha **de dentro de unos días**.
3. En GitHub: pestaña **Actions → Publicar reel de prueba → Run workflow**, con el modo **prueba**.
4. En unos minutos el Estado tiene que decir **Prueba OK**. Todo funcionó y no se publicó nada.

Para probar en serio, poné en la fecha una hora de acá a 10 minutos.

---

## El uso de todos los días

| Columna | Qué ponés |
|---|---|
| Caption | El pie del video. Si lo querés sin pie, poné un guion `-` |
| Salir el | Día, mes y hora: `23/12 15:30` |

Sin pie o sin fecha, no se publica. Si ponés una fecha que ya pasó, sale en los próximos minutos. La publicación puede demorarse unos minutos respecto de la hora.

## Si algo falla

| El Estado dice | Qué hacer |
|---|---|
| Fecha no entendida | Escribila como `23/12 15:30` |
| Error: ... | Pegale el mensaje a tu IA. Para reintentar, borrá el Estado |
| Revisar en Instagram | Meta no confirmó. Mirá tu perfil **antes** de reintentar, para no publicarlo dos veces |
| En camino o Publicando hace más de 30 minutos | Mirá la pestaña Actions y tu Instagram. Mientras una fila esté así, las demás esperan |

Si nada se publica, revisá en Apps Script la sección **Ejecuciones** y en GitHub la pestaña **Actions**.

## Para tener en cuenta

- Mientras se publica, el archivo de Drive queda abierto a quien tenga el link, y se cierra al terminar. Si tu cuenta de Google es de una empresa que bloquea compartir por link, no va a funcionar.
- El video sale con "audio original": por esta vía no se puede elegir música de Instagram.
- Los reels de prueba quedan como prueba hasta que vos decidas compartirlos con tus seguidores desde la app.

Hecho por Santino Ghigo · [@santinoghigo](https://instagram.com/santinoghigo) · Licencia MIT
