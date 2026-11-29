# Contratos de API (API Contracts)

Este documento define la interfaz de comunicación entre el frontend (React) y el backend (Express) para la Mueblería Hermanos Jota.

> **Vigente desde el Sprint 5-6** (persistencia en MongoDB) y ampliado en el **Sprint 7-8** con autenticación JWT y roles. Ver la sección [Migración desde el Sprint 3-4](#migración-desde-el-sprint-3-4) para los cambios respecto de la versión anterior.

---

## Convenciones generales

- **Respuestas exitosas:** el contenido viaja siempre dentro de la propiedad `data`.
- **Cuerpo de las peticiones:** `POST` y `PUT` envían un objeto JSON con el header `Content-Type: application/json`. Si el cuerpo falta, no es un objeto (por ejemplo, un array) o es un JSON mal formado, la API responde `400`.
- **Autenticación:** las rutas protegidas requieren el header `Authorization: Bearer <token>`. Si falta el token o es inválido/expirado, la API responde `401`. Si el usuario no tiene el rol requerido (ej. `admin`), responde `403`.
- **Respuestas de error:** todas usan el mismo formato:
  ```json
  {
    "error": {
      "status": 404,
      "message": "No existe un producto con id 665f1c2e8b3a4d0012345678"
    }
  }
  ```
- **Errores inesperados:** responden `500` con el mensaje genérico `"Error interno del servidor"`.

### Modelo `Producto`

| Campo              | Tipo       | Requerido | Notas                                    |
|--------------------|------------|-----------|------------------------------------------|
| `_id`              | `String`   | —         | ObjectId generado por MongoDB. Si se envía en `POST` o `PUT`, se ignora. |
| `nombre`           | `String`   | Sí        |                                          |
| `precio`           | `Number`   | Sí        | Mayor o igual a `0`.                     |
| `categoria`        | `String`   | No        |                                          |
| `img`              | `String`   | No        | Ruta servida por el backend (`assets/img/...`) o URL completa. |
| `destacado`        | `Boolean`  | No        | Por defecto `false`.                     |
| `stock`            | `Number`   | No        | Entero mayor o igual a `0`. Se puede enviar `null` para vaciarlo. Sin stock definido (ausente o `null`), el producto se puede pedir sin límite; con `0`, está agotado. |
| `descripcionCorta` | `String`   | No        | Se muestra en la tarjeta del catálogo.   |
| `descripcion`      | `String`   | No        |                                          |
| `colores`          | `String[]` | No        |                                          |

**Especificaciones técnicas** (todas `String`, opcionales; se muestran en el detalle del producto):
`medidas`, `materiales`, `estructura`, `tapizado`, `relleno`, `acabado`, `capacidad`, `peso`, `garantia`, `sostenibilidad`.

`precio` y `stock` deben enviarse como **números JSON** (`9900`, no `"9900"`). Cualquier otro tipo (texto, booleano) se rechaza con `400` y el mensaje `"El campo '<campo>' tiene un valor inválido"`.

En los campos de texto se eliminan los espacios al principio y al final. Los campos que no figuran en el modelo se ignoran al crear o actualizar.

```json
{
  "_id": "665f1c2e8b3a4d0012345678",
  "nombre": "Sofá Patagonia",
  "categoria": "Salas",
  "precio": 48500,
  "img": "assets/img/sofa-patagonia.png",
  "destacado": true,
  "stock": 5,
  "descripcionCorta": "...",
  "descripcion": "...",
  "medidas": "220 x 90 x 80 cm",
  "estructura": "...",
  "tapizado": "...",
  "relleno": "...",
  "sostenibilidad": "...",
  "colores": ["Verde Musgo", "Gris Oxford", "Beige Arena"]
}
```

### Errores comunes a las rutas con `:id`
- **400 Bad Request:** el `id` no tiene formato de ObjectId válido.
  ```json
  { "error": { "status": 400, "message": "El parámetro 'id' no es un id válido" } }
  ```
- **404 Not Found:** el `id` es válido pero no existe ningún producto con ese id.
  ```json
  { "error": { "status": 404, "message": "No existe un producto con id 665f1c2e8b3a4d0012345678" } }
  ```

---

## 1. Obtener todos los productos
Devuelve una página del listado de productos.

- **Método HTTP:** `GET`
- **Ruta:** `/api/productos`
- **Query params (opcionales):**
  - `page` (entero positivo, por defecto `1`): número de página.
  - `limit` (entero positivo, por defecto `10`, máximo `50`): cantidad de productos por página.
- **Respuesta de Éxito (200 OK):**
  ```json
  {
    "data": [
      { "_id": "665f1c2e8b3a4d0012345678", "nombre": "Sofá Patagonia", "...": "..." }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "totalItems": 11,
      "totalPages": 2,
      "hasNextPage": true,
      "hasPrevPage": false
    }
  }
  ```
- **Respuesta de Error (400 Bad Request):**
  Ocurre cuando `page` o `limit` no son enteros positivos, o cuando `limit` supera `50`.
  ```json
  { "error": { "status": 400, "message": "El parámetro 'limit' no puede superar 50" } }
  ```

---

## 2. Obtener un producto específico
Busca y devuelve la información de un producto único mediante su `_id`.

- **Método HTTP:** `GET`
- **Ruta:** `/api/productos/:id`
- **Parámetros de Ruta:**
  - `id` (ObjectId): el `_id` del producto.
- **Respuesta de Éxito (200 OK):**
  ```json
  { "data": { "_id": "665f1c2e8b3a4d0012345678", "nombre": "Sofá Patagonia", "...": "..." } }
  ```
- **Errores:** `400` y `404` (ver [errores comunes](#errores-comunes-a-las-rutas-con-id)).

---

## 3. Crear un producto
Crea un producto nuevo en la base de datos. **Requiere autenticación con rol `admin`.**

- **Método HTTP:** `POST`
- **Ruta:** `/api/productos`
- **Headers:** `Authorization: Bearer <token>`
- **Cuerpo:** un objeto `Producto` sin `_id`. Solo `nombre` y `precio` son obligatorios.
  ```json
  {
    "nombre": "Mesa Ratona Lago",
    "precio": 21000,
    "categoria": "Salas",
    "stock": 3
  }
  ```
- **Respuesta de Éxito (201 Created):** el producto creado, con su `_id`.
  ```json
  { "data": { "_id": "665f1c2e8b3a4d0012345679", "nombre": "Mesa Ratona Lago", "...": "..." } }
  ```
- **Respuesta de Error (400 Bad Request):**
  Ocurre cuando falta un campo obligatorio o algún campo tiene un tipo o valor inválido.
  ```json
  { "error": { "status": 400, "message": "El campo 'precio' es obligatorio" } }
  ```

---

## 4. Actualizar un producto
Modifica un producto existente. **Requiere autenticación con rol `admin`.**

- **Método HTTP:** `PUT`
- **Ruta:** `/api/productos/:id`
- **Headers:** `Authorization: Bearer <token>`
- **Cuerpo:** los campos a modificar. Los campos que no se envían conservan su valor actual. Se aplican las mismas validaciones que al crear.
  ```json
  { "precio": 19500, "stock": 0 }
  ```
- **Respuesta de Éxito (200 OK):** el producto ya actualizado.
  ```json
  { "data": { "_id": "665f1c2e8b3a4d0012345678", "precio": 19500, "stock": 0, "...": "..." } }
  ```
- **Errores:**
  - `400`: `id` inválido, o algún campo tiene un tipo o valor inválido.
  - `404`: no existe un producto con ese `id`.

---

## 5. Eliminar un producto
Borra un producto de la base de datos. **Requiere autenticación con rol `admin`.**

- **Método HTTP:** `DELETE`
- **Ruta:** `/api/productos/:id`
- **Headers:** `Authorization: Bearer <token>`
- **Respuesta de Éxito (200 OK):** el producto eliminado.
  ```json
  { "data": { "_id": "665f1c2e8b3a4d0012345678", "nombre": "Sofá Patagonia", "...": "..." } }
  ```
- **Errores:** `400` y `404` (ver [errores comunes](#errores-comunes-a-las-rutas-con-id)).

---

## 6. Autenticación (`/api/auth`)

### Modelo `Usuario`

| Campo      | Tipo     | Requerido | Notas                                                                 |
|------------|----------|-----------|-----------------------------------------------------------------------|
| `_id`      | `String` | —         | ObjectId generado por MongoDB.                                        |
| `nombre`   | `String` | Sí        | Mínimo 2 caracteres.                                                  |
| `email`    | `String` | Sí        | Único, normalizado en minúsculas.                                     |
| `rol`      | `String` | —         | `'cliente'` (por defecto) o `'admin'`. No se expone la contraseña.    |

### 6.1 Registro de usuario
- **Método HTTP:** `POST`
- **Ruta:** `/api/auth/registro`
- **Cuerpo:** `{ "nombre": "Ana Pérez", "email": "ana@ejemplo.com", "password": "secreto123" }` (mínimo 6 caracteres para `password`).
- **Respuesta de Éxito (201 Created):**
  ```json
  {
    "data": {
      "token": "<jwt>",
      "user": { "_id": "...", "nombre": "Ana Pérez", "email": "ana@ejemplo.com", "rol": "cliente" }
    }
  }
  ```
- **Errores:** `400` (campos faltantes/inválidos), `409` (`El email ya está registrado`).

### 6.2 Login de usuario
- **Método HTTP:** `POST`
- **Ruta:** `/api/auth/login`
- **Cuerpo:** `{ "email": "ana@ejemplo.com", "password": "secreto123" }`
- **Respuesta de Éxito (200 OK):**
  ```json
  {
    "data": {
      "token": "<jwt>",
      "user": { "_id": "...", "nombre": "Ana Pérez", "email": "ana@ejemplo.com", "rol": "cliente" }
    }
  }
  ```
- **Errores:** `400` (faltan credenciales), `401` (`Credenciales inválidas`).

### 6.3 Obtener perfil del usuario autenticado
- **Método HTTP:** `GET`
- **Ruta:** `/api/auth/perfil`
- **Headers:** `Authorization: Bearer <token>`
- **Respuesta de Éxito (200 OK):** `{ "data": { "_id": "...", "nombre": "Ana Pérez", "email": "ana@ejemplo.com", "rol": "cliente" } }`
- **Errores:** `401` (sin token o token inválido/expirado).

---

## 7. Pedidos (`/api/pedidos`)

Todas las rutas de pedidos requieren autenticación (`Authorization: Bearer <token>`). El servidor toma siempre la identidad del usuario desde el JWT y los precios/stock desde MongoDB.

### Modelo `Pedido`

| Campo              | Tipo       | Notas                                                                 |
|--------------------|------------|-----------------------------------------------------------------------|
| `_id`              | `String`   | ObjectId generado por MongoDB.                                        |
| `usuario`          | `String`   | ObjectId del usuario autenticado (tomado del JWT).                    |
| `items`            | `Array`    | Lista de `{ producto, nombre, precioUnitario, cantidad, subtotal }`.  |
| `total`            | `Number`   | Suma de `subtotal` calculada en el servidor.                          |
| `estado`           | `String`   | `'confirmado'`.                                                       |
| `createdAt`        | `String`   | Fecha de creación (ISO 8601).                                         |

### 7.1 Crear un pedido
Crea un pedido autenticado validando precios y stock en MongoDB mediante transacción y descuento atómico. Si un producto no tiene stock definido, no se valida ni se descuenta.
- **Método HTTP:** `POST`
- **Ruta:** `/api/pedidos`
- **Headers:** `Authorization: Bearer <token>`
- **Cuerpo:** `{ "items": [{ "productoId": "<ObjectId>", "cantidad": 2 }] }` (opcionalmente `precioEsperado` para validar cambios de precio). Cualquier `usuario`, `precio` o `total` enviado por el cliente se ignora.
- **Respuesta de Éxito (201 Created):** `{ "data": { "_id": "...", "usuario": "...", "items": [...], "total": 97000, "estado": "confirmado" } }`
- **Errores:** `400` (cuerpo o ítems inválidos), `401` (sin token o inválido), `404` (producto inexistente), `409` (stock insuficiente o cambio de precio).

### 7.2 Listar pedidos del usuario autenticado
- **Método HTTP:** `GET`
- **Ruta:** `/api/pedidos`
- **Headers:** `Authorization: Bearer <token>`
- **Query params (opcionales):** `page`, `limit` (misma paginación que `/api/productos`).
- **Respuesta de Éxito (200 OK):** `{ "data": [...], "pagination": { ... } }` filtrada exclusivamente por `req.user._id`.
- **Errores:** `400` (paginación inválida), `401` (sin token o inválido).

### 7.3 Obtener detalle de un pedido propio
- **Método HTTP:** `GET`
- **Ruta:** `/api/pedidos/:id`
- **Headers:** `Authorization: Bearer <token>`
- **Respuesta de Éxito (200 OK):** `{ "data": { "_id": "...", "usuario": "...", "items": [...], "total": 97000, "estado": "confirmado" } }`
- **Errores:** `400` (`id` inválido), `401` (sin token o inválido), `404` (no existe o pertenece a otro usuario).

---

## Migración desde el Sprint 3-4

| Aspecto            | Sprint 3-4                                  | Sprint 5-6                                         |
|--------------------|---------------------------------------------|----------------------------------------------------|
| Persistencia       | Array en memoria (`backend/src/data/productos.js`) | MongoDB con Mongoose                        |
| Identificador      | `id` numérico (entero positivo)             | `_id` (ObjectId de MongoDB, string)                |
| Validación de `:id`| `400` si no es entero positivo              | `400` si no es un ObjectId válido                  |
| Endpoints          | `GET` listado y detalle                     | CRUD completo (`GET`, `POST`, `PUT`, `DELETE`)     |

Sin cambios: el formato de respuesta (`data` / `error`), la paginación del listado y el nombre de los campos (incluido `img`).

**Impacto en el frontend:** reemplazar todos los usos de `product.id` por `product._id` (keys de listas, links y llamadas a la API).
