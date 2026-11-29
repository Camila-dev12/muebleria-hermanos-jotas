const { Router } = require('express');
const productosRoutes = require('./productosRoutes');
const authRoutes = require('./authRoutes');
const pedidosRoutes = require('./pedidosRoutes');

/**
 * Router raíz de la API. Cada recurso se monta sobre su propio prefijo.
 */
const apiRouter = Router();

apiRouter.use('/productos', productosRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/pedidos', pedidosRoutes);

module.exports = apiRouter;
