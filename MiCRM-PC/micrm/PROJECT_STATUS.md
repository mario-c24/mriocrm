# MiCRM — Estado del proyecto (v0.1.0)

Desarrollado por Mario. A. L. Crea.

| Módulo | Estado |
|---|---|
| Aplicación Electron segura (aislamiento, sandbox, CSP, IPC con lista blanca y validación Zod) | Completado y verificado (Linux/Xvfb) |
| Diseño Liquid Glass verde/azul/negro, modo claro/oscuro, reduce-motion | Completado; revisado por captura en modo oscuro; modo claro sin revisar |
| Estructura de carpetas de datos (fuera del programa) + protección anti path-traversal | Completado y verificado |
| Módulo ALMACENAMIENTO (tamaño por módulo, abrir carpeta) | Completado; "abrir carpeta" no verificado |
| Cambio de ubicación de datos desde la UI | Pendiente |
| SQLite, migraciones versionadas, auditoría | Completado y verificado |
| Copias de seguridad con manifiesto SHA-256, verificación y restauración | Completado y verificado (pruebas); restauración desde la UI no probada en Electron |
| Clientes (CRUD, estados, etiquetas, búsqueda, seguimientos, borrado lógico) | Completado y verificado |
| Conexión IA: Gemini y NVIDIA por clave API, modelos listados desde el proveedor, prueba real de conexión | Completado y verificado contra servidores simulados; NO probado con servicios reales (sin acceso desde este entorno) |
| Clave API cifrada (DPAPI de Windows vía safeStorage), nunca en texto plano ni visible | Verificado con cifrado simulado; el cifrado real de Windows no se pudo probar |
| Asistente: lee clientes solo, propone altas/cambios y exige confirmación; sin herramienta de borrado; datos tratados como datos (anti inyección) | Completado y verificado (pruebas + Electron) |
| Inicio de sesión con cuenta Gemini | No incluido: Google no ofrece ese acceso para apps de terceros con una cuenta normal; se usa clave de AI Studio |
| Versión Android (Capacitor, datos locales, misma interfaz adaptable) | Proyecto generado; pruebas de lógica OK; APK NO compilado ni instalado (sin Android SDK aquí). Lo compila GitHub Actions |
| Login, roles y permisos | Pendiente (Fase 6) |
| Ventas, inventario, finanzas, documentos, comunicaciones | Pendiente |
| IA / Ollama / memoria / RAG | Pendiente |
| Telegram | Pendiente |
| Automatizaciones, telefonía | Pendiente |
| Instalador MiCRM-Setup.exe | Configurado, NO generado ni probado (requiere Windows) |
| Acceso directo en escritorio, instalar/desinstalar | Configurado en NSIS, no verificado |
| Logotipo / icono | Pendiente: se usa el icono por defecto de Electron |

## Pruebas
- 9 pruebas automáticas (almacenamiento, BD, clientes, inyección SQL, respaldos corruptos): pasan.
- Prueba de humo en Electron real: validación de formulario, crear cliente, crear copia verificada, canal IPC no permitido rechazado, sin `require`/`process` en la interfaz.
