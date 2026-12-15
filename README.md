# 🍚 Mess Meal Server

Express.js + MongoDB backend for Mess Meal (মেসের খাবার হিসাব), a meal accounting app for messes.

🖥️ **Client repo:** https://github.com/sahadathussain12/mess-mell

## ✨ API

- 🏠 `POST /messes` — create a mess, returns a join code
- 🔑 `POST /messes/join` — join a mess by code
- 👥 `GET/POST/PUT/DELETE /members` — member management
- 🍽️ `GET/POST/PUT/DELETE /meals` — daily meal entries
- 🛒 `GET/POST/PUT/DELETE /expenses` — bazar expenses
- 🛡️ Manager-only protection on add/edit/delete routes

## 🛠️ Tech Stack

Node.js · Express.js · MongoDB

## 🚀 Run Locally

```bash
npm install
npm start
```

Create a `.env` file (see `.env.example`):

```
MONGO_URI=mongodb+srv://USER:PASSWORD@cluster.mongodb.net/?retryWrites=true&w=majority
JWT_SECRET=ekta-lomba-secret-lekho
PORT=5000
```

---

Built by [Sahadat Hussain](https://github.com/sahadathussain12) — MERN Stack Developer
