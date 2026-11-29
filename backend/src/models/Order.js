const { Schema, model } = require('mongoose');

const ESTADOS_VALIDOS = ['confirmado'];

const orderItemSchema = new Schema(
  {
    producto: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, "El campo 'producto' es obligatorio"],
    },
    nombre: {
      type: String,
      required: [true, "El campo 'nombre' es obligatorio"],
      trim: true,
    },
    precioUnitario: {
      type: Number,
      required: [true, "El campo 'precioUnitario' es obligatorio"],
      min: [0, "El campo 'precioUnitario' no puede ser negativo"],
    },
    cantidad: {
      type: Number,
      required: [true, "El campo 'cantidad' es obligatorio"],
      min: [1, "El campo 'cantidad' debe ser al menos 1"],
      validate: {
        validator: (valor) => Number.isInteger(valor),
        message: "El campo 'cantidad' debe ser un número entero",
      },
    },
    subtotal: {
      type: Number,
      required: [true, "El campo 'subtotal' es obligatorio"],
      min: [0, "El campo 'subtotal' no puede ser negativo"],
    },
  },
  { _id: false }
);

const orderSchema = new Schema(
  {
    usuario: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, "El campo 'usuario' es obligatorio"],
      index: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (valor) => Array.isArray(valor) && valor.length > 0,
        message: 'El pedido debe contener al menos un producto',
      },
    },
    total: {
      type: Number,
      required: [true, "El campo 'total' es obligatorio"],
      min: [0, "El campo 'total' no puede ser negativo"],
    },
    estado: {
      type: String,
      enum: {
        values: ESTADOS_VALIDOS,
        message: 'Estado de pedido inválido',
      },
      default: 'confirmado',
    },
  },
  {
    versionKey: false,
    timestamps: true,
  }
);

module.exports = model('Order', orderSchema);
module.exports.ESTADOS_VALIDOS = ESTADOS_VALIDOS;
