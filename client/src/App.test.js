import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

const SOFA = {
  _id: '665f1c2e8b3a4d0012345678',
  nombre: 'Sofá Patagonia',
  categoria: 'Salas',
  precio: 48500,
  img: 'assets/img/sofa-patagonia.png',
  destacado: true,
  stock: 5,
  descripcionCorta: 'Sofá de tres plazas',
  descripcion: 'Sofá de tres cuerpos',
  materiales: 'Nogal macizo',
  colores: ['Verde Musgo', 'Gris Oxford'],
};

const MESA = {
  _id: '665f1c2e8b3a4d0012345679',
  nombre: 'Mesa Pampa',
  categoria: 'Comedor',
  precio: 120000,
  destacado: false,
  descripcionCorta: 'Mesa extensible',
};

function jsonResponse(status, body) {
  return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
}

/** Simula la API según el método y la ruta. Guarda las llamadas para verificarlas. */
function mockApi(handlers = {}) {
  global.fetch = jest.fn((url, options = {}) => {
    const method = options.method || 'GET';
    const key = `${method} ${url}`;
    if (handlers[key]) return handlers[key](options);
    if (key === 'GET /api/productos?limit=50') return jsonResponse(200, { data: [SOFA, MESA] });
    if (key === `GET /api/productos/${SOFA._id}`) return jsonResponse(200, { data: SOFA });
    return jsonResponse(404, { error: { status: 404, message: 'No encontrado' } });
  });
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}

function sentBody(method) {
  const call = global.fetch.mock.calls.find(([, options]) => options?.method === method);
  return JSON.parse(call[1].body);
}

const ADMIN_USER = {
  _id: '665f1c2e8b3a4d0012345601',
  nombre: 'Admin Jota',
  email: 'admin@hermanosjota.com',
  rol: 'admin',
};

const CLIENT_USER = {
  _id: '665f1c2e8b3a4d0012345602',
  nombre: 'Ana Pérez',
  email: 'ana@ejemplo.com',
  rol: 'cliente',
};

const ORDERS_PAGE_1 = 'GET /api/pedidos?page=1&limit=10';
const ORDERS_PAGE_2 = 'GET /api/pedidos?page=2&limit=10';

function loginAs(user = ADMIN_USER) {
  localStorage.setItem('mhj_auth_token', 'fake-jwt-token');
  return { 'GET /api/auth/perfil': () => jsonResponse(200, { data: user }) };
}

beforeEach(() => {
  localStorage.clear();
  window.scrollTo = jest.fn();
  mockApi();
});

test('el catálogo muestra los productos de la API con links al detalle por _id', async () => {
  renderAt('/productos');

  const link = await screen.findByRole('link', { name: 'Sofá Patagonia' });
  expect(link).toHaveAttribute('href', `/productos/${SOFA._id}`);
  expect(screen.getByRole('link', { name: 'Mesa Pampa' })).toBeInTheDocument();
});

test('la búsqueda del navbar filtra el catálogo usando ?q=', async () => {
  renderAt('/productos?q=mesa');

  expect(await screen.findByRole('link', { name: 'Mesa Pampa' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Sofá Patagonia' })).not.toBeInTheDocument();
});

test('si responde algo que no es la API (HTML en vez de JSON), se muestra un mensaje claro', async () => {
  // Pasa si REACT_APP_API_URL está mal configurada: el hosting devuelve su index.html.
  global.fetch = jest.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.reject(new SyntaxError('Unexpected token <')) }));
  renderAt('/productos');

  expect(await screen.findByText('No pudimos conectarnos con el servidor. Probá de nuevo en unos minutos.')).toBeInTheDocument();
});

