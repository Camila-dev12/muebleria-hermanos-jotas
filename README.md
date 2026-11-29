# 🛋️ E-commerce Mueblería Hermanos Jota

### 🔗 Enlaces
| | URL |
|---|---|
| **Sitio** — React, desplegado en Vercel | https://muebleria-hermanos-jotas.vercel.app |
| **API REST** — Express, desplegada en Render | https://muebleria-hermanos-jota-api-yuwz.onrender.com/api/productos |
| Sitio estático original (Sprints 1 y 2) | https://muebleria-hermanos-jota-beta.vercel.app |

> La API usa el plan gratuito de Render: si estuvo un rato sin uso, la primera carga de productos puede tardar alrededor de un minuto.

### 🧪 Cuentas de prueba
Para probar el sitio sin registrarse, se puede [iniciar sesión](https://muebleria-hermanos-jotas.vercel.app/login) con cualquiera de estas cuentas:

| Nombre | Email | Contraseña | Rol | Qué permite |
|---|---|---|---|---|
| Cuenta ITBA | `cuentaitba@itba.edu.ar` | `cuentaitba` | `cliente` | Finalizar compras y ver el perfil y los pedidos |
| Admin ITBA | `adminitba@itba.edu.ar` | `adminitba` | `admin` | Lo mismo que un cliente y, además, administrar los productos en [`/admin`](https://muebleria-hermanos-jotas.vercel.app/admin) |

Son cuentas ficticias y compartidas, creadas solo para evaluar el proyecto. Los cambios son reales: las compras descuentan stock, y los productos que se crean, editan o eliminan cambian para todos.

También se puede crear una cuenta propia en [`/registro`](https://muebleria-hermanos-jotas.vercel.app/registro). Las cuentas nuevas tienen rol `cliente`.

**Grupo 15 — Comisión 2TT**

### 👥 Integrantes:
* Camila Antonela Corregidor Higa
* Nicolas Ferreyra
* Gonzalo Librandi

---

## 📌 Descripción del Proyecto

Este proyecto es una aplicación web **evolutiva** construida a lo largo de múltiples Sprints para el curso Full Stack Developer. 

El proyecto refleja el crecimiento desde un sitio web estático tradicional hacia una aplicación moderna cliente-servidor:
- **Fase Inicial (Sprints 1 y 2):** Maquetación y lógica frontend nativa (HTML5, CSS3, JavaScript Vanilla).
- **Sprints 3 y 4:** Refactorización completa a una arquitectura Monorepo. El frontend pasa a **React** y los datos son servidos por una API REST construida con **Node.js y Express**.
- **Sprints 5 y 6:** Persistencia en **MongoDB** con **Mongoose** y CRUD completo de productos (crear, leer, actualizar y eliminar). El frontend incorpora **React Router DOM** con rutas dinámicas y un panel de administración en `/admin` para crear, editar y eliminar productos.
- **Fase Final (Sprints 7 y 8):** E-commerce completo. Registro e inicio de sesión con **bcrypt** y **JWT**, rutas protegidas, carrito y sesión con **Context API**, y pedidos asociados a cada cliente.

### Funcionalidades
- **Catálogo:** filtros por categoría, búsqueda y detalle de cada producto.
- **Cuenta:** registro, inicio y cierre de sesión. La sesión se mantiene al recargar la página y el menú cambia según el usuario.
- **Compra:** el carrito se guarda en el navegador. Para finalizar la compra hay que iniciar sesión; después del login se vuelve al carrito. Si el pedido se registra bien, el carrito se vacía.
- **Mis pedidos:** historial de compras de cada cliente.
- **Administración:** alta, edición y baja de productos, solo para usuarios con rol `admin`.

---

## 🏗️ Arquitectura

```text
React (Vercel)  ⇄  API REST con Express (Render)  ⇄  MongoDB Atlas
```

El proyecto es un monorepo con dos aplicaciones independientes: `/client` y `/backend`.

**Frontend (`/client`)**
- `AuthContext` maneja la sesión y `CartContext` maneja el carrito y la compra.
- `<ProtectedRoute>` protege las páginas que requieren iniciar sesión o tener rol `admin`.
- Todas las peticiones pasan por `services/`, que agrega el header `Authorization: Bearer <token>`.

**Backend (`/backend`)**
- Cada petición pasa por rutas → middlewares → controladores → repositorios → modelos de Mongoose.
- Las contraseñas se guardan hasheadas con bcrypt. `requireAuth` verifica el JWT y `requireRole` verifica el rol.
- Al crear un pedido, el usuario sale del token, y los precios y el stock salen de la base de datos, nunca del navegador. El pedido y el descuento de stock se guardan en una misma **transacción**: si algo falla, no se guarda nada.

Más detalles en [docs/architecture.md](docs/architecture.md) y [docs/api_contracts.md](docs/api_contracts.md).

---

## 🎯 Objetivos y Requerimientos Evolutivos

El proyecto mantiene los objetivos de UI/UX originales (sitio responsivo, catálogo, carrito y formulario de contacto), pero la implementación técnica se ha actualizado:

* **Arquitectura:** De archivos estáticos servidos localmente a un entorno de Monorepo con separación Cliente/Servidor.
* **Frontend:** De manipulación directa del DOM con Vanilla JS a una jerarquía de componentes funcionales en React manejando el estado mediante hooks, con páginas y rutas de React Router (`useParams`, `useNavigate`).
* **Backend:** De datos hardcodeados en el frontend a un servidor Express con enrutamiento (`express.Router`) y middlewares, y de datos en memoria a una base de datos MongoDB.

### Rutas del frontend

| Ruta | Vista | Acceso |
|------|-------|--------|
| `/` | Inicio con productos destacados | Público |
| `/productos` | Catálogo con filtros por categoría y búsqueda (`?q=`) | Público |
| `/productos/:id` | Detalle del producto | Público |
| `/carrito` | Carrito y botón "Finalizar Compra" | Público (para comprar hay que iniciar sesión) |
| `/contacto` | Formulario de contacto | Público |
| `/registro` | Crear una cuenta | Público |
| `/login` | Iniciar sesión | Público |
| `/perfil` | Datos de la cuenta | Con sesión iniciada |
| `/mis-pedidos` | Historial de pedidos | Con sesión iniciada |
| `/admin` | Tabla de productos con acciones para ver, editar y eliminar | Rol `admin` |
| `/admin/crear-producto` | Alta de producto | Rol `admin` |
| `/admin/editar-producto/:id` | Edición de producto | Rol `admin` |

Si alguien sin sesión entra a una ruta protegida, se lo lleva a `/login` y, después de ingresar, vuelve a la página que quería ver.

### Endpoints de la API

| Método y ruta | Descripción | Acceso |
|---------------|-------------|--------|
| `GET /api/productos` y `GET /api/productos/:id` | Listado y detalle de productos | Público |
| `POST /api/productos`, `PUT` y `DELETE /api/productos/:id` | Crear, editar y eliminar productos | Rol `admin` |
| `POST /api/auth/registro` y `POST /api/auth/login` | Crear cuenta e iniciar sesión (devuelven el JWT) | Público |
| `GET /api/auth/perfil` | Datos del usuario | Con JWT |
| `POST /api/pedidos` | Crear un pedido | Con JWT |
| `GET /api/pedidos` y `GET /api/pedidos/:id` | Pedidos propios | Con JWT |

*(Para ver el historial completo de requerimientos por sprint, consultar la carpeta `/docs/sprints/`)*

---

## 🚀 Instalación y Ejecución (Fase Cliente-Servidor)

A partir de los Sprints 3 y 4, el proyecto requiere levantar dos servidores locales (uno para la API y otro para React). Necesitarás tener **Node.js** instalado.

### 1. Clonar el repositorio
```bash
git clone https://github.com/Camila-dev12/muebleria-hermanos-jotas.git
cd muebleria-hermanos-jotas
```

### 2. Levantar el Backend (Express)
Desde el Sprint 5, el backend necesita una base de datos **MongoDB** (por ejemplo, un cluster gratuito de MongoDB Atlas).

Abre una terminal y ejecuta:
```bash
cd backend
npm install
cp .env.example .env
```
Completa `backend/.env` con tus valores:

| Variable      | Obligatoria | Descripción                                              |
|---------------|-------------|----------------------------------------------------------|
| `MONGODB_URI` | Sí          | URI de conexión de MongoDB (Atlas > Connect > Drivers).  |
| `JWT_SECRET`  | Sí          | Clave para firmar los tokens de sesión. Debe ser larga y aleatoria (ver abajo cómo generarla). |
| `JWT_EXPIRES_IN` | No       | Duración de la sesión. Por defecto `7d`.                 |
| `CORS_ORIGINS` | No         | Sitios que pueden usar la API, separados por comas. Si no se define, se acepta cualquiera. |
| `PORT`        | No          | Puerto del servidor. Por defecto `3001`.                 |
| `DNS_SERVERS` | No          | Solo si aparece el error `querySrv ECONNREFUSED` al iniciar. Usar `8.8.8.8,1.1.1.1`. |

Para generar `JWT_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

> El archivo `.env` contiene credenciales y **no se sube al repositorio**.
>
> Conviene usar en desarrollo una base distinta de la de producción (cambiando el nombre al final de `MONGODB_URI`) y otro `JWT_SECRET`. Si se usa la misma base, los usuarios y pedidos de prueba se guardan en producción. Los pedidos usan transacciones: funcionan en Atlas, pero un MongoDB local tiene que estar configurado como *replica set*.

Si la base está vacía, carga los productos iniciales:
```bash
npm run seed
```
Si la base ya tiene productos, el script no hace nada. Para borrarlos y volver a cargar los iniciales, usa `npm run seed -- --reset`.

Luego inicia el servidor:
```bash
npm run dev
```

Para correr los tests del backend (no necesitan base de datos ni `.env`):
```bash
npm test
```

### 3. Levantar el Frontend (React)
Abre una **segunda terminal** en la raíz del proyecto y ejecuta:
```bash
cd client
npm install
npm start
```
La aplicación se abrirá en tu navegador consumiendo los datos de la API local. En desarrollo no hace falta configurar nada: las peticiones a `/api` pasan al backend por el `proxy` de `client/package.json`.

Para correr los tests del frontend:
```bash
cd client
npm test
```

### 4. Crear un usuario administrador
Por seguridad, todas las cuentas nuevas tienen rol `cliente`. Para convertir una en administradora:
1. Regístrate en el sitio.
2. En MongoDB Atlas, abre **Browse Collections** y busca tu cuenta en la colección `users`.
3. Cambia el campo `rol` de `cliente` a `admin` y guarda.
4. Recarga el sitio: en el menú aparece **Administración**.

---

## ☁️ Despliegue

| Parte    | Servicio | URL | Carpeta raíz | Build | Inicio |
|----------|----------|-----|--------------|-------|--------|
| Backend  | Render (Web Service) | https://muebleria-hermanos-jota-api-yuwz.onrender.com | `backend` | `npm install` | `npm start` |
| Frontend | Vercel | https://muebleria-hermanos-jotas.vercel.app | `client` | `npm run build` (automático) | — |

> El servicio de Render está conectado al repositorio por URL pública, así que **no se redespliega solo**: después de mergear cambios del backend en `main`, hay que entrar al servicio y usar **Manual Deploy → Deploy latest commit**. Vercel sí redespliega automáticamente con cada merge a `main`.

### Variables de entorno en producción

**Render (backend):**

| Variable       | Valor |
|----------------|-------|
| `MONGODB_URI`  | URI de MongoDB Atlas (la misma del `.env` local). |
| `JWT_SECRET`   | Clave larga y aleatoria, distinta de la de desarrollo. Sin ella, el backend no arranca. Si se cambia, todos los usuarios tienen que volver a iniciar sesión. |
| `CORS_ORIGINS` | URL del frontend en Vercel, ej. `https://mi-sitio.vercel.app`. Si hay más de una, separarlas con comas. |

> En Atlas, **Network Access** debe permitir `0.0.0.0/0`, porque Render no tiene una IP fija.

**Vercel (frontend):**

| Variable            | Valor |
|---------------------|-------|
| `REACT_APP_API_URL` | URL del backend en Render, sin barra final, ej. `https://mi-backend.onrender.com`. |

> Vercel lee esta variable **al compilar**: si se cambia, hay que volver a desplegar (Deployments → Redeploy).
>
> El archivo `client/vercel.json` redirige todas las rutas a `index.html`, para que al recargar o compartir links como `/productos/:id` no aparezca un 404.

**Plan gratuito de Render:** el backend se "duerme" después de 15 minutos sin uso. La primera visita después de eso puede tardar alrededor de un minuto en cargar los productos.
