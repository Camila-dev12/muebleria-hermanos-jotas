// Valores de prueba, definidos antes de cargar la app: tienen prioridad sobre backend/.env,
// así los tests corren sin ese archivo y nunca usan la base ni la clave reales.
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/test';
process.env.JWT_SECRET = 'clave-solo-para-tests';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = require('../src/app');
const { JWT_SECRET } = require('../src/config/env');
const Product = require('../src/models/Product');
const User = require('../src/models/User');
const Order = require('../src/models/Order');

/**
 * Harness de pruebas para simular transacciones MongoDB (con snapshot + rollback)
 * y operaciones atómicas ($gte + $inc) sobre los modelos Mongoose cuando no hay
 * un cluster MongoDB en ejecución en el contenedor.
 * El código de producción usa exclusivamente Mongoose real.
 */
function createMongoTransactionHarness() {
  let state = {
    products: new Map(),
    users: new Map(),
    orders: new Map(),
  };

  let txLock = Promise.resolve();

  function cloneState(source) {
    return {
      products: new Map([...source.products.entries()].map(([k, v]) => [k, structuredClone(v)])),
      users: new Map([...source.users.entries()].map(([k, v]) => [k, structuredClone(v)])),
      orders: new Map([...source.orders.entries()].map(([k, v]) => [k, structuredClone(v)])),
    };
  }

  function activeDb(session) {
    return session && session.__txState ? session.__txState : state;
  }

  function wrapDoc(doc) {
    if (!doc) return null;
    return {
      ...structuredClone(doc),
      toObject() {
        return structuredClone(doc);
      },
    };
  }

  function makeFindByIdQuery(collectionName, id, boundSession = null) {
    let sessionRef = boundSession;
    const query = {
      session(s) {
        sessionRef = s;
        return query;
      },
      lean() {
        return query;
      },
      then(resolve, reject) {
        try {
          const db = activeDb(sessionRef);
          const found = db[collectionName].get(String(id)) || null;
          resolve(found ? wrapDoc(found) : null);
        } catch (err) {
          reject(err);
        }
      },
    };
    return query;
  }

  // Patch Mongoose static methods for the test suite
  mongoose.startSession = async () => {
    const session = {
      __txState: null,
      async withTransaction(fn) {
        // Serialize transactions to model snapshot isolation + conflict safety
        const prev = txLock;
        let release;
        txLock = new Promise((r) => {
          release = r;
        });
        await prev;
        session.__txState = cloneState(state);
        try {
          await fn();
          state = session.__txState;
        } catch (err) {
          session.__txState = null;
          throw err;
        } finally {
          session.__txState = null;
          release();
        }
      },
      async endSession() {
        session.__txState = null;
      },
    };
    return session;
  };

  Product.findById = (id) => makeFindByIdQuery('products', id);

  Product.findOneAndUpdate = async (filter, update, options = {}) => {
    const db = activeDb(options.session);
    const key = String(filter._id);
    const existing = db.products.get(key);
    if (!existing) return null;

    if (filter.stock && typeof filter.stock.$gte === 'number') {
      if (typeof existing.stock !== 'number' || existing.stock < filter.stock.$gte) {
        return null;
      }
    }

    if (update.$inc && typeof update.$inc.stock === 'number') {
      existing.stock += update.$inc.stock;
    }

    db.products.set(key, existing);
    return wrapDoc(existing);
  };

  Product.countDocuments = async () => state.products.size;

  Product.find = () => ({
    sort() {
      return this;
    },
    skip(offset) {
      this._offset = offset;
      return this;
    },
    limit(limit) {
      this._limit = limit;
      return this;
    },
    lean() {
      return Promise.resolve(
        Array.from(state.products.values())
          .slice(this._offset || 0, (this._offset || 0) + (this._limit || 50))
          .map((d) => structuredClone(d))
      );
    },
  });

  Product.create = async (datos) => {
    const doc = new Product(datos);
    await doc.validate();
    const obj = doc.toObject();
    obj._id = String(obj._id);
    state.products.set(obj._id, obj);
    return wrapDoc(obj);
  };

  User.findOne = (filter) => {
    let includePassword = false;
    const query = {
      select(fields) {
        if (fields === '+password') includePassword = true;
        return query;
      },
      then(resolve, reject) {
        try {
          const email = (filter.email || '').toLowerCase().trim();
          const found = Array.from(state.users.values()).find((u) => u.email === email) || null;
          if (!found) return resolve(null);
          const copy = structuredClone(found);
          if (!includePassword) delete copy.password;
          resolve(wrapDoc(copy));
        } catch (err) {
          reject(err);
        }
      },
    };
    return query;
  };

  User.findById = async (id) => {
    const found = state.users.get(String(id)) || null;
    if (!found) return null;
    const copy = structuredClone(found);
    delete copy.password;
    return wrapDoc(copy);
  };

  User.create = async (datos) => {
    const doc = new User(datos);
    await doc.validate();
    const obj = doc.toObject();
    obj._id = String(obj._id);
    if (Array.from(state.users.values()).some((u) => u.email === obj.email)) {
      const err = new Error('Duplicate key');
      err.code = 11000;
      throw err;
    }
    state.users.set(obj._id, obj);
    const copy = structuredClone(obj);
    delete copy.password;
    return wrapDoc(copy);
  };

  Order.create = async (docs, options = {}) => {
    const db = activeDb(options.session);
    const list = Array.isArray(docs) ? docs : [docs];
    const created = [];
    for (const item of list) {
      const doc = new Order(item);
      await doc.validate();
      const obj = doc.toObject();
      obj._id = String(obj._id);
      obj.usuario = String(obj.usuario);
      obj.items = obj.items.map((it) => ({ ...it, producto: String(it.producto) }));
      obj.createdAt = new Date().toISOString();
      obj.updatedAt = obj.createdAt;
      db.orders.set(obj._id, obj);
      created.push(wrapDoc(obj));
    }
    return created;
  };

  Order.countDocuments = async (filter = {}) => {
    const uid = String(filter.usuario);
    return Array.from(state.orders.values()).filter((o) => String(o.usuario) === uid).length;
  };

  Order.find = (filter = {}) => {
    const uid = String(filter.usuario);
    let offset = 0;
    let limit = 10;
    const query = {
      sort() {
        return query;
      },
      skip(n) {
        offset = n;
        return query;
      },
      limit(n) {
        limit = n;
        return query;
      },
      lean() {
        const list = Array.from(state.orders.values())
          .filter((o) => String(o.usuario) === uid)
          .reverse()
          .slice(offset, offset + limit)
          .map((o) => structuredClone(o));
        return Promise.resolve(list);
      },
    };
    return query;
  };

  Order.findOne = (filter = {}) => ({
    lean() {
      const found = state.orders.get(String(filter._id));
      if (!found || String(found.usuario) !== String(filter.usuario)) {
        return Promise.resolve(null);
      }
      return Promise.resolve(structuredClone(found));
    },
  });

  return {
    reset() {
      state = { products: new Map(), users: new Map(), orders: new Map() };
    },
    seedProducts(items) {
      for (const item of items) {
        const id = new mongoose.Types.ObjectId().toString();
        state.products.set(id, { _id: id, ...structuredClone(item) });
      }
      return Array.from(state.products.values());
    },
    getRawUserByEmail(email) {
      return Array.from(state.users.values()).find((u) => u.email === email.toLowerCase());
    },
    async createAdmin(email, password) {
      const hash = await bcrypt.hash(password, 10);
      const id = new mongoose.Types.ObjectId().toString();
      state.users.set(id, {
        _id: id,
        nombre: 'Admin',
        email: email.toLowerCase(),
        password: hash,
        rol: 'admin',
      });
      return state.users.get(id);
    },
    getProduct(id) {
      return state.products.get(String(id));
    },
    ordersCount() {
      return state.orders.size;
    },
  };
}

