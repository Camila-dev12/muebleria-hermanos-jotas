const pedidosRepository = require('../data/pedidosRepository');
const HttpError = require('../errors/HttpError');
const { parsearPaginacion, construirMetadatos } = require('../utils/pagination');

const OBJECT_ID_VALIDO = /^[0-9a-fA-F]{24}$/;

function validarId(id) {
  if (!OBJECT_ID_VALIDO.test(id)) {
    throw HttpError.badRequest("El parámetro 'id' no es un id válido");
  }
}

/**
 * Valida el cuerpo de POST /api/pedidos y consolida cantidades si un producto
 * aparece repetido en el carrito. Ignora cualquier usuario, precio o total enviado.
 */
function validarItemsPedido(cuerpo) {
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
    throw HttpError.badRequest('El cuerpo de la petición debe ser un objeto JSON');
  }

  const { items } = cuerpo;
  if (!Array.isArray(items) || items.length === 0) {
    throw HttpError.badRequest("El campo 'items' debe ser un arreglo con al menos un producto");
  }

  const consolidados = new Map();

  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw HttpError.badRequest('Cada ítem del pedido debe ser un objeto válido');
    }

    const productoId = item.productoId ?? item.producto;
    if (typeof productoId !== 'string' || !OBJECT_ID_VALIDO.test(productoId)) {
      throw HttpError.badRequest("Cada ítem debe incluir un 'productoId' válido");
    }

    const { cantidad, precioEsperado } = item;
    if (typeof cantidad !== 'number' || !Number.isInteger(cantidad) || cantidad < 1) {
      throw HttpError.badRequest("El campo 'cantidad' debe ser un número entero mayor o igual a 1");
    }

    if (
      precioEsperado !== undefined &&
      (typeof precioEsperado !== 'number' || !Number.isFinite(precioEsperado) || precioEsperado < 0)
    ) {
      throw HttpError.badRequest("El campo 'precioEsperado' debe ser un número válido");
    }

    const existente = consolidados.get(productoId);
    if (existente) {
      if (
        precioEsperado !== undefined &&
        existente.precioEsperado !== undefined &&
        existente.precioEsperado !== precioEsperado
      ) {
        throw HttpError.badRequest('Los ítems repetidos tienen precios esperados inconsistentes');
      }
      existente.cantidad += cantidad;
      if (existente.precioEsperado === undefined && precioEsperado !== undefined) {
        existente.precioEsperado = precioEsperado;
      }
    } else {
      consolidados.set(productoId, {
        productoId,
        cantidad,
        precioEsperado,
      });
    }
  }

  return Array.from(consolidados.values());
}

/**
 * POST /api/pedidos
 */
async function crearPedido(req, res) {
  const items = validarItemsPedido(req.body);
  const pedido = await pedidosRepository.crearPedidoConTransaccion(req.user._id, items);

  res.status(201).json({ data: pedido });
}

/**
 * GET /api/pedidos?page=&limit=
 */
async function listarMisPedidos(req, res) {
  const paginacion = parsearPaginacion(req.query);

  const [pedidos, totalItems] = await Promise.all([
    pedidosRepository.obtenerPaginaPorUsuario(req.user._id, paginacion.offset, paginacion.limit),
    pedidosRepository.contarPorUsuario(req.user._id),
  ]);

  res.status(200).json({
    data: pedidos,
    pagination: construirMetadatos(paginacion, totalItems),
  });
}

/**
 * GET /api/pedidos/:id
 */
async function obtenerMiPedido(req, res) {
  const { id } = req.params;
  validarId(id);

  const pedido = await pedidosRepository.obtenerPorIdYUsuario(id, req.user._id);
  if (!pedido) {
    throw HttpError.notFound(`No existe un pedido con id ${id}`);
  }

  res.status(200).json({ data: pedido });
}

module.exports = {
  crearPedido,
  listarMisPedidos,
  obtenerMiPedido,
};
