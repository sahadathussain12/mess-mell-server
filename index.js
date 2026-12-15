// Mess Meal Server — Express + MongoDB
// Manager rule (simple): je mess create kore, sei manager.
// Sudhu manager add/edit/delete korte parbe. Baki member sudhu dekhte parbe.
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const { MongoClient, ObjectId } = require("mongodb");
require("dotenv").config();

const app = express();
const port = process.env.PORT || 5000;
const SECRET = process.env.JWT_SECRET || "mess-meal-dev-secret-change-me";

app.use(cors());
app.use(express.json());

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}
function makeToken(user) {
  const payload = Buffer.from(
    JSON.stringify({ id: String(user._id), name: user.name, email: user.email, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 })
  ).toString("base64url");
  const sign = crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
  return payload + "." + sign;
}
function readToken(token) {
  try {
    const [payload, sign] = String(token).split(".");
    const ok = crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
    if (sign !== ok) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}
function makeJoinCode() {
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}
const oid = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : null);
const clean = (doc) => (doc ? { ...doc, _id: String(doc._id) } : doc);

let db = null;
let users, messes, members, meals, expenses;
let dbPromise = null;
// Vercel serverless + local duitar jonnoi: prothom request e DB connect hobe, pore cache thakbe
function connectDB() {
  if (db) return Promise.resolve(db);
  if (!dbPromise) {
    dbPromise = (async () => {
      if (!process.env.MONGO_URI) throw new Error("MONGO_URI env nai");
      const client = new MongoClient(process.env.MONGO_URI, {
        serverSelectionTimeoutMS: 30000,
        maxPoolSize: 10,
      });
      await client.connect();
      db = client.db("mess-meal");
      users = db.collection("users");
      messes = db.collection("messes");
      members = db.collection("members");
      meals = db.collection("meals");
      expenses = db.collection("expenses");
      console.log("MongoDB connect hoyeche!");
      return db;
    })().catch((err) => { dbPromise = null; throw err; });
  }
  return dbPromise;
}

function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  const user = readToken(token);
  if (!user) return res.status(401).send({ message: "Age login koro" });
  req.user = user;
  next();
}

// mess er member kina, manager kina — simple check ekhanei
async function getMess(req, res, needManager) {
  const messId = req.body?.messId || req.query.messId || req.params.messId;
  const mess = messId && oid(messId) ? await db.collection("messes").findOne({ _id: oid(messId) }) : null;
  if (!mess) {
    res.status(404).send({ message: "Mess paoya jay ni" });
    return null;
  }
  const isManager = String(mess.managerId) === req.user.id;
  const member = await db.collection("members").findOne({ messId: String(mess._id), userId: req.user.id });
  if (!isManager && !member) {
    res.status(403).send({ message: "Tumi ei mess er member na" });
    return null;
  }
  if (needManager && !isManager) {
    res.status(403).send({ message: "Sudhu manager eta korte parbe" });
    return null;
  }
  return mess;
}

