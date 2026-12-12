# MiCRM — por Mario. A. L. Crea

Aplicación de escritorio nativa para Windows (Electron) y versión móvil Android (Capacitor), con asistente de IA (Gemini o NVIDIA con tu clave API).

## 1. APK para el teléfono (con GitHub)
1. Crea un repositorio en GitHub (privado) y sube TODO el contenido de esta carpeta.
2. Pestaña **Actions** → **Build MiCRM (Android APK)** → **Run workflow**.
3. Al terminar (unos minutos) abre la ejecución y descarga el artefacto **MiCRM-APK** (un ZIP con `app-debug.apk`).
4. Pásalo al teléfono, ábrelo y permite “instalar apps de origen desconocido” cuando Android lo pida.
Los datos del teléfono son locales a ese teléfono; no se sincronizan con la PC.

## 2. Instalador de Windows (con GitHub)
Mismo repositorio → Actions → **Build MiCRM (Windows)** → Run workflow → descarga **MiCRM-Setup** (`MiCRM-Setup-0.1.0.exe`).
Alternativa sin GitHub: usa **MiCRM-Windows.zip** (carpeta lista + `Instalar-MiCRM.bat`).

## 3. Conectar la IA
Menú **Conexión IA**:
- **Gemini**: crea una clave en Google AI Studio (botón en la pantalla), pégala, “Cargar modelos”, elige uno, “Probar conexión”, “Guardar”.
- **NVIDIA**: crea una clave en build.nvidia.com (empieza por `nvapi-`) y haz lo mismo. La URL base se puede cambiar para usar un servidor compatible (p. ej. Ollama en `http://localhost:11434/v1`).
Si la prueba falla con 401/403, la clave no tiene acceso de inferencia (en NVIDIA suele faltar verificar la cuenta). El mensaje del proveedor se muestra tal cual.

## Desarrollo
```
npm install
npm test            # 23 pruebas
npm start           # abre la app de escritorio
npm run dist        # instalador (en Windows)
npm run android:sync
```
