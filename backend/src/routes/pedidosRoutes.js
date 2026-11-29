const { Router } = require('express');
const {
  crearPedido,
  listarMisPedidos,
  obtenerMiPedido,
} = require('../controllers/pedidosController');
const { requireAuth } = require('../middlewares/authMiddleware');

const router = Router();

router.use(requireAuth);

router.post('/', crearPedido);
router.get('/', listarMisPedidos);
router.get('/:id', obtenerMiPedido);

module.exports = router;