describe('Sprint 7 y 8 — Auth, JWT y Pedidos (/api/pedidos)', () => {
  let server;
  let baseUrl;
  let harness;

  before(async () => {
    harness = createMongoTransactionHarness();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    harness.reset();
  });

  async function request(path, { method = 'GET', body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    return { status: res.status, json };
  }

  it('A & B & C & D: Registro con bcrypt, prevención de duplicados, login con JWT y middleware de autorización', async () => {
    // 1. Registro exitoso
    const reg = await request('/api/auth/registro', {
      method: 'POST',
      body: { nombre: 'Ana Pérez', email: 'ana@ejemplo.com', password: 'secreto123' },
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.json.data.token);
    assert.equal(reg.json.data.user.email, 'ana@ejemplo.com');
    assert.equal(reg.json.data.user.rol, 'cliente');
    assert.equal(reg.json.data.user.password, undefined);

    // Verificar hash bcrypt almacenado (nunca texto plano)
    const rawUser = harness.getRawUserByEmail('ana@ejemplo.com');
    assert.ok(rawUser.password);
    assert.notEqual(rawUser.password, 'secreto123');
    assert.equal(await bcrypt.compare('secreto123', rawUser.password), true);

    // Verificar payload JWT firmado con JWT_SECRET
    const decoded = jwt.verify(reg.json.data.token, JWT_SECRET);
    assert.equal(decoded.sub, String(rawUser._id));
    assert.equal(decoded.rol, 'cliente');

    // 2. Registro duplicado -> 409
    const dup = await request('/api/auth/registro', {
      method: 'POST',
      body: { nombre: 'Ana Otra', email: 'ANA@ejemplo.com', password: 'secreto123' },
    });
    assert.equal(dup.status, 409);

    // 3. Login inválido -> 401
    const badLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'ana@ejemplo.com', password: 'incorrecta' },
    });
    assert.equal(badLogin.status, 401);

    // 4. Login válido -> 200
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'ana@ejemplo.com', password: 'secreto123' },
    });
    assert.equal(login.status, 200);
    assert.ok(login.json.data.token);

    // 5. Acceso a perfil: con token, sin token y con token inválido
    const perfilOk = await request('/api/auth/perfil', { token: login.json.data.token });
    assert.equal(perfilOk.status, 200);
    assert.equal(perfilOk.json.data.email, 'ana@ejemplo.com');

    const perfilSinToken = await request('/api/auth/perfil');
    assert.equal(perfilSinToken.status, 401);

    const perfilInvalido = await request('/api/auth/perfil', { token: 'token.falso.123' });
    assert.equal(perfilInvalido.status, 401);
  });

  it('Protege todas las rutas de /api/pedidos contra falta de token o token inválido', async () => {
    const validId = new mongoose.Types.ObjectId().toString();

    for (const req of [
      { path: '/api/pedidos', method: 'POST', body: { items: [{ productoId: validId, cantidad: 1 }] } },
      { path: '/api/pedidos', method: 'GET' },
      { path: `/api/pedidos/${validId}`, method: 'GET' },
    ]) {
      const noToken = await request(req.path, { method: req.method, body: req.body });
      assert.equal(noToken.status, 401);

      const badToken = await request(req.path, {
        method: req.method,
        body: req.body,
        token: 'jwt.invalido.firmado',
      });
      assert.equal(badToken.status, 401);
    }
  });

  it('E: Crea pedidos asociados al JWT, calcula precios desde MongoDB, descuenta stock atómicamente y aísla por usuario', async () => {
    const [sofa, mesa] = harness.seedProducts([
      { nombre: 'Sofá Patagonia', precio: 48500, stock: 5 },
      { nombre: 'Mesa Araucaria', precio: 15600, stock: 4 },
    ]);

    const userA = await request('/api/auth/registro', {
      method: 'POST',
      body: { nombre: 'Usuario A', email: 'a@ejemplo.com', password: 'password123' },
    });
    const userB = await request('/api/auth/registro', {
      method: 'POST',
      body: { nombre: 'Usuario B', email: 'b@ejemplo.com', password: 'password123' },
    });

    const tokenA = userA.json.data.token;
    const tokenB = userB.json.data.token;
    const idA = userA.json.data.user._id;
    const idB = userB.json.data.user._id;

    // Intento de suplantación de usuario y manipulación de precio/total desde el cliente
    const createRes = await request('/api/pedidos', {
      method: 'POST',
      token: tokenA,
      body: {
        usuario: idB,
        precio: 1,
        total: 1,
        items: [
          { productoId: sofa._id, cantidad: 1, precioUnitario: 1, precio: 1 },
          { productoId: sofa._id, cantidad: 1 }, // repetido -> consolida a 2 unidades
          { productoId: mesa._id, cantidad: 1, precioEsperado: 15600 },
        ],
      },
    });

    assert.equal(createRes.status, 201);
    const pedido = createRes.json.data;
    assert.equal(String(pedido.usuario), String(idA)); // Ignoró idB del cliente
    assert.equal(pedido.total, 48500 * 2 + 15600); // Calculado por el servidor
    assert.equal(pedido.estado, 'confirmado');
    assert.equal(harness.getProduct(sofa._id).stock, 3);
    assert.equal(harness.getProduct(mesa._id).stock, 3);

    // Usuario A lista sus pedidos -> ve 1
    const listA = await request('/api/pedidos', { token: tokenA });
    assert.equal(listA.status, 200);
    assert.equal(listA.json.data.length, 1);
    assert.equal(listA.json.data[0]._id, pedido._id);

    // Usuario B lista sus pedidos -> ve 0
    const listB = await request('/api/pedidos', { token: tokenB });
    assert.equal(listB.status, 200);
    assert.equal(listB.json.data.length, 0);

    // Usuario A consulta detalle propio -> 200
    const detailA = await request(`/api/pedidos/${pedido._id}`, { token: tokenA });
    assert.equal(detailA.status, 200);
    assert.equal(detailA.json.data._id, pedido._id);

    // Usuario B intenta consultar detalle de Usuario A -> 404
    const detailB = await request(`/api/pedidos/${pedido._id}`, { token: tokenB });
    assert.equal(detailB.status, 404);

    // ID inválido en GET /api/pedidos/:id -> 400
    const detailInvalid = await request('/api/pedidos/no-valido', { token: tokenA });
    assert.equal(detailInvalid.status, 400);
  });

  it('E: Revierte completamente la transacción si falla el stock del segundo ítem, producto inexistente o cambio de precio', async () => {
    const [prod1, prod2] = harness.seedProducts([
      { nombre: 'Butaca Mendoza', precio: 18900, stock: 5 },
      { nombre: 'Aparador Uspallata', precio: 32900, stock: 1 },
    ]);

    const reg = await request('/api/auth/registro', {
      method: 'POST',
      body: { nombre: 'Cliente', email: 'cliente@ejemplo.com', password: 'password123' },
    });
    const token = reg.json.data.token;

    // 1. Primer ítem válido (stock 5) y segundo ítem sin stock suficiente (pide 2, hay 1)
    const failStock = await request('/api/pedidos', {
      method: 'POST',
      token,
      body: {
        items: [
          { productoId: prod1._id, cantidad: 3 },
          { productoId: prod2._id, cantidad: 2 },
        ],
      },
    });
    assert.equal(failStock.status, 409);
    // Rollback garantizado: prod1 sigue con stock 5 y prod2 con stock 1, 0 pedidos creados
    assert.equal(harness.getProduct(prod1._id).stock, 5);
    assert.equal(harness.getProduct(prod2._id).stock, 1);
    assert.equal(harness.ordersCount(), 0);

    // 2. Producto inexistente en segundo ítem -> 404 + rollback
    const missingId = new mongoose.Types.ObjectId().toString();
    const failMissing = await request('/api/pedidos', {
      method: 'POST',
      token,
      body: {
        items: [
          { productoId: prod1._id, cantidad: 2 },
          { productoId: missingId, cantidad: 1 },
        ],
      },
    });
    assert.equal(failMissing.status, 404);
    assert.equal(harness.getProduct(prod1._id).stock, 5);
    assert.equal(harness.ordersCount(), 0);

    // 3. Cambio de precio detectado (precioEsperado distinto al actual) -> 409 + rollback
    const failPrice = await request('/api/pedidos', {
      method: 'POST',
      token,
      body: {
        items: [{ productoId: prod1._id, cantidad: 1, precioEsperado: 15000 }],
      },
    });
    assert.equal(failPrice.status, 409);
    assert.equal(harness.getProduct(prod1._id).stock, 5);
    assert.equal(harness.ordersCount(), 0);

    // 4. Cantidades o payload inválidos -> 400
    const badQty = await request('/api/pedidos', {
      method: 'POST',
      token,
      body: { items: [{ productoId: prod1._id, cantidad: 0 }] },
    });
    assert.equal(badQty.status, 400);
  });

  it('E: Un producto sin stock definido se puede pedir y su stock no cambia', async () => {
    const [aPedido, sinUnidades] = harness.seedProducts([
      { nombre: 'Banco a pedido', precio: 9900, stock: null },
      { nombre: 'Banco agotado', precio: 9900, stock: 0 },
    ]);
    const reg = await request('/api/auth/registro', {
      method: 'POST',
      body: { nombre: 'Cliente', email: 'cliente@ejemplo.com', password: 'password123' },
    });
    const token = reg.json.data.token;

    const ok = await request('/api/pedidos', {
      method: 'POST',
      token,
      body: { items: [{ productoId: aPedido._id, cantidad: 3 }] },
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.json.data.total, 29700);
    assert.equal(harness.getProduct(aPedido._id).stock, null);

    // Stock 0 no es lo mismo que "sin definir": se rechaza.
    const agotado = await request('/api/pedidos', {
      method: 'POST',
      token,
      body: { items: [{ productoId: sinUnidades._id, cantidad: 1 }] },
    });
    assert.equal(agotado.status, 409);
  });

  it('E: Evita sobreventa ante compras concurrentes sobre el último stock disponible', async () => {
    const [mesa] = harness.seedProducts([
      { nombre: 'Mesa Pampa', precio: 55000, stock: 2 },
    ]);

    const u1 = await request('/api/auth/registro', {
      method: 'POST',
      body: { nombre: 'U1', email: 'u1@ejemplo.com', password: 'password123' },
    });
    const u2 = await request('/api/auth/registro', {
      method: 'POST',
      body: { nombre: 'U2', email: 'u2@ejemplo.com', password: 'password123' },
    });

    const [res1, res2] = await Promise.all([
      request('/api/pedidos', {
        method: 'POST',
        token: u1.json.data.token,
        body: { items: [{ productoId: mesa._id, cantidad: 2 }] },
      }),
      request('/api/pedidos', {
        method: 'POST',
        token: u2.json.data.token,
        body: { items: [{ productoId: mesa._id, cantidad: 2 }] },
      }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    assert.deepEqual(statuses, [201, 409]);
    assert.equal(harness.getProduct(mesa._id).stock, 0);
    assert.equal(harness.ordersCount(), 1);
  });

  it('Regresión: /api/productos mantiene lectura pública y CRUD protegido por rol admin', async () => {
    harness.seedProducts([{ nombre: 'Silla Belgrano', precio: 14200, stock: 10 }]);
    await harness.createAdmin('admin@ejemplo.com', 'admin123');

    const clienteReg = await request('/api/auth/registro', {
      method: 'POST',
      body: { nombre: 'Cliente', email: 'c@ejemplo.com', password: 'password123' },
    });
    const adminLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@ejemplo.com', password: 'admin123' },
    });

    const listRes = await request('/api/productos');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.json.data.length, 1);

    const forbiddenCreate = await request('/api/productos', {
      method: 'POST',
      token: clienteReg.json.data.token,
      body: { nombre: 'Nuevo', precio: 1000 },
    });
    assert.equal(forbiddenCreate.status, 403);

    const adminCreate = await request('/api/productos', {
      method: 'POST',
      token: adminLogin.json.data.token,
      body: { nombre: 'Nuevo', precio: 1000, stock: 3 },
    });
    assert.equal(adminCreate.status, 201);
  });
});
