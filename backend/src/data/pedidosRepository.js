const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const HttpError = require('../errors/HttpError');

/**
 * Crea un pedido dentro de una transacción de MongoDB:
 * - Consulta cada producto directamente en MongoDB (precios y stock reales).
 * - Valida existencia, cambio opcional de precio esperado y stock disponible.
 * - Descuenta el stock de forma atómica con condición `stock >= cantidad`.
 *   Los productos sin stock definido no tienen límite, así que no se descuentan.
 * - Si cualquier paso falla, la transacción revierte todos los cambios.
 */
async function crearPedidoConTransaccion(usuarioId, itemsSolicitados) {
  const session = await mongoose.startSession();
  let pedidoCreado = null;

  try {
    await session.withTransaction(async () => {
      const itemsOrdenados = [...itemsSolicitados].sort((a, b) =>
        a.productoId.localeCompare(b.productoId)
      );

      const itemsPedido = [];
      let total = 0;

      for (const item of itemsOrdenados) {
        const producto = await Product.findById(item.productoId).session(session);
        if (!producto) {
          throw HttpError.notFound(`No existe un producto con id ${item.productoId}`);
        }

        if (typeof producto.precio !== 'number' || !Number.isFinite(producto.precio) || producto.precio < 0) {
          throw HttpError.badRequest(`El producto "${producto.nombre}" no tiene un precio válido`);
        }

        if (item.precioEsperado !== undefined && producto.precio !== item.precioEsperado) {
          throw HttpError.conflict(
            `El precio de "${producto.nombre}" cambió (actual: $${producto.precio})`
          );
        }

        if (producto.stock != null) {
          const actualizado = await Product.findOneAndUpdate(
            { _id: producto._id, stock: { $gte: item.cantidad } },
            { $inc: { stock: -item.cantidad } },
            { returnDocument: 'after', session }
          );

          if (!actualizado) {
            throw HttpError.conflict(
              `Stock insuficiente para "${producto.nombre}" (disponible: ${producto.stock}, solicitado: ${item.cantidad})`
            );
          }
        }

        const precioUnitario = producto.precio;
        const subtotal = precioUnitario * item.cantidad;

        itemsPedido.push({
          producto: producto._id,
          nombre: producto.nombre,
          precioUnitario,
          cantidad: item.cantidad,
          subtotal,
        });
        total += subtotal;
      }

      const [pedido] = await Order.create(
        [
          {
            usuario: usuarioId,
            items: itemsPedido,
            total,
            estado: 'confirmado',
          },
        ],
        { session }
      );

      pedidoCreado = pedido.toObject();
    });
  } finally {
    await session.endSession();
  }

  return pedidoCreado;
}

function contarPorUsuario(usuarioId) {
  return Order.countDocuments({ usuario: usuarioId });
}

function obtenerPaginaPorUsuario(usuarioId, offset, limit) {
  return Order.find({ usuario: usuarioId })
    .sort({ createdAt: -1, _id: -1 })
    .skip(offset)
    .limit(limit)
    .lean();
}

function obtenerPorIdYUsuario(id, usuarioId) {
  return Order.findOne({ _id: id, usuario: usuarioId }).lean();
}

module.exports = {
  crearPedidoConTransaccion,
  contarPorUsuario,
  obtenerPaginaPorUsuario,
  obtenerPorIdYUsuario,
};
