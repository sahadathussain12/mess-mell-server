# 🍚 Mess Meal Server

Express.js + MongoDB backend for Mess Meal (মেসের খাবার হিসাব), a meal accounting app for messes.

🖥️ **Client repo:** https://github.com/sahadathussain12/mess-mell

## ✨ API

- 🏠 `POST /messes` — create a mess, returns a join code
- 🔑 `POST /messes/join` — join a mess by code
- 👥 `GET/POST/PUT/DELETE /members` — member management
- 🍽️ `GET/POST/PUT/DELETE /meals` — daily meal entries
- 🛒 `GET/POST/PUT/DELETE /expenses` — bazar expenses
- 🔐 `POST /auth/google` — Google login (ID token verify)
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

## 💻 VS Code e change korte chaile

Sob API ek file ei: `index.js` (auth, mess create/join, manager check, members/meals/expenses).
Manager rule: je mess create kore sei manager, sudhu manager add/edit/delete parbe.

Local run: `npm install` → `.env` file banao (`.env.example` dekho) → `npm start`

## 🚀 Vercel Deploy

Vercel > Add New > Project > Import `sahadathussain12/mess-mell-server` > Environment Variables dao:
- `MONGO_URI` — tomar MongoDB Atlas connection string
- `JWT_SECRET` — ekta lomba secret lekha
- `GOOGLE_CLIENT_ID` — Google Client ID (client er `NEXT_PUBLIC_GOOGLE_CLIENT_ID` er same)

Deploy hole je URL pabe, seta client er `NEXT_PUBLIC_BACKEND_API` te bosao.
MongoDB Atlas e Network Access e `0.0.0.0/0` allow korte hobe (Vercel theke connect er jonno).


## 🔐 Google Login Setup

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) e jao → project select/banao
2. **APIs & Services → OAuth consent screen** setup koro (External, app name: Mess Meal, tomar email)
3. **Credentials → Create Credentials → OAuth client ID → Web application**
4. **Authorized JavaScript origins** e ei 2 ta dao:
   - `https://mess-mell.vercel.app`
   - `http://localhost:3000`
5. Create korle **Client ID** pabe (`...apps.googleusercontent.com`) — eta public ID, secret na
6. Vercel e env bosao (same Client ID 2 jaygay):
   - Client project `mess-mell`: `NEXT_PUBLIC_GOOGLE_CLIENT_ID` = Client ID
   - Server project `mess-mell-server`: `GOOGLE_CLIENT_ID` = Client ID
7. 2 ta project ei **Redeploy** dao. Local e client er `.env.local` ar server er `.env` teo same vabe bosao.

---

Built by [Sahadat Hussain](https://github.com/sahadathussain12) — MERN Stack Developer
