# Reglas y Contexto del Agente de IA (Mueblería Hermanos Jota)

Este archivo define la identidad, el stack tecnológico y las reglas base que el Agente de IA debe seguir al trabajar en este proyecto evolutivo.

## 1. Identidad del Proyecto
- **Nombre:** E-commerce Mueblería Hermanos Jota
- **Naturaleza:** Proyecto evolutivo iterativo (Sprints del curso Full Stack Developer de ITBA).
- **Estrategia:** Priorizar código limpio e incrementable. Al refactorizar código de Sprints anteriores, mantener la compatibilidad o documentar claramente la migración.

## 2. Stack Tecnológico Base (Actualizable)
*Nota: Este stack crece con cada sprint. Revisar la carpeta `docs/sprints/` para confirmar requerimientos del sprint en curso.*
- **Frontend Actual:** React SPA (Componentes Funcionales, Hooks, Fetch) con React Router DOM (`useParams`, `useNavigate`, `useSearchParams`). Estado global con Context API: `AuthContext` (sesión) y `CartContext` (carrito y compra).
- **Backend Actual:** Node.js + Express (API REST) con CRUD de `/api/productos` (escritura solo para `admin`), autenticación en `/api/auth` y pedidos en `/api/pedidos`.
- **Autenticación:** contraseñas con bcrypt (`bcryptjs`) y JWT. Los endpoints protegidos usan `requireAuth` y `requireRole`; las páginas protegidas usan `<ProtectedRoute>`.
- **Tests:** `npm test` en `backend/` y en `client/`.
- **Persistencia Actual:** MongoDB Atlas con Mongoose. Los datos iniciales se cargan con `npm run seed` desde `backend/src/data/productos.js`.
- **Configuración:** secretos y URLs en variables de entorno (`backend/.env`, documentadas en `backend/.env.example`). Todo acceso a `process.env` del backend pasa por `backend/src/config/env.js`.
- **Despliegue:** frontend en Vercel (`client/`, variable `REACT_APP_API_URL`) y backend en Render (`backend/`, variables `MONGODB_URI`, `JWT_SECRET` y `CORS_ORIGINS`). URLs y pasos en la sección "Despliegue" del `README.md`.

## 3. Directrices Arquitectónicas Universales
- **Estructura Monorepo:** Respetar estrictamente la separación de responsabilidades: `/backend` para el servidor y `/client` para la interfaz.
- **Escalabilidad del Código:** Escribir código pensado para evolucionar. (Ej. Centralizar peticiones HTTP en servicios para que cuando cambie el backend, solo se toque un archivo; modularizar rutas en Express).
- **Manejo de Estados Asíncronos:** Toda petición de red en el frontend debe manejar explícitamente los estados: `loading`, `success`, y `error`.
- **Peticiones HTTP del Frontend:** Todas pasan por los servicios de `client/src/services/` (`productsService`, `authService`, `ordersService`), que usan `httpClient.js`. Los componentes y páginas nunca llaman a `fetch` directamente.

## 4. Reglas de Código
- **Idioma del Código:** Mantener variables, funciones y nombres de componentes en el idioma predominante del proyecto (inglés o mantener coherencia con lo existente).
- **Cero Deuda Técnica Consciente:** No dejar "TODOs" funcionales sin implementar.
- **Contexto Antes de Codear:** Antes de implementar un endpoint o vista nueva, el agente SIEMPRE debe consultar `docs/api_contracts.md` y las consignas en `docs/sprints/` para asegurarse de no romper reglas establecidas en fases anteriores.
- **Contratos Actualizados:** Al crear o modificar un endpoint, actualizar `docs/api_contracts.md` en el mismo cambio.
- **Secretos Fuera del Repo:** Nunca commitear archivos `.env` ni credenciales (por ejemplo, la URI de MongoDB). Documentar las variables necesarias en un `.env.example` sin valores reales.
