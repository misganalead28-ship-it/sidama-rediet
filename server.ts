import crypto from 'crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const AUTH_FILE = path.join(DATA_DIR, 'auth-users.json');
const OPS_FILE = path.join(DATA_DIR, 'ops-state.json');

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
function getTokenSecret(): string {
  const envSecret = (process.env.AUTH_TOKEN_SECRET || '').trim();
  return envSecret || EPHEMERAL_SECRET;
}

type ServerRole =
  | 'owner'
  | 'manager'
  | 'finance'
  | 'storekeeper'
  | 'barman'
  | 'cashier'
  | 'waiter'
  | 'kitchen'
  | 'itadmin';

interface StoredAuthUser {
  id: string;
  username: string;
  name: string;
  amharicName: string;
  email: string;
  phone: string;
  role: ServerRole;
  active: boolean;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

interface AuthStore {
  adminClaimed: boolean;
  users: StoredAuthUser[];
}

interface SessionPayload {
  userId: string;
  username: string;
  role: ServerRole;
  name: string;
  amharicName: string;
  email: string;
  exp: number;
}

const VALID_ROLES = new Set<ServerRole>([
  'owner',
  'manager',
  'finance',
  'storekeeper',
  'barman',
  'cashier',
  'waiter',
  'kitchen',
  'itadmin',
]);

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function loadAuthStore(): AuthStore {
  ensureDataDir();
  if (!fs.existsSync(AUTH_FILE)) {
    return { adminClaimed: false, users: [] };
  }
  try {
    const raw = fs.readFileSync(AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as AuthStore;
    return {
      adminClaimed: Boolean(parsed?.adminClaimed),
      users: Array.isArray(parsed?.users) ? parsed.users : [],
    };
  } catch {
    return { adminClaimed: false, users: [] };
  }
}

function saveAuthStore(store: AuthStore): void {
  ensureDataDir();
  fs.writeFileSync(AUTH_FILE, JSON.stringify(store, null, 2), { mode: 0o600 });
}

function sanitizePublicUser(u: StoredAuthUser) {
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    amharicName: u.amharicName,
    email: u.email,
    phone: u.phone,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getTokenSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getTokenSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (!parsed.username || !VALID_ROLES.has(parsed.role)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  authSession?: SessionPayload;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = String(req.headers.authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const session = verifySessionToken(match[1].trim());
  if (!session) {
    res.status(401).json({ error: 'Session expired or invalid token' });
    return;
  }
  req.authSession = session;
  next();
}

function isAdminOrManager(role: ServerRole): boolean {
  return role === 'owner' || role === 'manager' || role === 'itadmin';
}

function isSystemAdmin(role: ServerRole): boolean {
  return role === 'owner' || role === 'itadmin';
}

function normalizeUsername(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 60);
}

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function loadOpsState(): Record<string, unknown> | null {
  ensureDataDir();
  if (!fs.existsSync(OPS_FILE)) return null;
  try {
    const raw = fs.readFileSync(OPS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function saveOpsState(state: Record<string, unknown>): void {
  ensureDataDir();
  fs.writeFileSync(OPS_FILE, JSON.stringify(state), { mode: 0o600 });
}

function isExcludedPublicMenuItem(name: string, amharicName = '', category = ''): boolean {
  const en = name.trim().toLowerCase();
  const am = amharicName.trim().toLowerCase();
  const cat = category.trim().toLowerCase();
  const combined = `${en} ${am} ${cat}`;
  if (
    /\btea\b/.test(combined) ||
    combined.includes('spiced tea') ||
    combined.includes('green tea') ||
    combined.includes('ሻይ') ||
    combined.includes('hot chocolate') ||
    combined.includes('chocolate drink') ||
    combined.includes('cocoa') ||
    combined.includes('ቸኮሌት') ||
    combined.includes('juice') ||
    combined.includes('spris') ||
    combined.includes('ጁስ') ||
    combined.includes('ስፕሪስ')
  ) {
    return true;
  }
  const isCoffeeWithMilk =
    combined.includes('macchiato') ||
    combined.includes('ማኪያቶ') ||
    combined.includes('coffee with milk') ||
    combined.includes('ቡና በወተት');
  if (
    !isCoffeeWithMilk &&
    (en === 'milk' ||
      am === 'ወተት' ||
      combined.includes('milk only') ||
      combined.includes('plain milk') ||
      combined.includes('fresh milk') ||
      combined.includes('hot milk') ||
      combined.includes('warm milk') ||
      combined.includes('ትኩስ ወተት'))
  ) {
    return true;
  }
  return false;
}

function normalizePublicCategory(rawCategory: string, name: string, station: string): string {
  const cat = rawCategory.trim().toLowerCase();
  const title = name.trim().toLowerCase();
  if (
    cat === 'beers' ||
    cat === 'beer' ||
    title.includes('beer') ||
    title.includes('ቢራ') ||
    title.includes('st. george') ||
    title.includes('castel') ||
    title.includes('habesha') ||
    title.includes('walia') ||
    title.includes('bedele') ||
    title.includes('dashen') ||
    title.includes('harar') ||
    title.includes('meta') ||
    title.includes('raya') ||
    title.includes('zebidar') ||
    title.includes('doppel') ||
    title.includes("sen'q") ||
    title.includes('heineken') ||
    title.includes('amber')
  ) {
    return 'Beers';
  }
  if (
    cat === 'spirits & wines' ||
    cat.includes('wine') ||
    cat.includes('spirit') ||
    cat.includes('whisky') ||
    title.includes('wine') ||
    title.includes('ወይን') ||
    title.includes('whisky') ||
    title.includes('johnnie') ||
    title.includes('chivas') ||
    title.includes('jack daniel') ||
    title.includes('jameson') ||
    title.includes('absolut') ||
    title.includes('gin') ||
    title.includes('vodka') ||
    title.includes('gouder') ||
    title.includes('awash') ||
    title.includes('acacia') ||
    title.includes('rift valley')
  ) {
    return 'Spirits & Wines';
  }
  if (
    cat === 'coffee only' ||
    cat.includes('coffee') ||
    title.includes('coffee') ||
    title.includes('bunna') ||
    title.includes('buna') ||
    title.includes('ቡና') ||
    title.includes('macchiato') ||
    title.includes('ማኪያቶ') ||
    title.includes('espresso') ||
    title.includes('ኤስፕሬሶ')
  ) {
    return 'Coffee Only';
  }
  if (
    cat === 'soft drinks & water' ||
    cat.includes('soft') ||
    cat.includes('water') ||
    title.includes('water') ||
    title.includes('ውሃ') ||
    title.includes('ambo') ||
    title.includes('coca') ||
    title.includes('fanta') ||
    title.includes('sprite') ||
    title.includes('pepsi') ||
    title.includes('mirinda') ||
    title.includes('7up') ||
    title.includes('soda') ||
    title.includes('ለስላሳ')
  ) {
    return 'Soft Drinks & Water';
  }
  if (cat === 'beer & spirits') return 'Beers';
  if (station === 'bar') return 'Soft Drinks & Water';
  if (
    cat === 'non-fasting & meat dishes' ||
    cat.includes('non-fasting') ||
    cat.includes('meat') ||
    cat.includes('ፍስክ') ||
    cat.includes('ስጋ') ||
    title.includes('bozena') ||
    title.includes('ቦዘና') ||
    title.includes('tibs') ||
    title.includes('ጥብስ') ||
    title.includes('kitfo') ||
    title.includes('ክትፎ') ||
    title.includes('dulet') ||
    title.includes('ዱለት') ||
    title.includes('kurt') ||
    title.includes('tire siga') ||
    title.includes('ቁርጥ') ||
    title.includes('ጥሬ ስጋ') ||
    title.includes('fish') ||
    title.includes('tilapia') ||
    title.includes('አሳ') ||
    title.includes('chicken') ||
    title.includes('doro') ||
    title.includes('ዶሮ') ||
    title.includes('egg') ||
    title.includes('እንቁላል') ||
    title.includes('club sandwich') ||
    title.includes('ክለብ ሳንድዊች')
  ) {
    return 'Non-Fasting & Meat Dishes';
  }
  if (
    cat === 'fasting dishes' ||
    cat.includes('fasting') ||
    cat.includes('ፆም') ||
    cat.includes('ጾም') ||
    title.includes('fasting') ||
    title.includes('ፆም') ||
    title.includes('ጾም') ||
    title.includes('beyaynetu') ||
    title.includes('በያይነቱ') ||
    title.includes('shiro') ||
    title.includes('ሽሮ') ||
    title.includes('tegamino') ||
    title.includes('ተጋሚኖ') ||
    title.includes('misir') ||
    title.includes('ምስር') ||
    title.includes('kik') ||
    title.includes('ክክ') ||
    title.includes('gomen') ||
    title.includes('ጎመን') ||
    title.includes('pasta') ||
    title.includes('macaroni') ||
    title.includes('ፓስታ') ||
    title.includes('ማካሮኒ')
  ) {
    return 'Fasting Dishes';
  }
  return 'Non-Fasting & Meat Dishes';
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/public/menu', (_req, res) => {
    const state = loadOpsState();
    const rawItems = Array.isArray(state?.menuItems) ? state.menuItems : [];
    const items = rawItems
      .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
      .filter(
        (item) =>
          !isExcludedPublicMenuItem(
            String(item.name ?? ''),
            String(item.amharicName ?? ''),
            String(item.category ?? '')
          )
      )
      .map((item) => {
        const name = String(item.name ?? 'Menu Item');
        const station = item.station === 'bar' ? 'bar' : 'kitchen';
        return {
          id: String(item.id ?? ''),
          code: String(item.code ?? ''),
          name,
          amharicName: String(item.amharicName ?? name),
          category: normalizePublicCategory(String(item.category ?? ''), name, station),
          station,
          price: Math.max(0, Number(item.price) || 0),
          available: Boolean(item.available),
        };
      });

    res.json({
      items,
      updatedAt: new Date().toISOString(),
    });
  });

  app.get('/api/auth/status', (_req, res) => {
    const store = loadAuthStore();
    const hasEnvAdminPassword = getEnvAdminPassword().length > 0;
    const hasAdminHash = store.adminClaimed && store.users.some((u) => isAdminOrManager(u.role));
    res.json({
      needsAdminSetup: !hasEnvAdminPassword && !hasAdminHash,
      hasEnvAdminPassword,
      userCount: store.users.length,
    });
  });

  app.post('/api/auth/setup-admin', (req, res) => {
    const store = loadAuthStore();
    const envPass = getEnvAdminPassword();
    if (envPass || store.adminClaimed) {
      res.status(409).json({ error: 'Administrator password has already been configured.' });
      return;
    }

    const username = normalizeUsername(req.body?.username || 'admin') || 'admin';
    const password = String(req.body?.password ?? '');
    const fullName = String(req.body?.name ?? 'System Administrator').trim() || 'System Administrator';
    const amharicName = String(req.body?.amharicName ?? 'የስርዓት አስተዳዳሪ').trim() || 'የስርዓት አስተዳዳሪ';
    const staffPassword = String(req.body?.staffPassword ?? '');
    const createStarterStaff = Boolean(req.body?.createStarterStaff);

    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Admin password must be between 6 and 128 characters.' });
      return;
    }
    if (createStarterStaff && (staffPassword.length < 4 || staffPassword.length > 128)) {
      res.status(400).json({ error: 'Starter staff password must be at least 4 characters.' });
      return;
    }

    const now = new Date().toISOString();
    const adminUser: StoredAuthUser = {
      id: 'usr-owner',
      username,
      name: fullName,
      amharicName,
      email: 'misganalead28@gmail.com',
      phone: '+251 916 821 004',
      role: 'owner',
      active: true,
      passwordHash: hashPassword(password),
      createdAt: now,
      updatedAt: now,
    };

    const users: StoredAuthUser[] = [adminUser];

    if (createStarterStaff) {
      const starterStaffHash = hashPassword(staffPassword);
      const starterProfiles: Array<Omit<StoredAuthUser, 'passwordHash' | 'createdAt' | 'updatedAt'>> = [
        {
          id: 'usr-manager',
          username: 'manager',
          name: 'Ato Samuel Tadesse',
          amharicName: 'አቶ ሳሙኤል ታደሰ',
          email: 'samuel.manager@sidamarediethotel.et',
          phone: '+251 916 540 211',
          role: 'manager',
          active: true,
        },
        {
          id: 'usr-store',
          username: 'store',
          name: 'Ato Dawit Lemma',
          amharicName: 'አቶ ዳዊት ለማ (ስቶር ኪፐር)',
          email: 'dawit.store@sidamarediethotel.et',
          phone: '+251 922 730 118',
          role: 'storekeeper',
          active: true,
        },
        {
          id: 'usr-cashier',
          username: 'cashier',
          name: 'Selamawit Girma',
          amharicName: 'ሰላማዊት ግርማ (ገንዘብ ተቀባይ)',
          email: 'selam.cashier@sidamarediethotel.et',
          phone: '+251 913 604 892',
          role: 'cashier',
          active: true,
        },
        {
          id: 'usr-waiter',
          username: 'waiter',
          name: 'Abebe Kebede',
          amharicName: 'አበበ ከበደ (አስተናጋጅ)',
          email: 'abebe.waiter@sidamarediethotel.et',
          phone: '+251 916 320 441',
          role: 'waiter',
          active: true,
        },
        {
          id: 'usr-kitchen',
          username: 'kitchen',
          name: 'Chef Tigist Hailu',
          amharicName: 'ሼፍ ትግስት ኃይሉ (ወጥ ቤት)',
          email: 'tigist.kitchen@sidamarediethotel.et',
          phone: '+251 911 459 320',
          role: 'kitchen',
          active: true,
        },
        {
          id: 'usr-finance',
          username: 'finance',
          name: 'W/ro Tigist Alemu',
          amharicName: 'ወ/ሮ ትግስት አለሙ (ፋይናንስ)',
          email: 'tigist.finance@sidamarediethotel.et',
          phone: '+251 911 459 321',
          role: 'finance',
          active: true,
        },
        {
          id: 'usr-barman',
          username: 'barman',
          name: 'Bereket Shiferaw',
          amharicName: 'በረከት ሽፈራው (ባር ማን)',
          email: 'bereket.bar@sidamarediethotel.et',
          phone: '+251 918 440 219',
          role: 'barman',
          active: true,
        },
      ];
      for (const s of starterProfiles) {
        if (s.username !== username) {
          users.push({
            ...s,
            passwordHash: starterStaffHash,
            createdAt: now,
            updatedAt: now,
          });
        }
      }
    }

    saveAuthStore({ adminClaimed: true, users });

    const token = signSessionToken({
      userId: adminUser.id,
      username: adminUser.username,
      role: adminUser.role,
      name: adminUser.name,
      amharicName: adminUser.amharicName,
      email: adminUser.email,
    });

    res.status(201).json({
      token,
      user: sanitizePublicUser(adminUser),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const rawUsername = String(req.body?.username ?? '').trim();
    const username = normalizeUsername(rawUsername);
    const email = rawUsername.toLowerCase();
    const password = String(req.body?.password ?? '');
    const requestedRole = String(req.body?.role ?? '').trim().toLowerCase() as ServerRole;
    const hotelLogin = username === 'hotel';
    if (hotelLogin && !VALID_ROLES.has(requestedRole)) {
      res.status(400).json({ error: 'Select a valid staff role for Hotel sign-in.' });
      return;
    }
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const store = loadAuthStore();
    const envAdminPass = getEnvAdminPassword();

    // Environment ADMIN_PASSWORD always overrides admin fallback if matched for 'admin' or 'owner'
    if (
      envAdminPass &&
      (username === 'admin' || username === 'owner' || email === 'misganalead28@gmail.com' ||
        (hotelLogin && requestedRole === 'owner'))
    ) {
      const a = Buffer.from(password, 'utf8');
      const b = Buffer.from(envAdminPass, 'utf8');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        const existingAdmin = {
          ...(store.users.find((u) => u.role === 'owner') ?? {
            id: 'usr-owner',
            username: 'admin',
            phone: '+251 916 821 004',
            role: 'owner' as ServerRole,
            active: true,
            passwordHash: hashPassword(envAdminPass),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }),
          name: 'System Administrator',
          amharicName: 'የስርዓት አስተዳዳሪ',
          email: 'misganalead28@gmail.com',
        };
        const token = signSessionToken({
          userId: existingAdmin.id,
          username: existingAdmin.username,
          role: 'owner',
          name: existingAdmin.name,
          amharicName: existingAdmin.amharicName,
          email: existingAdmin.email,
        });
        res.json({ token, user: sanitizePublicUser(existingAdmin) });
        return;
      }
    }

    const usernameAliases = new Set<string>([username]);
    if (username === 'store') usernameAliases.add('storekeeper');
    if (username === 'storekeeper') usernameAliases.add('store');

    const candidates = hotelLogin
      ? store.users.filter((u) => u.role === requestedRole)
      : store.users.filter((u) => usernameAliases.has(u.username) || u.email.toLowerCase() === email);
    const matches = candidates.filter((u) => verifyPassword(password, u.passwordHash));
    if (matches.length > 1) {
      res.status(401).json({ error: 'More than one account uses this role password. Ask the Owner to set a unique password for each staff login.' });
      return;
    }
    const user = matches[0];
    if (!user) {
      res.status(401).json({ error: 'Invalid Hotel username, staff role, or password.' });
      return;
    }
    if (!user.active) {
      res.status(403).json({ error: 'This user account has been disabled by Admin.' });
      return;
    }

    const token = signSessionToken({
      userId: user.id,
      username: user.username,
      role: user.role,
      name: user.name,
      amharicName: user.amharicName,
      email: user.email,
    });

    res.json({
      token,
      user: sanitizePublicUser(user),
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const store = loadAuthStore();
    const user = store.users.find((u) => u.id === req.authSession?.userId);
    if (user && !user.active) {
      res.status(403).json({ error: 'Account disabled' });
      return;
    }
    res.json({
      user: user
        ? sanitizePublicUser(user)
        : {
            id: req.authSession!.userId,
            username: req.authSession!.username,
            name: req.authSession!.name,
            amharicName: req.authSession!.amharicName,
            email: req.authSession!.email,
            phone: '',
            role: req.authSession!.role,
            active: true,
          },
    });
  });

  app.post('/api/auth/verify-override', requireAuth, (req: AuthedRequest, res) => {
    const username = normalizeUsername(req.body?.username);
    const password = String(req.body?.password ?? '');
    if (!username || !password) {
      res.status(400).json({ error: 'Manager/Admin username and password are required.' });
      return;
    }

    const envAdminPass = getEnvAdminPassword();
    if (envAdminPass && (username === 'admin' || username === 'owner')) {
      const a = Buffer.from(password, 'utf8');
      const b = Buffer.from(envAdminPass, 'utf8');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        res.json({ approved: true, approverName: 'Administrator', approverRole: 'owner' });
        return;
      }
    }

    const store = loadAuthStore();
    const approver = store.users.find(
      (u) => u.username === username && u.active && isAdminOrManager(u.role)
    );
    if (!approver || !verifyPassword(password, approver.passwordHash)) {
      res.status(403).json({ error: 'Invalid Manager/Admin approval credentials.' });
      return;
    }

    res.json({
      approved: true,
      approverName: approver.name,
      approverRole: approver.role,
    });
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be 8 to 128 characters.' });
      return;
    }
    const store = loadAuthStore();
    const idx = store.users.findIndex((u) => u.id === req.authSession?.userId);
    if (idx < 0) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const user = store.users[idx];
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    store.users[idx] = { ...user, passwordHash: hashPassword(newPassword), updatedAt: new Date().toISOString() };
    saveAuthStore(store);
    res.json({ ok: true });
  });

  app.get('/api/auth/users', requireAuth, (req: AuthedRequest, res) => {
    if (!req.authSession || !isSystemAdmin(req.authSession.role)) {
      res.status(403).json({ error: 'Only Owner or System Admin can list credentials.' });
      return;
    }
    const store = loadAuthStore();
    const staffUsers = store.users.filter(
      (user) => user.email.trim().toLowerCase() !== 'misganalead28@gmail.com'
    );
    res.json({ users: staffUsers.map(sanitizePublicUser) });
  });

  app.post('/api/auth/users', requireAuth, (req: AuthedRequest, res) => {
    if (!req.authSession || !isSystemAdmin(req.authSession.role)) {
      res.status(403).json({ error: 'Only Owner or System Admin can create user credentials.' });
      return;
    }

    const username = normalizeUsername(req.body?.username);
    const password = String(req.body?.password ?? '');
    const name = String(req.body?.name ?? '').trim();
    const amharicName = String(req.body?.amharicName ?? name).trim();
    const email = String(req.body?.email ?? `${username}@sidamarediethotel.et`).trim().toLowerCase();
    const phone = String(req.body?.phone ?? '+251 916 000 000').trim();
    const role = String(req.body?.role ?? 'waiter') as ServerRole;
    const active = req.body?.active === true;
    if (req.authSession.role !== 'owner' && (role === 'owner' || role === 'itadmin')) {
      res.status(403).json({ error: 'Only the Owner can create Owner or System Admin accounts.' });
      return;
    }

    if (!username || username.length < 2) {
      res.status(400).json({ error: 'Username must be at least 2 characters (letters/numbers).' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }
    if (!name) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    if (!VALID_ROLES.has(role)) {
      res.status(400).json({ error: 'Invalid role selected.' });
      return;
    }

    const store = loadAuthStore();
    if (store.users.some((u) => u.username === username)) {
      res.status(409).json({ error: `Username "${username}" already exists.` });
      return;
    }

    const now = new Date().toISOString();
    const created: StoredAuthUser = {
      id: String(req.body?.id || `usr-${Date.now().toString(36)}`).replace(/[^a-zA-Z0-9_-]/g, '-'),
      username,
      name,
      amharicName: amharicName || name,
      email,
      phone,
      role,
      active,
      passwordHash: hashPassword(password),
      createdAt: now,
      updatedAt: now,
    };

    store.users.push(created);
    saveAuthStore(store);
    res.status(201).json({ user: sanitizePublicUser(created) });
  });

  app.patch('/api/auth/users/:id', requireAuth, (req: AuthedRequest, res) => {
    if (!req.authSession || !isSystemAdmin(req.authSession.role)) {
      res.status(403).json({ error: 'Only Owner or System Admin can update user credentials.' });
      return;
    }

    const targetId = String(req.params.id || '');
    const store = loadAuthStore();
    const idx = store.users.findIndex((u) => u.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    const current = store.users[idx];
    if (req.authSession.role === 'itadmin' && current.role === 'owner') {
      res.status(403).json({ error: 'System Admin cannot modify the Owner account.' });
      return;
    }
    const nextUsername =
      req.body?.username !== undefined ? normalizeUsername(req.body.username) : current.username;
    if (!nextUsername || nextUsername.length < 2) {
      res.status(400).json({ error: 'Valid username is required.' });
      return;
    }
    if (store.users.some((u, i) => i !== idx && u.username === nextUsername)) {
      res.status(409).json({ error: `Username "${nextUsername}" is already taken.` });
      return;
    }

    let nextHash = current.passwordHash;
    if (typeof req.body?.password === 'string' && req.body.password.length > 0) {
      if (req.body.password.length < 8 || req.body.password.length > 128) {
        res.status(400).json({ error: 'New password must be 8 to 128 characters.' });
        return;
      }
      nextHash = hashPassword(req.body.password);
    }

    const nextRole = req.body?.role ? (String(req.body.role) as ServerRole) : current.role;
    if (req.authSession.role === 'itadmin' && (nextRole === 'owner' || nextRole === 'itadmin')) {
      res.status(403).json({ error: 'Only the Owner can assign Owner or System Admin roles.' });
      return;
    }
    if (!VALID_ROLES.has(nextRole)) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }

    const updated: StoredAuthUser = {
      ...current,
      username: nextUsername,
      name: req.body?.name !== undefined ? String(req.body.name).trim() || current.name : current.name,
      amharicName:
        req.body?.amharicName !== undefined
          ? String(req.body.amharicName).trim() || current.amharicName
          : current.amharicName,
      email:
        req.body?.email !== undefined
          ? String(req.body.email).trim().toLowerCase() || current.email
          : current.email,
      phone: req.body?.phone !== undefined ? String(req.body.phone).trim() : current.phone,
      role: nextRole,
      active: typeof req.body?.active === 'boolean' ? req.body.active : current.active,
      passwordHash: nextHash,
      updatedAt: new Date().toISOString(),
    };

    store.users[idx] = updated;
    saveAuthStore(store);
    res.json({ user: sanitizePublicUser(updated) });
  });

  // Operational state endpoints for Password-authenticated sessions
  app.get('/api/ops/state', requireAuth, (_req, res) => {
    const state = loadOpsState();
    res.json({ state });
  });

  app.put('/api/ops/state', requireAuth, (req: AuthedRequest, res) => {
    const incomingState = req.body?.state;
    if (!incomingState || typeof incomingState !== 'object') {
      res.status(400).json({ error: 'Invalid workspace state payload.' });
      return;
    }

    const role = req.authSession!.role;
    const prev = loadOpsState();

    // Enforce server-side Storekeeper / Non-Admin RBAC protection on closed bills & audit logs
    if (prev && !isAdminOrManager(role) && role !== 'finance') {
      const prevLogs = Array.isArray(prev.auditLogs) ? prev.auditLogs : [];
      const nextLogs = Array.isArray((incomingState as Record<string, unknown>).auditLogs)
        ? ((incomingState as Record<string, unknown>).auditLogs as unknown[])
        : [];
      if (nextLogs.length < prevLogs.length) {
        res.status(403).json({ error: 'Insufficient permissions to delete audit logs.' });
        return;
      }
      if (role === 'storekeeper') {
        const prevBills = Array.isArray(prev.bills) ? prev.bills : [];
        const nextBills = Array.isArray((incomingState as Record<string, unknown>).bills)
          ? ((incomingState as Record<string, unknown>).bills as unknown[])
          : [];
        const prevClosed = prevBills.filter(
          (b) => typeof b === 'object' && b !== null && (b as { status?: string }).status === 'Paid'
        );
        const nextClosed = nextBills.filter(
          (b) => typeof b === 'object' && b !== null && (b as { status?: string }).status === 'Paid'
        );
        if (JSON.stringify(prevClosed) !== JSON.stringify(nextClosed)) {
          res.status(403).json({ error: 'Storekeeper cannot alter closed bills.' });
          return;
        }
      }
    }

    saveOpsState(incomingState as Record<string, unknown>);
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
