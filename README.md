# FIRE OPS - IncendiosMapa

[Vue 3] [Leaflet] [Socket.IO] [Fastify] [Tiempo real]

Plataforma web para simular y visualizar la expansion de incendios en tiempo real sobre mapa.

**Creado por: Erik Alan Alvarez**

---

## 1) Que es este proyecto

`IncendiosMapa` es una web app operacional con dos roles:

- `Administrador`: dibuja el frente de fuego en vivo.
- `Visor`: observa en tiempo real el avance del incendio.

El render del incendio se hace en `Canvas overlay` sobre Leaflet para mantener buen rendimiento con muchos puntos.

---

## 2) Stack tecnico

- Frontend: `Vue 3 + Vite`
- Mapa: `Leaflet`
- Realtime: `Socket.IO`
- Backend: `Node.js + Fastify + Socket.IO`
- Persistencia (opcional): `PostgreSQL` para replay/historico

---

## 3) Estructura del proyecto

```text
incendiosmapa/
  client/             # Frontend Vue 3 + Vite + Leaflet
  server/             # Backend Fastify + Socket.IO
  DESIGN_SYSTEM.md    # Wireframes, tokens y lineamientos UI
```

---

## 4) Prerrequisitos

Instala antes de comenzar:

- `Node.js 18+` (recomendado 20+)
- `npm 9+`
- Navegador moderno (Chrome/Edge/Firefox)

Validacion rapida:

```bash
node -v
npm -v
```

---

## 5) Instalacion paso a paso

### Paso A: clonar o abrir proyecto

Si ya tienes la carpeta local, entra directo:

```bash
cd c:\laragon\www\incendiosmapa
```

### Paso B: instalar backend

```bash
cd server
npm install
```

### Paso C: instalar frontend

```bash
cd ..\client
npm install
```

---

## 6) Como correr en desarrollo

Necesitas **2 terminales**.

### Terminal 1 - Backend

```bash
cd c:\laragon\www\incendiosmapa\server
npm run dev
```

Backend por defecto:

- `http://127.0.0.1:3000`
- Health check: `http://127.0.0.1:3000/health`

### Terminal 2 - Frontend

```bash
cd c:\laragon\www\incendiosmapa\client
npm run dev
```

Frontend por defecto:

- `http://127.0.0.1:5173`

---

## 7) Importante sobre puertos

- `3000` = backend/socket (API realtime)
- `5173` = interfaz web (UI)

Si abres `3000` esperando la interfaz, no la veras ahi.

---

## 8) Configuracion inicial por defecto

- Centro inicial de mapa: `Queretaro, MX`
- Coordenadas: `20.5888, -100.3899`
- Zoom inicial: `11`

La simulacion automatica del backend tambien parte de esa zona.

---

## 9) Guia de uso (Admin y Visor)

### A) Entrar como Administrador

1. Abre `http://127.0.0.1:5173`.
2. En panel derecho > `Simulacion`:
3. `Servidor`: `http://127.0.0.1:3000`
4. `Sesion`: por ejemplo `demo`
5. `Rol`: `Administrador`
6. Pulsa `Conectar`
7. Usa herramientas de la izquierda (`Frente`, `Brocha`) y dibuja sobre el mapa.

### B) Entrar como Visor

1. Abre otra pestana del navegador.
2. Entra a la misma URL `http://127.0.0.1:5173`.
3. Misma `Sesion`.
4. `Rol`: `Visor`.
5. Pulsa `Conectar`.
6. Veras en vivo lo que dibuja el Administrador.

### C) Pestaña Ayuda

Dentro del panel derecho existe `Ayuda` con explicacion rapida de:

- Flujo de uso
- Significado de parametros
- Comportamiento de simulacion

---

## 10) Parametros de simulacion (que hace cada uno)

- `Velocidad de propagacion (km/h)`: acelera la expansion visual del frente.
- `Intensidad`: aumenta presencia visual del nucleo de llama.
- `Opacidad`: controla transparencia general del fuego.
- `Direccion del viento`: referencia operacional visual.
- `Throttle (ms)`: controla frecuencia de envio de puntos por socket.
- `Distancia minima (px)`: simplifica puntos para estabilidad y rendimiento.

---

## 11) Pruebas recomendadas (checklist)

### Prueba 1 - Conexion basica

- Backend arriba en `3000`
- Frontend arriba en `5173`
- Conectar sin errores

### Prueba 2 - Realtime Admin -> Visor

- Admin dibuja
- Visor ve trazos en tiempo real
- Sin retraso notable

### Prueba 3 - Reconexion

- Desconecta red o backend unos segundos
- Vuelve a conectar
- Verifica `catch-up` por snapshot

### Prueba 4 - Modo simulacion automatica

- Deja solo visores, sin admin
- Deben aparecer trazos de demo automaticamente

### Prueba 5 - Rendimiento

- Monitorea FPS y latencia en la barra inferior
- Ajusta `Throttle` y `Distancia minima` si hace falta

---

## 12) Eventos Socket usados

- `session:join`
- `session:meta`
- `session:reset`
- `fire:stroke:start`
- `fire:stroke:points`
- `fire:stroke:end`
- `snapshot:request`
- `snapshot:state`
- `system:ping`

Todos los eventos de stroke incluyen `sessionId`, `strokeId`, `seq` y `timestamp`.

---

## 13) Build de produccion

### Frontend

```bash
cd client
npm run build
```

Salida en:

- `client/dist`

### Backend (verificacion sintaxis)

```bash
cd server
node --check src/index.js
```

---

## 14) Problemas comunes y solucion

### "No jala" en `http://127.0.0.1:3000`

Es normal para UI. Ese puerto es backend.
Abre la interfaz en `http://127.0.0.1:5173`.

### No conecta socket

- Verifica backend corriendo en `3000`
- Revisa campo `Servidor` en pestaña `Simulacion`
- Revisa firewall o proxy local

### Trazo con retraso

- Baja `Throttle` (por ejemplo 20-30 ms)
- Reduce `Distancia minima`
- Usa hardware acceleration en navegador

---

## 15) Roadmap sugerido

- Persistencia PostgreSQL para replay completo
- Auditoria de sesiones
- Exportacion de eventos
- Pruebas de carga con 100+ visores

---

## 16) Creditos

Proyecto desarrollado y documentado por:

**Erik Alan Alvarez**