function registerRoutes() {
  // prottek request er age DB ready kina check
  app.use(async (req, res, next) => {
    try { await connectDB(); next(); }
    catch (err) { res.status(503).send({ message: "Database connect hocche na: " + err.message }); }
  });

  app.get("/", (req, res) => res.send("Mess Meal Server cholche!"));

  // ---------- Auth ----------
  app.post("/auth/signup", async (req, res) => {
    const { name, email, password } = req.body || {};
    if (!name || !email || !password) return res.status(400).send({ message: "Name, email, password sob dao" });
    const exists = await users.findOne({ email: email.toLowerCase() });
    if (exists) return res.status(409).send({ message: "Ei email diye agei account ache, login koro" });
    const salt = crypto.randomBytes(16).toString("hex");
    const user = { name, email: email.toLowerCase(), salt, password: hashPassword(password, salt), createdAt: new Date() };
    const result = await users.insertOne(user);
    user._id = result.insertedId;
    res.send({ token: makeToken(user), user: { id: String(user._id), name, email: user.email } });
  });

  app.post("/auth/login", async (req, res) => {
    const { email, password } = req.body || {};
    const user = email ? await users.findOne({ email: email.toLowerCase() }) : null;
    if (user && !user.password)
      return res.status(401).send({ message: "Ei account Google diye khola, Google diye login koro" });
    if (!user || hashPassword(password || "", user.salt) !== user.password)
      return res.status(401).send({ message: "Email ba password vul" });
    res.send({ token: makeToken(user), user: { id: String(user._id), name: user.name, email: user.email } });
  });


  // ---------- Google login ----------
  // Client Google theke ID token (credential) pathay, amra Google diye verify kori.
  // GOOGLE_CLIENT_ID env lagbe (client er NEXT_PUBLIC_GOOGLE_CLIENT_ID er same value).
  app.post("/auth/google", async (req, res) => {
    const credential = req.body?.credential;
    if (!credential) return res.status(400).send({ message: "Google credential dao" });
    if (!process.env.GOOGLE_CLIENT_ID)
      return res.status(503).send({ message: "Google login setup baki ache" });
    let info;
    try {
      const r = await fetch(
        "https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credential)
      );
      if (!r.ok) return res.status(401).send({ message: "Google login verify hoy ni" });
      info = await r.json();
    } catch {
      return res.status(502).send({ message: "Google er sathe connect hoy ni, abar try koro" });
    }
    // Token ta amader app er jonnoi kina + email verified kina check
    if (
      info.aud !== process.env.GOOGLE_CLIENT_ID ||
      String(info.email_verified) !== "true" ||
      !info.email ||
      Number(info.exp) * 1000 < Date.now()
    )
      return res.status(401).send({ message: "Google login verify hoy ni" });

    const email = info.email.toLowerCase();
    let user = await users.findOne({ $or: [{ googleId: info.sub }, { email }] });
    if (!user) {
      user = {
        name: info.name || email.split("@")[0],
        email,
        googleId: info.sub,
        picture: info.picture || "",
        provider: "google",
        createdAt: new Date(),
      };
      const result = await users.insertOne(user);
      user._id = result.insertedId;
    } else if (!user.googleId) {
      // Email account agei thakle Google ta link kore dao
      await users.updateOne(
        { _id: user._id },
        { $set: { googleId: info.sub, picture: info.picture || user.picture || "" } }
      );
    }
    res.send({
      token: makeToken(user),
      user: { id: String(user._id), name: user.name, email: user.email, picture: user.picture || info.picture || "" },
    });
  });

  app.get("/auth/me", auth, (req, res) => res.send({ user: req.user }));

  // ---------- Mess create / join ----------
  app.post("/messes", auth, async (req, res) => {
    const name = (req.body?.name || "").trim();
    if (!name) return res.status(400).send({ message: "Mess er name dao" });
    let joinCode = makeJoinCode();
    while (await messes.findOne({ joinCode })) joinCode = makeJoinCode();
    const mess = { name, joinCode, managerId: req.user.id, managerName: req.user.name, createdAt: new Date() };
    const result = await messes.insertOne(mess);
    mess._id = result.insertedId;
    await members.insertOne({ messId: String(mess._id), userId: req.user.id, name: req.user.name, deposit: 0, role: "manager" });
    res.send({ ...clean(mess), isManager: true });
  });

  app.post("/messes/join", auth, async (req, res) => {
    const code = (req.body?.joinCode || "").trim().toUpperCase();
    const mess = await messes.findOne({ joinCode: code });
    if (!mess) return res.status(404).send({ message: "Join code vul" });
    const already = await members.findOne({ messId: String(mess._id), userId: req.user.id });
    if (already) return res.status(409).send({ message: "Tumi agei ei mess er member" });
    await members.insertOne({ messId: String(mess._id), userId: req.user.id, name: req.user.name, deposit: 0, role: "member" });
    res.send({ ...clean(mess), isManager: String(mess.managerId) === req.user.id });
  });

  app.get("/messes/my", auth, async (req, res) => {
    const myMembers = await members.find({ userId: req.user.id }).toArray();
    const ids = myMembers.map((m) => oid(m.messId)).filter(Boolean);
    const list = await messes.find({ _id: { $in: ids } }).toArray();
    res.send(list.map((m) => ({ ...clean(m), isManager: String(m.managerId) === req.user.id })));
  });

  // ---------- Members ----------
  app.get("/members", auth, async (req, res) => {
    const mess = await getMess(req, res, false);
    if (!mess) return;
    res.send((await members.find({ messId: String(mess._id) }).toArray()).map(clean));
  });

  app.post("/members", auth, async (req, res) => {
    const mess = await getMess(req, res, true);
    if (!mess) return;
    const name = (req.body?.name || "").trim();
    if (!name) return res.status(400).send({ message: "Member er name dao" });
    const safe = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const dup = await members.findOne({ messId: String(mess._id), name: { $regex: "^" + safe + "$", $options: "i" } });
    if (dup) return res.status(409).send({ message: "Ei name er member agei ache" });
    const member = { messId: String(mess._id), name, deposit: Number(req.body?.deposit) || 0, role: "member" };
    const result = await members.insertOne(member);
    res.send({ ...member, _id: String(result.insertedId) });
  });

  app.put("/members/:id", auth, async (req, res) => {
    const mess = await getMess(req, res, true);
    if (!mess || !oid(req.params.id)) return;
    const update = {};
    if (req.body?.name) update.name = req.body.name.trim();
    if (req.body?.deposit !== undefined) update.deposit = Number(req.body.deposit) || 0;
    await members.updateOne({ _id: oid(req.params.id), messId: String(mess._id) }, { $set: update });
    res.send({ message: "Member update hoyeche" });
  });

  app.post("/members/:id/deposit", auth, async (req, res) => {
    const mess = await getMess(req, res, true);
    if (!mess || !oid(req.params.id)) return;
    const amount = Number(req.body?.amount) || 0;
    if (amount <= 0) return res.status(400).send({ message: "Sothik amount dao" });
    await members.updateOne({ _id: oid(req.params.id), messId: String(mess._id) }, { $inc: { deposit: amount } });
    res.send({ message: "Deposit jog hoyeche" });
  });

  app.delete("/members/:id", auth, async (req, res) => {
    const mess = await getMess(req, res, true);
    if (!mess || !oid(req.params.id)) return;
    const member = await members.findOne({ _id: oid(req.params.id), messId: String(mess._id) });
    if (member?.role === "manager") return res.status(400).send({ message: "Manager ke delete kora jabe na" });
    await members.deleteOne({ _id: oid(req.params.id), messId: String(mess._id) });
    await meals.deleteMany({ messId: String(mess._id), memberId: req.params.id });
    res.send({ message: "Member delete hoyeche" });
  });

  // ---------- Meals ----------
  app.get("/meals", auth, async (req, res) => {
    const mess = await getMess(req, res, false);
    if (!mess) return;
    res.send((await meals.find({ messId: String(mess._id) }).sort({ date: -1 }).toArray()).map(clean));
  });

  app.post("/meals", auth, async (req, res) => {
    const mess = await getMess(req, res, true);
    if (!mess) return;
    const { memberId, date } = req.body || {};
    const count = Number(req.body?.meals);
    if (!memberId || !date || !(count > 0)) return res.status(400).send({ message: "Member, date ar meal count dao" });
    const meal = { messId: String(mess._id), memberId, date, meals: count };
    const result = await meals.insertOne(meal);
    res.send({ ...meal, _id: String(result.insertedId) });
  });

  app.put("/meals/:id", auth, async (req, res) => {
    const mess = await getMess(req, res, true);
    if (!mess || !oid(req.params.id)) return;
    const update = {};
    if (req.body?.memberId) update.memberId = req.body.memberId;
    if (req.body?.date) update.date = req.body.date;
    if (req.body?.meals !== undefined) update.meals = Number(req.body.meals) || 0;
    await meals.updateOne({ _id: oid(req.params.id), messId: String(mess._id) }, { $set: update });
    res.send({ message: "Meal update hoyeche" });
  });

  app.delete("/meals/:id", auth, async (req, res) => {
    const mess = await getMess(req, res, true);
    if (!mess || !oid(req.params.id)) return;
    await meals.deleteOne({ _id: oid(req.params.id), messId: String(mess._id) });
    res.send({ message: "Meal delete hoyeche" });
  });

  // ---------- Bazar / Expenses ----------
  app.get("/expenses", auth, async (req, res) => {
    const mess = await getMess(req, res, false);
    if (!mess) return;
    res.send((await expenses.find({ messId: String(mess._id) }).sort({ date: -1 }).toArray()).map(clean));
  });

  app.post("/expenses", auth, async (req, res) => {
    const mess = await getMess(req, res, true);
    if (!mess) return;
    const amount = Number(req.body?.amount);
    if (!req.body?.date || !(amount > 0)) return res.status(400).send({ message: "Date ar amount dao" });
    const expense = { messId: String(mess._id), date: req.body.date, amount, description: (req.body?.description || "").trim() };
    const result = await expenses.insertOne(expense);
    res.send({ ...expense, _id: String(result.insertedId) });
  });

  app.put("/expenses/:id", auth, async (req, res) => {
    const mess = await getMess(req, res, true);
    if (!mess || !oid(req.params.id)) return;
    const update = {};
    if (req.body?.date) update.date = req.body.date;
    if (req.body?.amount !== undefined) update.amount = Number(req.body.amount) || 0;
    if (req.body?.description !== undefined) update.description = req.body.description.trim();
    await expenses.updateOne({ _id: oid(req.params.id), messId: String(mess._id) }, { $set: update });
    res.send({ message: "Bazar update hoyeche" });
  });

  app.delete("/expenses/:id", auth, async (req, res) => {
    const mess = await getMess(req, res, true);
    if (!mess || !oid(req.params.id)) return;
    await expenses.deleteOne({ _id: oid(req.params.id), messId: String(mess._id) });
    res.send({ message: "Bazar delete hoyeche" });
  });
}

registerRoutes();

// Local e chalale server start hobe, Vercel e app export hobe (serverless)
if (require.main === module) {
  app.listen(port, () => console.log(`Server cholche: http://localhost:${port}`));
}
module.exports = app;
