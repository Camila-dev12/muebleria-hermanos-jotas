# Arquitectura del Sistema
**Mueblería Hermanos Jota**

Este documento describe la arquitectura técnica del proyecto y su evolución. Está diseñado para ser incrementado a medida que avanzan los Sprints.

## Evolución Arquitectónica
- **Sprints 1-2:** Arquitectura monolítica frontend estática (HTML/CSS/JS).
- **Sprints 3-4:** Arquitectura Cliente-Servidor (Monorepo simple) con datos en memoria.
- **Sprints 5-6:** Cliente-Servidor con persistencia en MongoDB y CRUD completo.
- **Sprints 7-8 (Actual):** E-commerce completo con autenticación JWT, roles, carrito en Context API y pedidos.

```text
React (client)  ⇄  Express API (backend)  ⇄  MongoDB Atlas
```

## Estructura Actual de Directorios
```text
/
├── backend/                 # API REST (Node.js + Express + Mongoose)
│   ├── public/assets/       # Imágenes de productos (servidas en /assets)
│   ├── tests/               # Tests de la API (node --test)
│   └── src/
│       ├── config/          # Variables de entorno (env.js) y conexión a MongoDB (db.js)
│       ├── controllers/     # Lógica de cada endpoint
│       ├── data/            # Repositorios (acceso a datos) y productos iniciales del seed
│       ├── errors/          # HttpError
│       ├── middlewares/     # Autenticación y roles, logger, 404 y manejador de errores centralizado
│       ├── models/          # Schemas de Mongoose
│       ├── routes/          # Routers de Express
│       ├── scripts/         # Script de seed
│       └── utils/           # Paginación
├── client/                  # Frontend SPA (React + React Router)
│   └── src/
│       ├── components/      # Piezas reutilizables (Navbar, ProductCard, ProtectedRoute, ...)
│       ├── constants/       # Datos compartidos (especificaciones de producto)
│       ├── context/         # Estado global: AuthContext y CartContext
│       ├── hooks/           # useProducts, useProduct, useOrders, useCartSync
│       ├── pages/           # Una página por ruta
│       ├── services/        # Única capa que habla con la API
│       └── utils/           # Funciones auxiliares (carrito, precios, redirección)
└── docs/                    # Documentación y consignas de Sprints
```

## 1. Backend (Capa de Datos/API)
- **Tecnología:** Node.js con Express.js y Mongoose.
- **Persistencia:** MongoDB Atlas. La conexión se abre al iniciar el servidor (`config/db.js`); si falla, el servidor no arranca.
- **Patrones:**
  - `express.Router` para organizar los endpoints.
  - **Repositorios** (`data/*Repository.js`): únicos módulos que consultan los modelos de Mongoose. Los controllers no conocen la base de datos.
  - **Autenticación** (`authController.js`): las contraseñas se hashean con bcrypt (`bcryptjs`) y nunca se devuelven. Registro y login entregan un JWT firmado con `JWT_SECRET`, que dura 7 días por defecto.
  - **Autorización** (`middlewares/authMiddleware.js`): `requireAuth` verifica el JWT y busca al usuario en la base; `requireRole` compara su rol actual. Por eso un cambio de rol se aplica sin volver a iniciar sesión. El registro siempre crea usuarios `cliente`.
  - **Pedidos** (`data/pedidosRepository.js`): el usuario sale del token, y los precios y el stock salen de la base. El pedido y el descuento de stock (con la condición `stock >= cantidad`) van en una misma transacción, para no vender de más ni guardar cambios a medias. Los productos sin stock definido no tienen límite.
  - **Errores centralizados** (`middlewares/errorHandler.js`): los `HttpError` propios, los errores de validación de Mongoose y los JSON mal formados se responden como errores 4xx con el formato del contrato. Cualquier otro error responde 500 sin exponer detalles.
  - Express 5 propaga automáticamente los errores de los controllers `async` al manejador de errores.
- **Contrato:** ver `docs/api_contracts.md`.

## 2. Frontend (Capa de Presentación)
- **Tecnología:** React (SPA) con React Router DOM.
- **Patrones:**
  - Componentes funcionales y Hooks.
  - **Ruteo:** una página por ruta en `pages/`. Rutas dinámicas con `useParams` (`/productos/:id`) y navegación después de crear, editar o eliminar con `useNavigate`. La búsqueda vive en la URL (`/productos?q=`).
  - **Servicio de API** (`services/productsService.js`): centraliza todas las peticiones y la URL del backend (`REACT_APP_API_URL` en producción, proxy de desarrollo en local).
  - **Hooks de datos** (`useProducts`, `useProduct`): manejan los estados `loading`, `success` y `error` de cada petición.
  - **Cliente HTTP** (`services/httpClient.js`): base de todos los servicios. Agrega el header `Authorization: Bearer <token>` (salvo en login y registro) y avisa a `AuthContext` si la API rechaza el token.
  - **Sesión** (`AuthContext`): el JWT se guarda en `localStorage` y, al recargar, se pide el perfil para recuperar al usuario. La sesión solo se cierra con "Cerrar sesión" o si la API responde `401` al token actual. Ante una falla de red o del servidor se conserva y se puede reintentar.
  - **Rutas protegidas** (`ProtectedRoute`): sin sesión llevan a `/login` y, después de ingresar o registrarse, se vuelve a la página original. Con `requiredRole` también verifican el rol. Es solo una ayuda visual: los permisos los controla siempre el backend.
  - **Carrito** (`CartContext`): guarda la lista de `{ product, quantity }`, también en `localStorage`. El carrito es del navegador, así que se mantiene al iniciar o cerrar sesión. `CartControl` muestra "Agregar" o el control "− cantidad +", y no permite superar el stock del producto.
  - **Compra** (`CartPage`): al abrir el carrito, `useCartSync` actualiza precios y stock y avisa si algo cambió.
    - El pedido envía `precioEsperado`, para que la API lo rechace si el precio cambió. Si el pedido falla, el carrito se conserva; si sale bien, se vacía.
    - El estado de la compra vive en el contexto, así que no se puede enviar dos veces aunque se salga de la página y se vuelva. Esta protección no cubre una recarga completa durante el envío.
    - Ante un corte de red o un error `5xx`, el pedido pudo haberse registrado. Por eso se le pide al usuario que revise "Mis pedidos" antes de reintentar.
  - **Administración separada de la tienda:** `AdminPage` (`/admin`) lista los productos en una tabla con las acciones de editar y eliminar. Un formulario único (`ProductFormPage`) sirve para alta y edición, valida en el cliente antes de llamar a la API y, al guardar, vuelve a `/admin` con un mensaje (vía `state` de `useNavigate`).
