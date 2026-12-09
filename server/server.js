import express from 'express';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import mongoose, { isValidObjectId } from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import Order from './models/Order.js';
import Product from './models/Product.js';
import User from './models/User.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const INDIVIDUAL_PRICE = 18;
const PACK_STICKER_COUNT = 12;
const PACK_PRICE = 199;
const FREE_DELIVERY_THRESHOLD = 299;
const DELIVERY_FEE = 40;
let firebaseServiceAccount = null;
if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  try {
    firebaseServiceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    if (
      !firebaseServiceAccount ||
      typeof firebaseServiceAccount !== 'object' ||
      Array.isArray(firebaseServiceAccount) ||
      typeof firebaseServiceAccount.private_key !== 'string' ||
      typeof firebaseServiceAccount.client_email !== 'string'
    ) {
      throw new TypeError('service account JSON must contain a client_email and private_key');
    }
  } catch (error) {
    console.warn('FIREBASE_SERVICE_ACCOUNT_JSON is invalid; using application default credentials:', error.message);
  }
}
const firebaseApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: process.env.FIREBASE_PROJECT_ID || 'peelro-store',
      ...(firebaseServiceAccount ? { credential: cert(firebaseServiceAccount) } : {}),
    });
const firebaseAuth = getAuth(firebaseApp);

app.set('trust proxy', 1);
app.use(helmet());
const allowedOrigins = new Set([
  'https://peelro.netlify.app',
  'http://localhost:5173',
  'http://localhost:4173',
  ...(process.env.CLIENT_ORIGIN ? [process.env.CLIENT_ORIGIN] : []),
]);
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.has(origin));
  },
}));
app.use(express.json({ limit: '20kb' }));

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many order attempts. Please try again later.' },
});

app.get('/', (req, res) => {
  res.send('PEELRO Backend API is running!');
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, dbReady: mongoose.connection.readyState === 1 });
});

function getOptionalFirebaseUser(req, res) {
  const authorization = req.headers.authorization;
  if (authorization === undefined) return Promise.resolve(null);
  const match = typeof authorization === 'string'
    ? authorization.match(/^Bearer\s+(.+)$/i)
    : null;
  if (!match) {
    res.status(401).json({ message: 'A valid Firebase sign-in is required.' });
    return Promise.resolve(undefined);
  }

  return firebaseAuth.verifyIdToken(match[1]).catch(() => {
    res.status(401).json({ message: 'A valid Firebase sign-in is required.' });
    return undefined;
  });
}

async function requireFirebaseUser(req, res, next) {
  const authorization = req.headers.authorization;
  const match = typeof authorization === 'string'
    ? authorization.match(/^Bearer\s+(.+)$/i)
    : null;
  if (!match) {
    return res.status(401).json({ message: 'A valid Firebase sign-in is required.' });
  }

  try {
    req.firebaseUser = await firebaseAuth.verifyIdToken(match[1]);
    return next();
  } catch {
    return res.status(401).json({ message: 'A valid Firebase sign-in is required.' });
  }
}

function normalizeFavorites(value) {
  if (!Array.isArray(value) || value.length > 200) return null;
  if (value.some((id) => typeof id !== 'string' || !id.trim() || id.trim().length > 120)) {
    return null;
  }
  return [...new Set(value.map((id) => id.trim()))];
}

