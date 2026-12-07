const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const crypto = require('crypto');
const dotenv = require('dotenv');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

dotenv.config();

// Guarantee FIREBASE_PROJECT_ID is always set even if missing in Render Environment Variables
if (!process.env.FIREBASE_PROJECT_ID) {
  process.env.FIREBASE_PROJECT_ID = 'peelro-store';
}

const Product = require('./models/Product');
const Order = require('./models/Order');
const User = require('./models/User');
const { verifyFirebaseToken } = require('./middleware/firebaseAuth');
const FALLBACK_PRODUCTS = require('./data/products');

const INDIVIDUAL_PRICE = 18;
const PACK_STICKER_COUNT = 12;
const PACK_PRICE = 199;
const DELIVERY_FEE = 40;
const FREE_DELIVERY_THRESHOLD = 299;

function calculateServerCart(items) {
  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  const rawSubtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const packs = Math.floor(totalItems / PACK_STICKER_COUNT);
  const remainingStickers = totalItems % PACK_STICKER_COUNT;
  const standardPackCost = PACK_STICKER_COUNT * INDIVIDUAL_PRICE;
  const discountPerPack = standardPackCost - PACK_PRICE;
  const discount = packs * discountPerPack;
  const discountedSubtotal = Math.max(0, rawSubtotal - discount);
  const deliveryCharge =
    totalItems === 0
      ? 0
      : discountedSubtotal >= FREE_DELIVERY_THRESHOLD
        ? 0
        : DELIVERY_FEE;
  const finalPayable = discountedSubtotal + deliveryCharge;

  return {
    totalItems,
    packs,
    remainingStickers,
    rawSubtotal,
    discount,
    discountedSubtotal,
    deliveryCharge,
    finalPayable,
  };
}

const app = express();

app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const DEFAULT_ALLOWED_ORIGINS = [
  'https://peelro.netlify.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

const configuredOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const allowedOrigins = new Set([
  ...DEFAULT_ALLOWED_ORIGINS,
  ...configuredOrigins,
]);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'PUT', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'x-admin-key', 'Authorization'],
  })
);

app.use(express.json({ limit: '32kb' }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});

const orderCreateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many order attempts from this IP, please try again shortly.',
  },
});

app.use('/api', apiLimiter);

function requireAdminKey(req, res, next) {
  const configuredKey = (process.env.ADMIN_SECRET_KEY || '').trim();
  if (!configuredKey) {
    return res.status(503).json({
      error: 'Admin order access is disabled until ADMIN_SECRET_KEY is configured.',
    });
  }

  const providedKey = String(req.headers['x-admin-key'] || '').trim();
  const configuredBuf = Buffer.from(configuredKey, 'utf8');
  const providedBuf = Buffer.from(providedKey, 'utf8');

  if (
    configuredBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(configuredBuf, providedBuf)
  ) {
    return res.status(401).json({ error: 'Unauthorized: invalid admin key.' });
  }

  return next();
}

let dbConnected = false;

async function connectDB() {
  if (!process.env.MONGO_URI) {
    console.log(
      'No MONGO_URI specified — serving built-in PEELRO catalog fallback.'
    );
    return;
  }
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    dbConnected = true;
    console.log('Connected to MongoDB');
  } catch (err) {
    console.warn(
      'MongoDB unavailable, using in-memory catalog fallback:',
      err.message
    );
  }
}

connectDB();

function sanitizeFavorites(input) {
  if (!Array.isArray(input)) return [];
  return [
    ...new Set(
      input
        .filter((id) => typeof id === 'string')
        .map((id) => id.trim())
        .filter((id) => id.length > 0 && id.length <= 160)
    ),
  ].slice(0, 200);
}

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'peelro-store-api',
    dbConnected,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/products', async (req, res) => {
  try {
    if (dbConnected) {
      const products = await Product.find({ inStock: true }).sort({
        createdAt: -1,
      });
      if (products.length > 0) {
        return res.json(products);
      }
    }
    return res.json(FALLBACK_PRODUCTS);
  } catch (err) {
    return res.json(FALLBACK_PRODUCTS);
  }
});

app.get('/api/products/:slug', async (req, res) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (dbConnected) {
      const product = await Product.findOne({ slug });
      if (product) return res.json(product);
    }
    const fallback = FALLBACK_PRODUCTS.find((p) => p.slug === slug);
    if (!fallback) return res.status(404).json({ message: 'Sticker not found' });
    return res.json(fallback);
  } catch (err) {
    return res.status(500).json({ message: 'Server error' });
  }
});

app.post('/api/users/sync-favorites', verifyFirebaseToken, async (req, res) => {
  try {
    const incomingFavorites = sanitizeFavorites(req.body?.favorites);

    if (!dbConnected) {
      return res.json({ favorites: incomingFavorites });
    }

    const uid = req.firebaseUser.uid;
    const email = String(req.firebaseUser.email || '').trim();
    const name = String(
      req.firebaseUser.name || (email ? email.split('@')[0] : 'PEELRO User')
    ).trim();

    let user = await User.findOne({ firebaseUid: uid });

    if (!user) {
      user = await User.create({
        firebaseUid: uid,
        email,
        name,
        favorites: incomingFavorites,
      });
    } else {
      const merged = [
        ...new Set([...(user.favorites || []), ...incomingFavorites]),
      ].slice(0, 200);
      user.favorites = merged;
      if (email) user.email = email;
      if (name && !user.name) user.name = name;
      await user.save();
    }

    return res.json({
      favorites: user.favorites || incomingFavorites,
    });
  } catch (err) {
    console.error('Error syncing favorites:', err.message);
    return res.json({
      favorites: sanitizeFavorites(req.body?.favorites),
    });
  }
});

