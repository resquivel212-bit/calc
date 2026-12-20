# Calculadora mágica – instrucciones

## 1. Qué hay en la carpeta

- `index.html`, `css/style.css`, `js/*.js`: la aplicación.
- `manifest.json`, `sw.js`, `icons/`: lo que la hace instalable y la hace funcionar sin conexión.
- `test/`: pruebas automáticas (opcionales, se ejecutan con `node test/run-tests.js`).

## 2. Cómo ponerla en tu Pixel (una sola vez)

Android solo deja instalar una PWA si se abre desde una dirección segura (https). Por eso hay que
publicar la carpeta **una vez**. Después de instalada, funciona sin Internet y sin servidor.

**Opción A – GitHub Pages (gratis)**
1. En tu ordenador, abre https://github.com y entra en tu cuenta.
2. Crea un repositorio nuevo (por ejemplo `calc`). Ponlo **público**.
3. Pulsa “Add file → Upload files” y arrastra **el contenido** de la carpeta (no la carpeta en sí; `index.html` debe quedar en la raíz).
4. Ve a *Settings → Pages*, en “Branch” elige `main` y guarda.
5. Al cabo de un minuto aparece la dirección (algo como `https://tuusuario.github.io/calc/`).

**Opción B – Netlify Drop**
1. En el ordenador abre https://app.netlify.com/drop
2. Arrastra la carpeta completa. Te da una dirección https.

## 3. Instalar en el Pixel

1. Abre **Chrome** en el Pixel y entra en la dirección del paso anterior.
2. Menú ⋮ de Chrome → **“Instalar aplicación”** (o “Añadir a la pantalla de inicio”).
3. Aparece el icono “Calculadora”. Ábrelo desde ahí: se ve sin barra del navegador.
4. Pon el móvil en modo avión y ábrela otra vez para comprobar que funciona sin conexión.

Si algún día cambias archivos: en `sw.js` sube `VERSION` (`calc-v1` → `calc-v2`), vuelve a publicar
y abre la app una vez con Internet para que se actualice.

## 4. Cómo se hace el truco

1. Los espectadores eligen **cuatro números de dos cifras** (todos los escriben en su calculadora
   como `A×B×C×D+`, sin pulsar igual).
2. Tú escribes lo mismo en la tuya: `A × B × C × D +` → **modo mágico activado**.
3. Das el móvil a una persona y le pides que pulse **7 teclas numéricas** (o 6, según el ajuste)
   **sin mirar la pantalla**. Aparecen las cifras del sumando secreto.
4. Recuperas el móvil, lees el número en voz alta, todos lo teclean y pulsáis “=” a la vez.
   El resultado es la fecha y la hora: `DDMMAAHHMM`.

Detalles:
- Durante la fase aleatoria solo reaccionan las teclas numéricas y ⌫. Las demás se ignoran.
- Si la persona pulsa más teclas de las necesarias, las sobrantes se ignoran.
- Días 1 a 9: la calculadora no puede mostrar el cero inicial (05… sale como 5…).
- La vista previa del resultado está oculta durante el truco, para que no se vea la fecha antes de tiempo.

## 5. Ajustes secretos

Toca **5 veces seguidas, rápido, sobre la zona de la pantalla** (donde salen los números; no en las teclas).

- **Modo mágico**: activar/desactivar.
- **Tiempo previsto del truco** (10–90 s): desde “+” hasta “=”.
- **Reajustar en la última pulsación** + **Tiempo desde la última tecla**: corrige el minuto cuando la persona tarda más o menos de lo previsto.
- **Modo seguro**: añade margen y hace vibrar el móvil cuando el minuto objetivo ya ha empezado. Regla: no pulses “=” hasta notar la vibración.
- **Resultado objetivo**: muestra el minuto, el sumando y el reparto de cifras.
- **Registro de ensayos**: cada truco completado guarda cuánto tardaste. “Usar mis medias” ajusta los tiempos.
- **Autocomprobación**: simula 2.000 trucos dentro del propio móvil.
- **Reiniciar el truco**.

## 6. Cómo ensayar (importante)

1. Haz 10 ensayos completos, con alguien pulsando teclas y todo el proceso real.
2. Abre los ajustes secretos → mira “Registro de ensayos” → pulsa “Usar mis medias”.
3. Repite 10 ensayos más y mira el porcentaje de aciertos.
4. Si fallas por pulsar “=” demasiado pronto, activa el **modo seguro**.

## 7. Limitaciones

- El éxito depende de que “=” se pulse **dentro del minuto objetivo**. El resultado siempre es el mismo número; lo que cambia es si ese minuto coincide con el reloj.
- Los relojes de los asistentes deben estar en hora (mejor con hora automática).
- La persona que pulsa teclas verá que los dígitos de la pantalla no son los que pulsó. Pídele que no mire.