function isAdminRequest(req) {
  const adminKey = req.headers['x-admin-key'];
  const expectedKey = process.env.ADMIN_SECRET_KEY;
  if (
    typeof expectedKey !== 'string' ||
    expectedKey.length < 32 ||
    typeof adminKey !== 'string'
  ) {
    return false;
  }

  const supplied = Buffer.from(adminKey, 'utf8');
  const expected = Buffer.from(expectedKey, 'utf8');
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function validateProductInput(body) {
  const {
    title,
    category,
    size,
    finish,
    price,
    imageUrl,
    description,
    inStock
  } = body;

  if (typeof title !== 'string' || !title.trim()) {
    return 'Title is required.';
  }

  if (typeof category !== 'string' || !category.trim()) {
    return 'Category is required.';
  }

  if (
    typeof price !== 'number' ||
    !Number.isFinite(price) ||
    price <= 0
  ) {
    return 'Price must be a positive number.';
  }

  if (typeof imageUrl !== 'string' || !imageUrl.trim()) {
    return 'Image URL is required.';
  }

  if (size !== undefined && typeof size !== 'string') {
    return 'Size must be a string.';
  }

  if (finish !== undefined && !['matte', 'gloss'].includes(finish)) {
    return 'Finish must be either matte or gloss.';
  }

  if (description !== undefined && typeof description !== 'string') {
    return 'Description must be a string.';
  }

  if (inStock !== undefined && typeof inStock !== 'boolean') {
    return 'inStock must be true or false.';
  }

  return null;
}

app.get('/api/products', async (req, res) => {
  try {
    const products = await Product.find()
      .sort({ createdAt: -1 })
      .lean();

    res.json(products);
  } catch (error) {
    console.error('Failed to fetch products:', error);
    res.status(500).json({
      message: 'Failed to fetch products.'
    });
  }
});

app.post('/api/users/sync-favorites', requireFirebaseUser, async (req, res) => {
  const favorites = normalizeFavorites(req.body?.favorites);
  if (!favorites) {
    return res.status(400).json({ message: 'Favorites must be a list of up to 200 IDs.' });
  }

  try {
    const email = String(req.firebaseUser.email || '').trim();
    const name =
      String(req.firebaseUser.name || '').trim() ||
      (email ? email.split('@')[0] : 'PEELRO User');

    let user = await User.findOne({ firebaseUid: req.firebaseUser.uid });
    if (!user) {
      user = await User.create({
        firebaseUid: req.firebaseUser.uid,
        name,
        email,
        favorites,
      });
    } else {
      user.favorites = [...new Set([...(user.favorites || []), ...favorites])].slice(0, 200);
      if (email) user.email = email;
      if (name && !user.name) user.name = name;
      await user.save();
    }

    return res.json({ favorites: user.favorites });
  } catch (error) {
    console.error('Failed to sync user favorites:', error);
    return res.status(500).json({ message: 'Failed to sync favorites.' });
  }
});

app.put('/api/users/favorites', requireFirebaseUser, async (req, res) => {
  const favorites = normalizeFavorites(req.body?.favorites);
  if (!favorites) {
    return res.status(400).json({ message: 'Favorites must be a list of up to 200 IDs.' });
  }

  try {
    const email = String(req.firebaseUser.email || '').trim();
    const name =
      String(req.firebaseUser.name || '').trim() ||
      (email ? email.split('@')[0] : 'PEELRO User');

    let user = await User.findOne({ firebaseUid: req.firebaseUser.uid });
    if (!user) {
      user = await User.create({
        firebaseUid: req.firebaseUser.uid,
        name,
        email,
        favorites,
      });
    } else {
      user.favorites = favorites;
      if (email) user.email = email;
      if (name && !user.name) user.name = name;
      await user.save();
    }

    return res.json({ favorites: user.favorites });
  } catch (error) {
    console.error('Failed to update user favorites:', error);
    return res.status(500).json({ message: 'Failed to update favorites.' });
  }
});

app.post('/api/orders', orderLimiter, async (req, res) => {
  const { items, customer } = req.body || {};

  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    return res.status(400).json({
      message: 'Add between 1 and 100 sticker designs to your order.'
    });
  }

  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) {
    return res.status(400).json({
      message: 'Delivery details are required.'
    });
  }

  const normalizedCustomer = {
    name: typeof customer.name === 'string' ? customer.name.trim() : '',
    phone: typeof customer.phone === 'string' ? customer.phone.trim() : '',
    address: typeof customer.address === 'string' ? customer.address.trim() : '',
    city: typeof customer.city === 'string' ? customer.city.trim() : '',
    pincode: typeof customer.pincode === 'string' ? customer.pincode.trim() : '',
    paymentMethod: customer.paymentMethod
  };

  if (
    !normalizedCustomer.name ||
    normalizedCustomer.name.length > 120 ||
    !/^\d{10}$/.test(normalizedCustomer.phone) ||
    !normalizedCustomer.address ||
    normalizedCustomer.address.length > 500 ||
    !normalizedCustomer.city ||
    normalizedCustomer.city.length > 120 ||
    !/^\d{6}$/.test(normalizedCustomer.pincode) ||
    !['UPI', 'COD'].includes(normalizedCustomer.paymentMethod)
  ) {
    return res.status(400).json({
      message: 'Check the name, 10-digit phone, address, city, PIN code, and payment preference.'
    });
  }

  const requestedItems = [];
  for (const item of items) {
    const hasProductId = typeof item?.productId === 'string' && item.productId.trim();
    const hasTitle = typeof item?.title === 'string' && item.title.trim();
    if (
      !item ||
      typeof item !== 'object' ||
      (!hasProductId && !hasTitle) ||
      (!hasTitle && !isValidObjectId(item.productId)) ||
      (item.productId !== undefined &&
        (typeof item.productId !== 'string' || !item.productId.trim() || item.productId.trim().length > 120)) ||
      (item.title !== undefined &&
        (typeof item.title !== 'string' || !item.title.trim() || item.title.trim().length > 150)) ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 999
    ) {
      return res.status(400).json({
        message: 'One or more sticker items have invalid details.'
      });
    }

    requestedItems.push({
      productId: hasProductId ? item.productId.trim() : '',
      title: hasTitle ? item.title.trim() : '',
      quantity: item.quantity,
    });
  }

  const firebaseUser = await getOptionalFirebaseUser(req, res);
  if (firebaseUser === undefined) return;

  const productLookups = requestedItems.map((item) => {
    const lookup = [];
    if (isValidObjectId(item.productId)) lookup.push({ _id: item.productId });
    if (item.title) {
      lookup.push({
        title: new RegExp(`^${item.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
      });
    }
    return { $or: lookup };
  });

  let products;
  try {
    products = await Product.find({ $or: productLookups }).lean();
  } catch (error) {
    console.error('Failed to validate ordered products:', error);
    return res.status(503).json({ message: 'Products are temporarily unavailable.' });
  }

  const productsById = new Map(products.map((product) => [String(product._id), product]));
  const productsByTitle = new Map(products.map((product) => [product.title.toLowerCase(), product]));
  const seenProductIds = new Set();
  const normalizedItems = [];

  for (const item of requestedItems) {
    const product = (isValidObjectId(item.productId) && productsById.get(item.productId)) ||
      (item.title && productsByTitle.get(item.title.toLowerCase()));
    if (!product) {
      return res.status(400).json({
        message: item.title
          ? `Sticker "${item.title}" is no longer available.`
          : 'One or more stickers are no longer available.',
      });
    }
    if (product.inStock === false) {
      return res.status(400).json({ message: `"${product.title}" is currently out of stock.` });
    }
    const productId = String(product._id);
    if (seenProductIds.has(productId)) {
      return res.status(400).json({
        message: 'Each sticker design should appear only once in the order.'
      });
    }

    seenProductIds.add(productId);
    normalizedItems.push({
      productId,
      title: product.title,
      quantity: item.quantity,
      unitPrice: product.price,
    });
  }

  const totalStickers = normalizedItems.reduce(
    (total, item) => total + item.quantity,
    0
  );
  const packCount = Math.floor(totalStickers / PACK_STICKER_COUNT);
  const rawSubtotal = normalizedItems.reduce(
    (total, item) => total + item.unitPrice * item.quantity,
    0
  );
  const packSavings = packCount * (INDIVIDUAL_PRICE * PACK_STICKER_COUNT - PACK_PRICE);
  const subtotal = Math.max(0, rawSubtotal - packSavings);
  const deliveryFee =
    subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
  const total = subtotal + deliveryFee;

  try {
    await Order.init();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const orderNumber = `PEELRO-${randomBytes(4).toString('hex').toUpperCase()}`;
      try {
        await Order.create({
          orderNumber,
          items: normalizedItems,
          totalStickers,
          subtotal,
          deliveryFee,
          total,
          customer: normalizedCustomer,
          ...(firebaseUser
            ? {
                firebaseUid: firebaseUser.uid,
                email: firebaseUser.email || '',
              }
            : {}),
          status: 'pending_whatsapp'
        });

        return res.status(201).json({
          orderNumber,
          total,
          deliveryFee,
          subtotal
        });
      } catch (error) {
        if (error?.code !== 11000 || attempt === 4) {
          throw error;
        }
      }
    }
  } catch (error) {
    console.error('Failed to save order backup:', error.message);
    return res.status(503).json({
      message: 'Order backup is temporarily unavailable.'
    });
  }

  return res.status(503).json({
    message: 'Order backup is temporarily unavailable.'
  });
});

app.get('/api/orders/my', requireFirebaseUser, async (req, res) => {
  try {
    const orders = await Order.find({ firebaseUid: req.firebaseUser.uid })
      .sort({ createdAt: -1 })
      .select('orderNumber createdAt total totalStickers status')
      .lean();
    return res.json(orders);
  } catch (error) {
    console.error('Failed to fetch customer orders:', error);
    return res.status(500).json({ message: 'Failed to fetch your orders.' });
  }
});

app.get('/api/orders/:orderNumber', async (req, res) => {
  try {
    const order = await Order.findOne({ orderNumber: req.params.orderNumber })
      .select('orderNumber createdAt total totalStickers status')
      .lean();
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    return res.json(order);
  } catch (error) {
    console.error('Failed to fetch order status:', error);
    return res.status(500).json({ message: 'Failed to fetch order status.' });
  }
});

app.post('/api/products', async (req, res) => {
  if (!isAdminRequest(req)) {
    return res.status(401).json({
      message: 'Unauthorized: valid admin key required.'
    });
  }

  const validationError = validateProductInput(req.body);

  if (validationError) {
    return res.status(400).json({
      message: validationError
    });
  }

  try {
    const {
      title,
      category,
      size = '3-inch',
      finish = 'matte',
      price,
      imageUrl,
      description = '',
      inStock = true
    } = req.body;
    const slug = imageUrl.trim().split('/').pop().replace(/\.[^.]+$/, '').toLowerCase();

    const product = await Product.create({
      slug,
      title: title.trim(),
      category: category.trim().toLowerCase(),
      size: size.trim(),
      finish,
      price,
      imageUrl: imageUrl.trim(),
      description: description.trim(),
      inStock
    });

    res.status(201).json(product);
  } catch (error) {
    console.error('Failed to create product:', error);
    res.status(400).json({
      message: 'Failed to create product.'
    });
  }
});

const mongoUri = process.env.MONGO_URI;
const adminSecretKey = process.env.ADMIN_SECRET_KEY;

if (!mongoUri) {
  console.error('MONGO_URI is missing. Add it to server/.env');
  process.exit(1);
}

if (!adminSecretKey || adminSecretKey.length < 32) {
  console.warn(
    'ADMIN_SECRET_KEY is missing or shorter than 32 characters. Admin product routes will remain disabled until a valid key is configured.'
  );
}

mongoose
  .connect(mongoUri)
  .then(() => {
    console.log('Connected to MongoDB Atlas successfully!');

    app.listen(PORT, () => {
      console.log(`Server listening at http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('MongoDB connection error:', error.message);
    process.exit(1);
  });