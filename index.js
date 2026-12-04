const express = require("express");
const cors = require("cors");
const { MongoClient } = require("mongodb");
require("dotenv").config();

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const uri = process.env.MONGO_URI;
const client = new MongoClient(uri, {
  serverSelectionTimeoutMS: 30000,
  maxPoolSize: 10,
});

async function run() {
  await client.connect();
  const db = client.db("mess-meal");
  const membersCollection = db.collection("members");
  const mealsCollection = db.collection("meals");
  const expensesCollection = db.collection("expenses");

  // সদস্য যোগ করা
  app.post("/members", async (req, res) => {
    const member = req.body;
    const result = await membersCollection.insertOne(member);
    res.send(result);
  });

  // সব সদস্য দেখা
  app.get("/members", async (req, res) => {
    const result = await membersCollection.find().toArray();
    res.send(result);
  });
  // মিল যোগ করা
  app.post("/meals", async (req, res) => {
    const meal = req.body; // { memberId, date, meals }
    const result = await mealsCollection.insertOne(meal);
    res.send(result);
  });

  // সব মিল দেখা
  app.get("/meals", async (req, res) => {
    const result = await mealsCollection.find().toArray();
    res.send(result);
  });

  // বাজার খরচ যোগ করা
  app.post("/expenses", async (req, res) => {
    const expense = req.body; // { date, amount, description }
    const result = await expensesCollection.insertOne(expense);
    res.send(result);
  });

  // সব বাজার খরচ দেখা
  app.get("/expenses", async (req, res) => {
    const result = await expensesCollection.find().toArray();
    res.send(result);
  });

  app.get("/", (req, res) => {
    res.send("Mess Meal Server চলছে!");
  });

  console.log("MongoDB কানেক্ট হয়েছে!");
}
run().catch(console.log);

app.listen(port, () => {
  console.log(`সার্ভার চলছে: http://localhost:${port}`);
});