test('el inicio muestra solo los productos destacados', async () => {
  renderAt('/');

  expect(await screen.findByRole('link', { name: 'Sofá Patagonia' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Mesa Pampa' })).not.toBeInTheDocument();
});

test('el detalle muestra el producto y sus especificaciones, sin acciones de administración', async () => {
  renderAt(`/productos/${SOFA._id}`);

  expect(await screen.findByRole('heading', { name: 'Sofá Patagonia' })).toBeInTheDocument();
  expect(screen.getByText('Nogal macizo')).toBeInTheDocument();
  expect(screen.getByText('Verde Musgo, Gris Oxford')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /eliminar/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /editar/i })).not.toBeInTheDocument();
});

test('un producto inexistente muestra un mensaje de error', async () => {
  renderAt('/productos/000000000000000000000000');

  expect(await screen.findByText('No pudimos encontrar este producto.')).toBeInTheDocument();
});

test('administración lista todos los productos con sus acciones', async () => {
  mockApi({ ...loginAs(ADMIN_USER) });
  renderAt('/admin');

  const sofaRow = (await screen.findByRole('rowheader', { name: 'Sofá Patagonia' })).closest('tr');
  expect(within(sofaRow).getByText('$48.500')).toBeInTheDocument();
  expect(within(sofaRow).getByRole('link', { name: /editar/i })).toHaveAttribute('href', `/admin/editar-producto/${SOFA._id}`);
  expect(within(sofaRow).getByRole('link', { name: 'Ver' })).toHaveAttribute('href', `/productos/${SOFA._id}`);
  expect(screen.getByRole('rowheader', { name: 'Mesa Pampa' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '+ Nuevo producto' })).toHaveAttribute('href', '/admin/crear-producto');
});

test('administración permite filtrar por nombre o categoría', async () => {
  mockApi({ ...loginAs(ADMIN_USER) });
  renderAt('/admin');

  await userEvent.type(await screen.findByLabelText('Filtrar productos'), 'comedor');

  expect(screen.getByRole('rowheader', { name: 'Mesa Pampa' })).toBeInTheDocument();
  expect(screen.queryByRole('rowheader', { name: 'Sofá Patagonia' })).not.toBeInTheDocument();
});

test('eliminar desde administración pide confirmación, llama a DELETE y saca la fila', async () => {
  window.confirm = jest.fn(() => true);
  mockApi({
    ...loginAs(ADMIN_USER),
    [`DELETE /api/productos/${SOFA._id}`]: () => jsonResponse(200, { data: SOFA }),
  });
  renderAt('/admin');

  await userEvent.click(await screen.findByRole('button', { name: 'Eliminar Sofá Patagonia' }));

  expect(window.confirm).toHaveBeenCalled();
  expect(await screen.findByRole('status')).toHaveTextContent('Se eliminó "Sofá Patagonia".');
  expect(screen.queryByRole('rowheader', { name: 'Sofá Patagonia' })).not.toBeInTheDocument();
  expect(screen.getByRole('rowheader', { name: 'Mesa Pampa' })).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledWith(`/api/productos/${SOFA._id}`, expect.objectContaining({ method: 'DELETE' }));
});

test('si se cancela la confirmación, no se elimina nada', async () => {
  window.confirm = jest.fn(() => false);
  mockApi({ ...loginAs(ADMIN_USER) });
  renderAt('/admin');

  await userEvent.click(await screen.findByRole('button', { name: 'Eliminar Sofá Patagonia' }));

  expect(global.fetch.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false);
  expect(screen.getByRole('rowheader', { name: 'Sofá Patagonia' })).toBeInTheDocument();
});

test('si la API falla al eliminar, se muestra el error y la fila se mantiene', async () => {
  window.confirm = jest.fn(() => true);
  mockApi({
    ...loginAs(ADMIN_USER),
    [`DELETE /api/productos/${SOFA._id}`]: () => jsonResponse(500, { error: { status: 500, message: 'Error interno del servidor' } }),
  });
  renderAt('/admin');

  await userEvent.click(await screen.findByRole('button', { name: 'Eliminar Sofá Patagonia' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Error interno del servidor');
  expect(screen.getByRole('rowheader', { name: 'Sofá Patagonia' })).toBeInTheDocument();
});

test('el formulario de alta valida los campos obligatorios sin llamar a la API', async () => {
  mockApi({ ...loginAs(ADMIN_USER) });
  renderAt('/admin/crear-producto');

  await userEvent.click(await screen.findByRole('button', { name: 'Crear producto' }));

  expect(screen.getByText('El nombre es obligatorio.')).toBeInTheDocument();
  expect(screen.getByText('El precio es obligatorio.')).toBeInTheDocument();
  expect(global.fetch.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false);
});

test('crear un producto envía POST con los datos y vuelve a administración con un mensaje', async () => {
  const nuevo = { _id: '665f1c2e8b3a4d00123456aa', nombre: 'Banco Delta', precio: 9900, stock: 2 };
  mockApi({
    ...loginAs(ADMIN_USER),
    'POST /api/productos': () => jsonResponse(201, { data: nuevo }),
  });
  renderAt('/admin/crear-producto');

  await userEvent.type(await screen.findByLabelText(/^Nombre/), '  Banco Delta ');
  await userEvent.type(screen.getByLabelText(/^Precio/), '9900');
  await userEvent.type(screen.getByLabelText(/^Stock/), '2');
  await userEvent.type(screen.getByLabelText(/^Colores/), 'Roble, Negro');
  await userEvent.click(screen.getByRole('button', { name: 'Crear producto' }));

  expect(await screen.findByRole('status')).toHaveTextContent('Se creó "Banco Delta".');
  expect(screen.getByRole('heading', { name: 'Productos' })).toBeInTheDocument();
  expect(sentBody('POST')).toEqual({
    nombre: 'Banco Delta',
    precio: 9900,
    stock: 2,
    colores: ['Roble', 'Negro'],
    destacado: false,
  });
});

test('si la API rechaza el alta, se muestra su mensaje de error', async () => {
  mockApi({
    ...loginAs(ADMIN_USER),
    'POST /api/productos': () => jsonResponse(400, { error: { status: 400, message: "El campo 'precio' no puede ser negativo" } }),
  });
  renderAt('/admin/crear-producto');

  await userEvent.type(await screen.findByLabelText(/^Nombre/), 'Banco');
  await userEvent.type(screen.getByLabelText(/^Precio/), '10');
  await userEvent.click(screen.getByRole('button', { name: 'Crear producto' }));

  expect(await screen.findByRole('alert')).toHaveTextContent("El campo 'precio' no puede ser negativo");
});

test('editar carga los datos del producto y envía PUT con los cambios', async () => {
  mockApi({
    ...loginAs(ADMIN_USER),
    [`PUT /api/productos/${SOFA._id}`]: () => jsonResponse(200, { data: { ...SOFA, precio: 45000 } }),
  });
  renderAt(`/admin/editar-producto/${SOFA._id}`);

  const precio = await screen.findByLabelText(/^Precio/);
  expect(screen.getByLabelText(/^Nombre/)).toHaveValue('Sofá Patagonia');
  expect(screen.getByLabelText(/^Colores/)).toHaveValue('Verde Musgo, Gris Oxford');

  await userEvent.clear(precio);
  await userEvent.type(precio, '45000');
  await userEvent.clear(screen.getByLabelText(/^Stock/));
  await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

  expect(await screen.findByRole('status')).toHaveTextContent('Se guardaron los cambios de "Sofá Patagonia".');
  const body = sentBody('PUT');
  expect(body.precio).toBe(45000);
  expect(body.stock).toBeNull();
  expect(body.materiales).toBe('Nogal macizo');
  expect(body.garantia).toBe('');
});

test('el stock del formulario solo acepta dígitos', async () => {
  mockApi({ ...loginAs(ADMIN_USER) });
  renderAt('/admin/crear-producto');

  await userEvent.type(await screen.findByLabelText(/^Stock/), '12abc-3.5e');

  expect(screen.getByLabelText(/^Stock/)).toHaveValue('1235');
});

// ---------- Carrito ----------

function cartLink() {
  return screen.getByRole('link', { name: /^Ver carrito/ });
}

test('desde el detalle se agrega al carrito y se ajusta la cantidad con + y −', async () => {
  renderAt(`/productos/${SOFA._id}`);

  await userEvent.click(await screen.findByRole('button', { name: 'Agregar Sofá Patagonia al carrito' }));
  const stepper = screen.getByRole('group', { name: 'Cantidad de Sofá Patagonia en el carrito' });
  expect(within(stepper).getByText('1')).toBeInTheDocument();
  expect(cartLink()).toHaveAccessibleName('Ver carrito, 1 productos');

  await userEvent.click(screen.getByRole('button', { name: 'Agregar una unidad de Sofá Patagonia' }));
  await userEvent.click(screen.getByRole('button', { name: 'Agregar una unidad de Sofá Patagonia' }));
  expect(within(stepper).getByText('3')).toBeInTheDocument();
  expect(cartLink()).toHaveAccessibleName('Ver carrito, 3 productos');

  await userEvent.click(screen.getByRole('button', { name: 'Quitar una unidad de Sofá Patagonia' }));
  expect(within(stepper).getByText('2')).toBeInTheDocument();

  // Al llegar a 0 vuelve el botón de agregar
  await userEvent.click(screen.getByRole('button', { name: 'Quitar una unidad de Sofá Patagonia' }));
  await userEvent.click(screen.getByRole('button', { name: 'Quitar una unidad de Sofá Patagonia' }));
  expect(screen.getByRole('button', { name: 'Agregar Sofá Patagonia al carrito' })).toBeInTheDocument();
  expect(cartLink()).toHaveAccessibleName('Ver carrito, 0 productos');
});

test('el carrito no deja superar el stock disponible', async () => {
  const poquito = { ...SOFA, _id: '665f1c2e8b3a4d00123456bb', nombre: 'Butaca', stock: 2 };
  mockApi({ [`GET /api/productos/${poquito._id}`]: () => jsonResponse(200, { data: poquito }) });
  renderAt(`/productos/${poquito._id}`);

  await userEvent.click(await screen.findByRole('button', { name: 'Agregar Butaca al carrito' }));
  const mas = screen.getByRole('button', { name: 'Agregar una unidad de Butaca' });
  await userEvent.click(mas);

  expect(mas).toBeDisabled();
  expect(screen.getByText('Agregaste todas las unidades disponibles.')).toBeInTheDocument();
  expect(cartLink()).toHaveAccessibleName('Ver carrito, 2 productos');
});

test('un producto sin stock no se puede agregar', async () => {
  const agotado = { ...SOFA, _id: '665f1c2e8b3a4d00123456cc', stock: 0 };
  mockApi({ [`GET /api/productos/${agotado._id}`]: () => jsonResponse(200, { data: agotado }) });
  renderAt(`/productos/${agotado._id}`);

  expect(await screen.findByRole('button', { name: 'Sin stock' })).toBeDisabled();
});

test('la cantidad del carrito se comparte entre el catálogo y el detalle', async () => {
  renderAt('/productos');

  await userEvent.click(await screen.findByRole('button', { name: 'Agregar Sofá Patagonia al carrito' }));
  await userEvent.click(screen.getByRole('button', { name: 'Agregar una unidad de Sofá Patagonia' }));
  expect(cartLink()).toHaveAccessibleName('Ver carrito, 2 productos');

  await userEvent.click(screen.getByRole('link', { name: 'Sofá Patagonia' }));

  const stepper = await screen.findByRole('group', { name: 'Cantidad de Sofá Patagonia en el carrito' });
  expect(within(stepper).getByText('2')).toBeInTheDocument();
});

test('una ruta desconocida muestra la página 404', () => {
  renderAt('/no-existe');

  expect(screen.getByRole('heading', { name: 'Esta página no existe' })).toBeInTheDocument();
});

test('el navbar muestra el acceso a administración solo para usuarios admin', async () => {
  mockApi({ ...loginAs(ADMIN_USER) });
  renderAt('/');

  const nav = screen.getByRole('navigation', { name: 'Navegación principal' });
  expect(await within(nav).findByRole('link', { name: 'Administración' })).toHaveAttribute('href', '/admin');
});

test('el link de administración queda activo dentro del formulario', async () => {
  mockApi({ ...loginAs(ADMIN_USER) });
  renderAt('/admin/crear-producto');

  const nav = screen.getByRole('navigation', { name: 'Navegación principal' });
  expect(await within(nav).findByRole('link', { name: 'Administración' })).toHaveClass('navbar__link--active');
});

test('un visitante sin sesión es redirigido a login al intentar entrar a rutas protegidas', () => {
  renderAt('/perfil');

  expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
});

test('un usuario con rol cliente no puede acceder a administración', async () => {
  mockApi({ ...loginAs(CLIENT_USER) });
  renderAt('/admin');

  expect(await screen.findByRole('heading', { name: 'Acceso restringido' })).toBeInTheDocument();
});

test('iniciar sesión actualiza el navbar con el perfil del usuario', async () => {
  mockApi({
    'POST /api/auth/login': () => jsonResponse(200, { data: { token: 'nuevo-jwt', user: CLIENT_USER } }),
    'GET /api/auth/perfil': () => jsonResponse(200, { data: CLIENT_USER }),
  });
  renderAt('/login');

  await userEvent.type(screen.getByLabelText('Email'), 'ana@ejemplo.com');
  await userEvent.type(screen.getByLabelText('Contraseña'), 'secreto123');
  await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));

  const nav = screen.getByRole('navigation', { name: 'Navegación principal' });
  expect(await within(nav).findByRole('button', { name: 'Cuenta de Ana Pérez' })).toBeInTheDocument();
  expect(within(nav).getByRole('link', { name: 'Mi perfil' })).toHaveAttribute('href', '/perfil');
  expect(within(nav).getByRole('link', { name: 'Mis pedidos' })).toHaveAttribute('href', '/mis-pedidos');
});

test('un visitante sin sesión es redirigido a login al intentar entrar a /mis-pedidos', () => {
  renderAt('/mis-pedidos');

  expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
});

test('/mis-pedidos muestra los pedidos del usuario autenticado', async () => {
  mockApi({
    ...loginAs(CLIENT_USER),
    [ORDERS_PAGE_1]: () =>
      jsonResponse(200, {
        data: [
          {
            _id: '665f1c2e8b3a4d0012345699',
            estado: 'confirmado',
            total: 97000,
            createdAt: '2026-11-28T12:00:00.000Z',
            items: [{ producto: SOFA._id, nombre: 'Sofá Patagonia', precioUnitario: 48500, cantidad: 2, subtotal: 97000 }],
          },
        ],
      }),
  });
  renderAt('/mis-pedidos');

  expect(await screen.findByText(/Sofá Patagonia × 2/)).toBeInTheDocument();
  expect(screen.getAllByText('$97.000').length).toBeGreaterThan(0);
});

test('cerrar sesión limpia el token y vuelve a mostrar Ingresar y Registrarse en el navbar', async () => {
  mockApi({ ...loginAs(CLIENT_USER) });
  renderAt('/perfil');

  expect(await screen.findByRole('link', { name: 'Ver mis pedidos' })).toHaveAttribute('href', '/mis-pedidos');
  await userEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Cerrar sesión' }));

  const nav = screen.getByRole('navigation', { name: 'Navegación principal' });
  expect(await within(nav).findByRole('link', { name: 'Ingresar' })).toHaveAttribute('href', '/login');
  expect(within(nav).getByRole('link', { name: 'Registrarse' })).toHaveAttribute('href', '/registro');
  expect(localStorage.getItem('mhj_auth_token')).toBeNull();
});

// ---------- Menú de la cuenta ----------

test('el menú de la cuenta se abre con el botón y se cierra con Escape, un clic afuera o al elegir un link', async () => {
  mockApi({ ...loginAs(CLIENT_USER), [ORDERS_PAGE_1]: () => jsonResponse(200, { data: [] }) });
  renderAt('/contacto');

  const button = await screen.findByRole('button', { name: 'Cuenta de Ana Pérez' });
  expect(button).toHaveTextContent(/^AAna$/); // Inicial y primer nombre, sin el apellido.
  expect(button).toHaveAttribute('aria-expanded', 'false');

  await userEvent.click(button);
  expect(button).toHaveAttribute('aria-expanded', 'true');
  await userEvent.keyboard('{esc}');
  expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(button).toHaveFocus();

  await userEvent.click(button);
  await userEvent.click(screen.getByRole('main'));
  expect(button).toHaveAttribute('aria-expanded', 'false');

  await userEvent.click(button);
  await userEvent.click(screen.getByRole('link', { name: 'Mis pedidos' }));
  expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(await screen.findByText('Todavía no realizaste pedidos.')).toBeInTheDocument();
});

test('cerrar sesión desde el menú de la cuenta borra el token', async () => {
  mockApi({ ...loginAs(CLIENT_USER) });
  renderAt('/contacto');

  await userEvent.click(await screen.findByRole('button', { name: 'Cuenta de Ana Pérez' }));
  await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

  expect(localStorage.getItem('mhj_auth_token')).toBeNull();
  expect(screen.getByRole('link', { name: 'Ingresar' })).toBeInTheDocument();
  expect(await screen.findByRole('link', { name: 'Sofá Patagonia' })).toBeInTheDocument(); // Vuelve al inicio.
});

// ---------- Compra ----------

function saveCartItems(...items) {
  localStorage.setItem('mhj_cart', JSON.stringify(items));
}

function savedCart() {
  return JSON.parse(localStorage.getItem('mhj_cart'));
}

function postedOrders() {
  return global.fetch.mock.calls.filter(([url, options]) => url === '/api/pedidos' && options?.method === 'POST');
}

const ORDER = { _id: '665f1c2e8b3a4d0012abcdef', total: 97000, estado: 'confirmado', items: [] };

/** El botón se habilita cuando terminan de cargar la sesión y los datos del carrito. */
async function findCheckoutButton() {
  const button = await screen.findByRole('button', { name: 'Finalizar Compra' });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

test('el ícono del carrito lleva a /carrito, que muestra productos, cantidades y total', async () => {
  saveCartItems({ product: SOFA, quantity: 2 });
  renderAt('/');

  expect(cartLink()).toHaveAttribute('href', '/carrito');
  await userEvent.click(cartLink());

  const list = await screen.findByRole('list', { name: 'Productos del carrito' });
  expect(within(list).getByRole('link', { name: 'Sofá Patagonia' })).toBeInTheDocument();
  expect(within(list).getByText('$97.000')).toBeInTheDocument();

  await findCheckoutButton();
  await userEvent.click(screen.getByRole('button', { name: 'Quitar una unidad de Sofá Patagonia' }));
  expect(within(list).getByText('$48.500')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: /^Eliminar Sofá Patagonia/ }));
  expect(screen.getByText('Tu carrito está vacío.')).toBeInTheDocument();
});

test('el carrito se mantiene al recargar la página', async () => {
  const { unmount } = renderAt(`/productos/${SOFA._id}`);
  await userEvent.click(await screen.findByRole('button', { name: 'Agregar Sofá Patagonia al carrito' }));
  unmount();

  renderAt('/contacto');
  expect(cartLink()).toHaveAccessibleName('Ver carrito, 1 productos');
});

test.each([
  ['JSON inválido', '{roto'],
  ['algo que no es una lista', '{"a":1}'],
  ['ítems incompletos', '[null,{"quantity":1},{"product":{"_id":"1","nombre":"X","precio":"1"},"quantity":1}]'],
])('si el carrito guardado tiene %s, empieza vacío', (_, saved) => {
  localStorage.setItem('mhj_cart', saved);
  renderAt('/contacto');

  expect(cartLink()).toHaveAccessibleName('Ver carrito, 0 productos');
});

test('finalizar la compra envía el pedido con el token, vacía el carrito y lo confirma', async () => {
  saveCartItems({ product: SOFA, quantity: 2 });
  mockApi({ ...loginAs(CLIENT_USER), 'POST /api/pedidos': () => jsonResponse(201, { data: ORDER }) });
  renderAt('/carrito');

  await userEvent.click(await findCheckoutButton());

  expect(await screen.findByRole('heading', { name: '¡Gracias por tu compra!' })).toBeInTheDocument();
  expect(screen.getByText('$97.000')).toBeInTheDocument();
  expect(cartLink()).toHaveAccessibleName('Ver carrito, 0 productos');
  expect(savedCart()).toEqual([]);

  expect(postedOrders()).toHaveLength(1);
  const [, options] = postedOrders()[0];
  expect(options.headers.Authorization).toBe('Bearer fake-jwt-token');
  expect(JSON.parse(options.body)).toEqual({
    items: [{ productoId: SOFA._id, cantidad: 2, precioEsperado: 48500 }],
  });
});

test.each([
  ['iniciar sesión', 'POST /api/auth/login'],
  ['registrarse', 'POST /api/auth/registro'],
])('sin sesión no se envía el pedido: pide login y al %s vuelve al carrito', async (action, endpoint) => {
  saveCartItems({ product: SOFA, quantity: 1 });
  mockApi({ [endpoint]: () => jsonResponse(200, { data: { token: 'nuevo-jwt', user: CLIENT_USER } }) });
  renderAt('/carrito');

  await userEvent.click(await findCheckoutButton());
  expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
  expect(postedOrders()).toHaveLength(0);

  if (action === 'registrarse') {
    await userEvent.click(screen.getByRole('link', { name: 'Registrate acá' }));
    await userEvent.type(screen.getByLabelText('Nombre completo'), 'Ana Pérez');
  }
  await userEvent.type(screen.getByLabelText('Email'), 'ana@ejemplo.com');
  await userEvent.type(screen.getByLabelText('Contraseña'), 'secreto123');
  await userEvent.click(screen.getByRole('button', { name: action === 'registrarse' ? 'Registrarse' : 'Ingresar' }));

  expect(await screen.findByRole('heading', { name: 'Carrito' })).toBeInTheDocument();
  expect(cartLink()).toHaveAccessibleName('Ver carrito, 1 productos');
});

test('si el servidor rechaza el pedido, muestra el motivo, conserva el carrito y lo actualiza', async () => {
  let stock = 5;
  saveCartItems({ product: SOFA, quantity: 3 });
  mockApi({
    ...loginAs(CLIENT_USER),
    [`GET /api/productos/${SOFA._id}`]: () => jsonResponse(200, { data: { ...SOFA, stock } }),
    'POST /api/pedidos': () => {
      stock = 1; // Otra persona compró en el medio.
      return jsonResponse(409, { error: { status: 409, message: 'Stock insuficiente' } });
    },
  });
  renderAt('/carrito');

  await userEvent.click(await findCheckoutButton());

  expect(await screen.findByRole('alert')).toHaveTextContent('Stock insuficiente');
  expect(await screen.findByText(/Ajustamos la cantidad de "Sofá Patagonia" a 1/)).toBeInTheDocument();
  expect(cartLink()).toHaveAccessibleName('Ver carrito, 1 productos');
});

test.each([
  ['un corte de red', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['un error 502', () => jsonResponse(502, null)],
])('ante %s al comprar, avisa que revise sus pedidos y conserva el carrito', async (_, response) => {
  saveCartItems({ product: SOFA, quantity: 1 });
  mockApi({ ...loginAs(CLIENT_USER), 'POST /api/pedidos': response });
  renderAt('/carrito');

  await userEvent.click(await findCheckoutButton());

  expect(await screen.findByRole('alert')).toHaveTextContent('revisá en "Mis pedidos" si quedó registrado');
  expect(savedCart()).toHaveLength(1);
});

test('si la sesión vence al comprar, se cierra y conserva el carrito', async () => {
  saveCartItems({ product: SOFA, quantity: 1 });
  mockApi({
    ...loginAs(CLIENT_USER),
    'POST /api/pedidos': () => jsonResponse(401, { error: { status: 401, message: 'Token inválido o expirado' } }),
  });
  renderAt('/carrito');

  await userEvent.click(await findCheckoutButton());

  expect(await screen.findByRole('alert')).toHaveTextContent('Tu sesión venció');
  expect(localStorage.getItem('mhj_auth_token')).toBeNull();
  expect(savedCart()).toHaveLength(1);
});

test('no se puede enviar el mismo pedido dos veces, ni saliendo del carrito y volviendo', async () => {
  let respond;
  saveCartItems({ product: SOFA, quantity: 1 });
  mockApi({ ...loginAs(CLIENT_USER), 'POST /api/pedidos': () => new Promise((resolve) => { respond = resolve; }) });
  renderAt('/carrito');

  await userEvent.dblClick(await findCheckoutButton());
  expect(screen.getByRole('button', { name: 'Procesando pedido…' })).toBeDisabled();

  await userEvent.click(screen.getByRole('link', { name: '← Seguir comprando' }));
  expect(await screen.findByRole('button', { name: 'Agregar Mesa Pampa al carrito' })).toBeDisabled();

  await userEvent.click(cartLink());
  expect(screen.getByRole('button', { name: 'Procesando pedido…' })).toBeDisabled();
  expect(postedOrders()).toHaveLength(1);

  await act(async () => respond(await jsonResponse(201, { data: ORDER })));
  expect(await screen.findByRole('heading', { name: '¡Gracias por tu compra!' })).toBeInTheDocument();
  expect(cartLink()).toHaveAccessibleName('Ver carrito, 0 productos');
});

test('al abrir el carrito se actualizan precios y se quitan productos que ya no existen', async () => {
  saveCartItems({ product: { ...SOFA, precio: 40000 }, quantity: 1 }, { product: MESA, quantity: 1 });
  renderAt('/carrito'); // El mock devuelve 404 para el detalle de la mesa.

  expect(await screen.findByText('El precio de "Sofá Patagonia" cambió de $40.000 a $48.500.')).toBeInTheDocument();
  expect(screen.getByText('Quitamos "Mesa Pampa" porque ya no está disponible.')).toBeInTheDocument();
  expect(savedCart()).toEqual([expect.objectContaining({ product: expect.objectContaining({ precio: 48500 }) })]);
});

test('si no se puede actualizar el carrito, avisa y no quita productos', async () => {
  saveCartItems({ product: SOFA, quantity: 1 });
  mockApi({ [`GET /api/productos/${SOFA._id}`]: () => Promise.reject(new TypeError('Failed to fetch')) });
  renderAt('/carrito');

  expect(await screen.findByText(/No pudimos actualizar los precios y el stock/)).toBeInTheDocument();
  expect(savedCart()).toHaveLength(1);
});

// ---------- Sesión ----------

test.each([
  ['un error de red', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['un error 503', () => jsonResponse(503, { error: { status: 503, message: 'Base de datos no disponible' } })],
])('ante %s al recargar, conserva la sesión y permite reintentar', async (_, failure) => {
  let failing = true;
  loginAs(CLIENT_USER);
  mockApi({ 'GET /api/auth/perfil': () => (failing ? failure() : jsonResponse(200, { data: CLIENT_USER })) });
  renderAt('/perfil');

  expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos verificar tu sesión');
  expect(localStorage.getItem('mhj_auth_token')).toBe('fake-jwt-token');
  expect(screen.queryByRole('link', { name: 'Ingresar' })).not.toBeInTheDocument();

  failing = false;
  await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  expect(await screen.findByRole('heading', { name: 'Ana Pérez' })).toBeInTheDocument();
});

test('si el token venció, al recargar se cierra la sesión', async () => {
  loginAs(CLIENT_USER);
  mockApi({ 'GET /api/auth/perfil': () => jsonResponse(401, { error: { status: 401, message: 'Token inválido o expirado' } }) });
  renderAt('/perfil');

  expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
  expect(localStorage.getItem('mhj_auth_token')).toBeNull();
});

test('si el token vence mientras se usa el sitio, /mis-pedidos lleva al login', async () => {
  mockApi({
    ...loginAs(CLIENT_USER),
    [ORDERS_PAGE_1]: () => jsonResponse(401, { error: { status: 401, message: 'Token inválido o expirado' } }),
  });
  renderAt('/mis-pedidos');

  expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
  expect(localStorage.getItem('mhj_auth_token')).toBeNull();
});

test('un 401 tardío de un token anterior no cierra la sesión nueva', async () => {
  let respondOldProfile;
  loginAs(CLIENT_USER);
  mockApi({
    'GET /api/auth/perfil': () => new Promise((resolve) => { respondOldProfile = resolve; }),
    'POST /api/auth/login': () => jsonResponse(200, { data: { token: 'nuevo-jwt', user: CLIENT_USER } }),
  });
  renderAt('/login');

  await userEvent.type(screen.getByLabelText('Email'), 'ana@ejemplo.com');
  await userEvent.type(screen.getByLabelText('Contraseña'), 'secreto123');
  await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
  expect(await screen.findByRole('button', { name: 'Cuenta de Ana Pérez' })).toBeInTheDocument();

  await act(async () => respondOldProfile(await jsonResponse(401, { error: { status: 401, message: 'Token inválido' } })));
  expect(screen.getByRole('button', { name: 'Cuenta de Ana Pérez' })).toBeInTheDocument();
  expect(localStorage.getItem('mhj_auth_token')).toBe('nuevo-jwt');
});

test('un login con contraseña incorrecta muestra el error y no envía un token viejo', async () => {
  mockApi({ 'POST /api/auth/login': () => jsonResponse(401, { error: { status: 401, message: 'Credenciales inválidas' } }) });
  renderAt('/login');
  localStorage.setItem('mhj_auth_token', 'token-viejo');

  await userEvent.type(screen.getByLabelText('Email'), 'ana@ejemplo.com');
  await userEvent.type(screen.getByLabelText('Contraseña'), 'incorrecta');
  await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Credenciales inválidas');
  const [, options] = global.fetch.mock.calls.find(([url]) => url === '/api/auth/login');
  expect(options.headers.Authorization).toBeUndefined();
});

// ---------- Mis pedidos ----------

function orderNamed(id, nombre) {
  return { _id: id, estado: 'confirmado', total: 100, items: [{ producto: SOFA._id, nombre, cantidad: 1, subtotal: 100 }] };
}

test('/mis-pedidos carga más páginas sin repetir pedidos y permite reintentar si falla', async () => {
  let failing = true;
  const first = orderNamed('pedido-1', 'Primero');
  mockApi({
    ...loginAs(CLIENT_USER),
    [ORDERS_PAGE_1]: () => jsonResponse(200, { data: [first], pagination: { hasNextPage: true } }),
    [ORDERS_PAGE_2]: () =>
      failing
        ? jsonResponse(500, { error: { status: 500, message: 'Error interno del servidor' } })
        : jsonResponse(200, { data: [first, orderNamed('pedido-2', 'Segundo')], pagination: { hasNextPage: false } }),
  });
  renderAt('/mis-pedidos');

  await userEvent.click(await screen.findByRole('button', { name: 'Ver más pedidos' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Error interno del servidor');
  expect(screen.getByText('Primero × 1')).toBeInTheDocument();

  failing = false;
  await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  expect(await screen.findByText('Segundo × 1')).toBeInTheDocument();
  expect(screen.getAllByText('Primero × 1')).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Ver más pedidos' })).not.toBeInTheDocument();
});