app.put('/api/users/favorites', verifyFirebaseToken, async (req, res) => {
  try {
    const favorites = sanitizeFavorites(req.body?.favorites);

    if (!dbConnected) {
      return res.json({ favorites });
    }

    const uid = req.firebaseUser.uid;
    const email = String(req.firebaseUser.email || '').trim();
    const name = String(
      req.firebaseUser.name || (email ? email.split('@')[0] : 'PEELRO User')
    ).trim();

    const user = await User.findOneAndUpdate(
      { firebaseUid: uid },
      {
        $set: {
          email,
          name,
          favorites,
        },
      },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
      }
    );

    return res.json({
      favorites: user?.favorites || favorites,
    });
  } catch (err) {
    console.error('Error updating favorites:', err.message);
    return res.json({
      favorites: sanitizeFavorites(req.body?.favorites),
    });
  }
});

app.get('/api/orders/my', verifyFirebaseToken, async (req, res) => {
  try {
    if (!dbConnected) {
      return res.json({ orders: [] });
    }
    const orders = await Order.find({ firebaseUid: req.firebaseUser.uid })
      .sort({ createdAt: -1 })
      .limit(25)
      .select(
        'orderNumber items pricing customer.city customer.paymentMethod status createdAt'
      );
    return res.json({ orders });
  } catch (err) {
    console.error('Error fetching user orders:', err.message);
    return res.status(500).json({ error: 'Unable to fetch order history' });
  }
});

app.post('/api/orders', orderCreateLimiter, async (req, res) => {
  try {
    const { customer, items, firebaseUid } = req.body || {};

    if (!customer || typeof customer !== 'object') {
      return res.status(400).json({ error: 'Customer details are required' });
    }

    const fullName = String(customer.fullName || '').trim();
    const phoneDigits = String(customer.phone || '').replace(/\D/g, '');
    const address = String(customer.address || '').trim();
    const city = String(customer.city || '').trim();
    const pincodeDigits = String(customer.pincode || '').replace(/\D/g, '');
    const paymentMethod = customer.paymentMethod === 'COD' ? 'COD' : 'UPI';

    if (
      !fullName ||
      fullName.length > 80 ||
      phoneDigits.length !== 10 ||
      !address ||
      address.length > 300 ||
      !city ||
      city.length > 60 ||
      pincodeDigits.length !== 6
    ) {
      return res.status(400).json({
        error:
          'Invalid customer address or contact details (10-digit phone and 6-digit PIN required)',
      });
    }

    if (!Array.isArray(items) || items.length === 0 || items.length > 60) {
      return res.status(400).json({ error: 'Order items are required' });
    }

    const sanitizedItems = [];
    for (const rawItem of items) {
      const productId = String(rawItem?._id || rawItem?.productId || '').trim();
      const title = String(rawItem?.title || '').trim();
      const quantity = Math.floor(Number(rawItem?.quantity));
      const finish = String(rawItem?.finish || 'Matte').trim();

      if (
        !productId ||
        !title ||
        !Number.isFinite(quantity) ||
        quantity < 1 ||
        quantity > 99
      ) {
        return res
          .status(400)
          .json({ error: 'Each order item must have valid title and quantity' });
      }

      sanitizedItems.push({
        productId,
        title: title.slice(0, 120),
        finish: finish.slice(0, 20),
        price: INDIVIDUAL_PRICE,
        quantity,
      });
    }

    const serverPricing = calculateServerCart(sanitizedItems);
    const randomSuffix = crypto.randomInt(1000, 10000);
    const orderNumber = `PEELRO-${Date.now().toString().slice(-4)}${randomSuffix}`;

    const orderPayload = {
      orderNumber,
      firebaseUid:
        typeof firebaseUid === 'string' && firebaseUid.trim()
          ? firebaseUid.trim().slice(0, 128)
          : undefined,
      customer: {
        fullName,
        phone: phoneDigits,
        address,
        city,
        pincode: pincodeDigits,
        paymentMethod,
      },
      items: sanitizedItems,
      pricing: serverPricing,
    };

    if (dbConnected) {
      const saved = await Order.create(orderPayload);
      return res.status(201).json({
        orderNumber: saved.orderNumber,
        status: saved.status,
        pricing: serverPricing,
        persisted: true,
      });
    }

    return res.status(201).json({
      orderNumber,
      status: 'pending_whatsapp',
      pricing: serverPricing,
      persisted: false,
    });
  } catch (err) {
    console.error('Order save error:', err.message);
    return res.status(500).json({ error: 'Could not save order' });
  }
});

app.get('/api/orders', requireAdminKey, async (req, res) => {
  try {
    if (!dbConnected) {
      return res.json([]);
    }
    const orders = await Order.find().sort({ createdAt: -1 }).limit(50);
    return res.json(orders);
  } catch (err) {
    return res.status(500).json({ error: 'Unable to fetch orders' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`PEELRO server running on port ${PORT}`);
});